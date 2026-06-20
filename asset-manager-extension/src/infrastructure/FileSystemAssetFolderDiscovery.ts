import { Dirent } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";

import { AssetFolderDiscovery } from "../application/AssetConfigurationService.js";
import { AssetFolderCandidate } from "../domain/AssetConfiguration.js";
import { supportedExtensions } from "../domain/AssetRules.js";

const preferredCandidates = [
  "src/assets",
  "src/images",
  "src/icons",
  "public/assets",
  "public/images",
  "assets",
  "images",
  "icons"
] as const;

const ignoredDirectories = new Set([
  ".asset-manager",
  ".git",
  ".hg",
  ".svn",
  "node_modules",
  "out",
  "dist",
  "build",
  "coverage"
]);

export class FileSystemAssetFolderDiscovery implements AssetFolderDiscovery {
  constructor(private readonly projectRoot: string) {}

  async discover(): Promise<AssetFolderCandidate[]> {
    const candidates = new Set<string>(preferredCandidates);
    await this.discoverByName(this.projectRoot, candidates, 0);

    const discovered = await Promise.all(
      [...candidates].map(async (folder) => ({
        folder,
        fileCount: await this.countAssets(folder),
        exists: await this.directoryExists(folder)
      }))
    );

    return discovered
      .filter((candidate) => candidate.exists && candidate.fileCount > 0)
      .map(({ folder, fileCount }) => ({ folder, fileCount }))
      .sort((left, right) => right.fileCount - left.fileCount || left.folder.localeCompare(right.folder));
  }

  async directoryExists(folder: string): Promise<boolean> {
    try {
      const stat = await fs.stat(path.join(this.projectRoot, folder));
      return stat.isDirectory();
    } catch {
      return false;
    }
  }

  async countAssets(folder: string): Promise<number> {
    const absoluteFolder = path.join(this.projectRoot, folder);
    if (!(await this.directoryExists(folder))) {
      return 0;
    }

    return this.countAssetsInDirectory(absoluteFolder);
  }

  private async discoverByName(directory: string, candidates: Set<string>, depth: number): Promise<void> {
    if (depth > 5) {
      return;
    }

    let entries: Dirent[];
    try {
      entries = await fs.readdir(directory, { withFileTypes: true });
    } catch {
      return;
    }

    await Promise.all(
      entries.map(async (entry) => {
        if (!entry.isDirectory() || ignoredDirectories.has(entry.name)) {
          return;
        }

        const absolutePath = path.join(directory, entry.name);
        const relativePath = path.relative(this.projectRoot, absolutePath).replaceAll(path.sep, "/");
        if (["assets", "images", "icons"].includes(entry.name.toLowerCase())) {
          candidates.add(relativePath);
        }

        await this.discoverByName(absolutePath, candidates, depth + 1);
      })
    );
  }

  private async countAssetsInDirectory(directory: string): Promise<number> {
    let entries: Dirent[];
    try {
      entries = await fs.readdir(directory, { withFileTypes: true });
    } catch {
      return 0;
    }

    const counts = await Promise.all(
      entries.map(async (entry) => {
        const absolutePath = path.join(directory, entry.name);
        if (entry.isDirectory()) {
          if (ignoredDirectories.has(entry.name)) {
            return 0;
          }

          return this.countAssetsInDirectory(absolutePath);
        }

        return entry.isFile() && supportedExtensions.has(path.extname(entry.name).toLowerCase()) ? 1 : 0;
      })
    );

    return counts.reduce((total, count) => total + count, 0);
  }
}
