import fs from "node:fs/promises";
import { Dirent } from "node:fs";
import path from "node:path";
import sharp from "sharp";

import { AssetRecord } from "../domain/Asset.js";
import { AssetFolderScanSummary } from "../domain/AssetConfiguration.js";
import { getFileType, inferAssetKind, rasterExtensions, supportedExtensions } from "../domain/AssetRules.js";
import { inferTags } from "../domain/AiTagger.js";
import { relativeProjectPath } from "../domain/ImportPath.js";
import { normalizeSvg } from "../domain/SvgNormalizer.js";

export class FileSystemAssetRepository {
  constructor(private readonly projectRoot: string) {}

  async scan(assetFolders: readonly string[]): Promise<AssetRecord[]> {
    const result = await this.scanWithSummary(assetFolders);
    return result.assets;
  }

  async scanWithSummary(assetFolders: readonly string[]): Promise<{ assets: AssetRecord[]; folders: AssetFolderScanSummary[] }> {
    const scans = await Promise.all(
      assetFolders.map(async (folder) => {
        const absoluteDirectory = path.join(this.projectRoot, folder);
        if (!(await this.directoryExists(absoluteDirectory))) {
          return {
            assets: [],
            summary: { folder, fileCount: 0, exists: false }
          };
        }

        const assets = await this.walk(absoluteDirectory);
        return {
          assets,
          summary: { folder, fileCount: assets.length, exists: true }
        };
      })
    );

    return {
      assets: scans.flatMap((scan) => scan.assets),
      folders: scans.map((scan) => scan.summary)
    };
  }

  async createRecord(absolutePath: string): Promise<AssetRecord> {
    const relativePath = relativeProjectPath(this.projectRoot, absolutePath);
    const fileType = getFileType(absolutePath);
    const stat = await fs.stat(absolutePath);
    const base: AssetRecord = {
      filename: path.basename(absolutePath),
      path: relativePath,
      absolutePath,
      tags: inferTags(absolutePath),
      fileType,
      kind: inferAssetKind(relativePath),
      updatedAt: stat.mtime.toISOString()
    };

    if (fileType === "svg") {
      const raw = await fs.readFile(absolutePath, "utf8");
      const signature = await normalizeSvg(raw);
      if (signature.parseError) {
        return {
          ...base,
          svgNodeCount: signature.nodeCount,
          svgPathCount: signature.pathCount,
          svgParseError: signature.parseError
        };
      }

      return {
        ...base,
        svgSignature: signature.content,
        svgPathSignature: signature.paths,
        svgNodeCount: signature.nodeCount,
        svgPathCount: signature.pathCount
      };
    }

    if (rasterExtensions.has(`.${fileType}`)) {
      const metadata = await sharp(absolutePath).metadata();
      const hash = await this.averageHash(absolutePath);
      return {
        ...base,
        width: metadata.width,
        height: metadata.height,
        hash
      };
    }

    return base;
  }

  async copyAsset(inputAbsolutePath: string, destinationAbsolutePath: string): Promise<void> {
    await fs.mkdir(path.dirname(destinationAbsolutePath), { recursive: true });
    await fs.copyFile(inputAbsolutePath, destinationAbsolutePath);
  }

  async uniquePath(directory: string, baseName: string, extension: string): Promise<string> {
    let candidate = path.join(directory, `${baseName}${extension}`);
    let suffix = 2;

    while (await this.fileExists(candidate)) {
      candidate = path.join(directory, `${baseName}-${suffix}${extension}`);
      suffix += 1;
    }

    return candidate;
  }

  private async walk(directory: string): Promise<AssetRecord[]> {
    const assets: AssetRecord[] = [];
    const stack = [directory];

    while (stack.length > 0) {
      const currentDirectory = stack.pop();
      if (!currentDirectory) {
        continue;
      }

      let entries: Dirent[];
      try {
        entries = await fs.readdir(currentDirectory, { withFileTypes: true });
      } catch {
        continue;
      }

      for (const entry of entries) {
        const absolutePath = path.join(currentDirectory, entry.name);

        if (entry.isDirectory()) {
          stack.push(absolutePath);
          continue;
        }

        if (!entry.isFile() || !supportedExtensions.has(path.extname(entry.name).toLowerCase())) {
          continue;
        }

        try {
          assets.push(await this.createRecord(absolutePath));
        } catch {
          continue;
        }
      }
    }

    return assets;
  }

  private async averageHash(filePath: string): Promise<string> {
    const pixels = await sharp(filePath)
      .rotate()
      .resize(8, 8, { fit: "fill" })
      .greyscale()
      .raw()
      .toBuffer();
    const average = pixels.reduce((total, value) => total + value, 0) / pixels.length;
    let bits = 0n;

    for (const value of pixels) {
      bits <<= 1n;
      if (value >= average) {
        bits |= 1n;
      }
    }

    return bits.toString(16).padStart(16, "0");
  }

  private async directoryExists(directory: string): Promise<boolean> {
    try {
      const stat = await fs.stat(directory);
      return stat.isDirectory();
    } catch {
      return false;
    }
  }

  private async fileExists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }
}
