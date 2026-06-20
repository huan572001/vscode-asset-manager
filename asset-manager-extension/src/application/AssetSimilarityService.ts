import Fuse from "fuse.js";
import path from "node:path";

import { AssetRecord, SimilarAsset } from "../domain/Asset.js";
import { rasterExtensions } from "../domain/AssetRules.js";
import { inferTags } from "../domain/AiTagger.js";
import { hashSimilarity } from "../domain/ImageHash.js";
import { svgSimilarity } from "../domain/SvgNormalizer.js";
import { FileSystemAssetRepository } from "../infrastructure/FileSystemAssetRepository.js";

export interface AssetSimilarityLogger {
  debug(message: string): void;
}

export class AssetSimilarityService {
  private lastWarning?: string;

  constructor(
    private readonly repository: FileSystemAssetRepository,
    private readonly logger?: AssetSimilarityLogger
  ) {}

  consumeLastWarning(): string | undefined {
    const warning = this.lastWarning;
    this.lastWarning = undefined;
    return warning;
  }

  async findSimilar(inputAbsolutePath: string, assets: AssetRecord[], limit = Number.POSITIVE_INFINITY): Promise<SimilarAsset[]> {
    const extension = path.extname(inputAbsolutePath).toLowerCase();
    const directMatches = extension === ".svg"
      ? await this.findSimilarSvg(inputAbsolutePath, assets)
      : rasterExtensions.has(extension)
        ? await this.findSimilarRaster(inputAbsolutePath, assets)
        : [];
    const fuzzyMatches = this.findSimilarByText(inputAbsolutePath, assets);

    const byPath = new Map<string, SimilarAsset>();
    for (const match of [...directMatches, ...fuzzyMatches]) {
      const existing = byPath.get(match.asset.path);
      if (!existing || compareMatches(match, existing, inputAbsolutePath) < 0) {
        byPath.set(match.asset.path, match);
      }
    }

    return [...byPath.values()]
      .map((match) => prioritizeExactInputMatch(match, inputAbsolutePath))
      .sort((left, right) => compareMatches(left, right, inputAbsolutePath))
      .slice(0, limit);
  }

  private async findSimilarSvg(inputAbsolutePath: string, assets: AssetRecord[]): Promise<SimilarAsset[]> {
    const inputRecord = await this.repository.createRecord(inputAbsolutePath);
    this.logger?.debug(`Checking SVG:\n${path.basename(inputAbsolutePath)}`);

    if (inputRecord.svgParseError) {
      this.lastWarning = "Unable to parse SVG. Fallback to filename matching.";
      this.logger?.debug(`SVG parse failed:\n${inputRecord.svgParseError}`);
      return [];
    }

    const inputSignature = {
      content: inputRecord.svgSignature ?? "",
      paths: inputRecord.svgPathSignature ?? "",
      nodeCount: inputRecord.svgNodeCount ?? 0,
      pathCount: inputRecord.svgPathCount ?? 0
    };

    const matches = assets
      .filter((asset) => asset.fileType === "svg")
      .map((asset) => ({
        asset,
        similarity: svgSimilarity(inputSignature, {
          content: asset.svgSignature ?? "",
          paths: asset.svgPathSignature ?? "",
          nodeCount: asset.svgNodeCount ?? 0,
          pathCount: asset.svgPathCount ?? 0,
          parseError: asset.svgParseError
        }),
        reason: "svg" as const
      }));

    const best = matches.reduce<SimilarAsset | undefined>(
      (current, match) => (!current || match.similarity > current.similarity ? match : current),
      undefined
    );
    this.logger?.debug(
      [
        `Nodes:\n${inputSignature.nodeCount}`,
        `Paths:\n${inputSignature.pathCount}`,
        `Similarity:\n${best ? best.similarity.toFixed(2) : "0.00"}`
      ].join("\n\n")
    );

    return matches;
  }

  private async findSimilarRaster(inputAbsolutePath: string, assets: AssetRecord[]): Promise<SimilarAsset[]> {
    const inputRecord = await this.repository.createRecord(inputAbsolutePath);
    if (!inputRecord.hash) {
      return [];
    }

    return assets
      .filter((asset) => asset.hash)
      .map((asset) => ({
        asset,
        similarity: hashSimilarity(inputRecord.hash!, asset.hash!),
        reason: "hash" as const
      }));
  }

  private findSimilarByText(inputAbsolutePath: string, assets: AssetRecord[]): SimilarAsset[] {
    const tags = inferTags(inputAbsolutePath);
    const query = [path.basename(inputAbsolutePath, path.extname(inputAbsolutePath)), ...tags].join(" ");
    const fuse = new Fuse(assets, {
      includeScore: true,
      threshold: 0.45,
      keys: ["filename", "path", "tags"]
    });

    const fuseMatches: SimilarAsset[] = fuse.search(query).map((result) => ({
      asset: result.item,
      similarity: 1 - (result.score ?? 1),
      reason: result.item.tags.some((tag) => tags.includes(tag)) ? "tag" as const : "filename" as const
    }));

    if (fuseMatches.length > 0) {
      return fuseMatches;
    }

    const queryTokens = tokenizeText(query);
    return assets
      .map((asset) => {
        const assetTokens = new Set(tokenizeText([asset.filename, asset.path, ...asset.tags].join(" ")));
        const overlap = queryTokens.filter((token) => assetTokens.has(token)).length;
        const reason = asset.tags.some((tag) => tags.includes(tag)) ? "tag" as const : "filename" as const;
        return {
          asset,
          similarity: queryTokens.length === 0 ? 0 : overlap / queryTokens.length,
          reason
        };
      })
      .filter((match) => match.similarity > 0);
  }
}

function tokenizeText(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function prioritizeExactInputMatch(match: SimilarAsset, inputAbsolutePath: string): SimilarAsset {
  if (!samePath(match.asset.absolutePath, inputAbsolutePath)) {
    return match;
  }

  if (match.similarity >= 1) {
    return match;
  }

  return {
    ...match,
    similarity: 1
  };
}

function compareMatches(left: SimilarAsset, right: SimilarAsset, inputAbsolutePath: string): number {
  const leftExactPath = samePath(left.asset.absolutePath, inputAbsolutePath) ? 1 : 0;
  const rightExactPath = samePath(right.asset.absolutePath, inputAbsolutePath) ? 1 : 0;
  if (leftExactPath !== rightExactPath) {
    return rightExactPath - leftExactPath;
  }

  const leftVisualPriority = visualPriority(left);
  const rightVisualPriority = visualPriority(right);
  if (leftVisualPriority !== rightVisualPriority) {
    return rightVisualPriority - leftVisualPriority;
  }

  if (left.similarity !== right.similarity) {
    return right.similarity - left.similarity;
  }

  return left.asset.path.localeCompare(right.asset.path);
}

function visualPriority(match: SimilarAsset): number {
  if (match.reason === "svg" || match.reason === "hash") {
    return 2;
  }

  return 1;
}

function samePath(left: string, right: string): boolean {
  return path.resolve(left) === path.resolve(right);
}
