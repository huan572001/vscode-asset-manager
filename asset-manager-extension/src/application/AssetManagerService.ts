import path from "node:path";

import { AddAssetResult, AssetKind, AssetMatch, CheckAssetResult, SimilarAsset } from "../domain/Asset.js";
import { supportedExtensions } from "../domain/AssetRules.js";
import { importAliasFor, importStatementFor, relativeProjectPath } from "../domain/ImportPath.js";
import { kebabCase } from "../domain/KebabCase.js";
import { FileSystemAssetRepository } from "../infrastructure/FileSystemAssetRepository.js";
import { AssetConfigurationService } from "./AssetConfigurationService.js";
import { AssetIndexService } from "./AssetIndexService.js";
import { AssetSimilarityService } from "./AssetSimilarityService.js";

export class AssetManagerService {
  constructor(
    private readonly projectRoot: string,
    private readonly repository: FileSystemAssetRepository,
    private readonly indexService: AssetIndexService,
    private readonly similarityService: AssetSimilarityService,
    private readonly configuration: AssetConfigurationService,
    private readonly similarityThreshold: number,
    private readonly maxMatches = 20
  ) {}

  async checkAssetExists(inputAbsolutePath: string): Promise<CheckAssetResult> {
    this.assertSupported(inputAbsolutePath);
    const matches = await this.findSimilarAssets(inputAbsolutePath);

    return {
      exists: matches.length > 0,
      matches
    };
  }

  async findSimilarAssets(inputAbsolutePath: string, limit = this.maxMatches): Promise<AssetMatch[]> {
    this.assertSupported(inputAbsolutePath);
    const matches = await this.similarityService.findSimilar(inputAbsolutePath, this.indexService.getAll());

    return matches
      .filter((match) => match.similarity >= this.similarityThreshold)
      .sort((left, right) => right.similarity - left.similarity)
      .slice(0, limit)
      .map((match) => this.toAssetMatch(match));
  }

  consumeLastWarning(): string | undefined {
    return this.similarityService.consumeLastWarning();
  }

  async addAsset(inputAbsolutePath: string, kind: AssetKind, name?: string): Promise<AddAssetResult> {
    const existing = await this.checkAssetExists(inputAbsolutePath);
    if (existing.exists) {
      const best = existing.matches[0];
      if (!best) {
        throw new Error("Asset exists result did not include a match.");
      }

      return {
        added: false,
        path: best.path,
        absolutePath: best.absolutePath,
        importAlias: importAliasFor(best.path),
        importStatement: importStatementFor(best.path)
      };
    }

    const extension = path.extname(inputAbsolutePath).toLowerCase();
    const rawBaseName = name?.trim() || path.basename(inputAbsolutePath, extension);
    const baseName = kebabCase(rawBaseName) || "asset";
    const destinationDirectory = path.join(this.projectRoot, await this.configuration.destinationFolderFor(kind));
    const destinationPath = await this.repository.uniquePath(destinationDirectory, baseName, extension);
    await this.repository.copyAsset(inputAbsolutePath, destinationPath);
    await this.indexService.rebuild();

    const relativePath = relativeProjectPath(this.projectRoot, destinationPath);
    return {
      added: true,
      path: relativePath,
      absolutePath: destinationPath,
      importAlias: importAliasFor(relativePath),
      importStatement: importStatementFor(relativePath)
    };
  }

  importForAsset(absolutePath: string): { importAlias: string; importStatement: string } {
    const relativePath = relativeProjectPath(this.projectRoot, absolutePath);
    return {
      importAlias: importAliasFor(relativePath),
      importStatement: importStatementFor(relativePath)
    };
  }

  private assertSupported(filePath: string): void {
    const extension = path.extname(filePath).toLowerCase();
    if (!supportedExtensions.has(extension)) {
      throw new Error(`Unsupported asset type: ${extension}`);
    }
  }

  private toAssetMatch(match: SimilarAsset): AssetMatch {
    return {
      path: match.asset.path,
      absolutePath: match.asset.absolutePath,
      filename: match.asset.filename,
      similarity: match.similarity,
      matchType: match.reason,
      suggestedImport: suggestedImportFor(match.asset.path)
    };
  }
}

function suggestedImportFor(relativePath: string): string {
  const alias = importAliasFor(relativePath);
  return alias.startsWith("/") ? alias : importStatementFor(relativePath);
}
