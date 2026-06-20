import fs from "node:fs/promises";
import path from "node:path";

import { RASTER_EXTENSIONS, SIMILARITY_THRESHOLD, SUPPORTED_EXTENSIONS } from "./constants.js";
import { perceptualHash, hashSimilarity } from "./imageHash.js";
import { assetBaseName, uniqueFilePath } from "./nameUtils.js";
import { getDestinationDirectory, getSuggestedImport, toProjectRelativePath } from "./pathUtils.js";
import { scanAssets } from "./scanner.js";
import { normalizeSvgFile, svgSimilarity } from "./svgCompare.js";
import { AddAssetResult, AssetCandidate, AssetMatch, AssetType, CheckAssetResult } from "./types.js";

export async function checkAssetExists(projectRoot: string, inputImagePath: string): Promise<CheckAssetResult> {
  const inputAbsolutePath = await resolveInputPath(projectRoot, inputImagePath);
  const extension = path.extname(inputAbsolutePath).toLowerCase();
  assertSupportedExtension(extension);

  const candidates = (await scanAssets(projectRoot)).filter((candidate) => candidate.extension === extension);

  if (extension === ".svg") {
    return checkSvg(projectRoot, inputAbsolutePath, candidates);
  }

  if (RASTER_EXTENSIONS.has(extension)) {
    return checkRaster(projectRoot, inputAbsolutePath, candidates);
  }

  throw new Error(`Unsupported file extension: ${extension}`);
}

export async function addAsset(
  projectRoot: string,
  inputImagePath: string,
  type: AssetType,
  name?: string
): Promise<AddAssetResult> {
  const existing = await checkAssetExists(projectRoot, inputImagePath);
  if (existing.exists) {
    return {
      ...existing,
      added: false,
      message: "Asset already exists in the project."
    };
  }

  const inputAbsolutePath = await resolveInputPath(projectRoot, inputImagePath);
  const extension = path.extname(inputAbsolutePath).toLowerCase();
  assertSupportedExtension(extension);

  const destinationDirectory = path.join(projectRoot, getDestinationDirectory(type));
  await fs.mkdir(destinationDirectory, { recursive: true });

  const baseName = assetBaseName(inputAbsolutePath, name);
  const destinationPath = await uniqueFilePath(destinationDirectory, baseName, extension);
  await fs.copyFile(inputAbsolutePath, destinationPath);

  return {
    added: true,
    exists: false,
    path: toProjectRelativePath(projectRoot, destinationPath),
    absolutePath: destinationPath,
    suggestedImport: getSuggestedImport(projectRoot, destinationPath),
    message: "Asset copied into the project."
  };
}

async function checkSvg(
  projectRoot: string,
  inputAbsolutePath: string,
  candidates: AssetCandidate[]
): Promise<CheckAssetResult> {
  const inputSvg = await normalizeSvgFile(inputAbsolutePath);
  let best: AssetMatch | undefined;

  for (const candidate of candidates) {
    const candidateSvg = await normalizeSvgFile(candidate.absolutePath);
    const similarity = svgSimilarity(inputSvg, candidateSvg);
    if (!best || similarity > best.similarity) {
      best = toAssetMatch(projectRoot, candidate, similarity, "svg");
    }
  }

  return finalizeMatch(best);
}

async function checkRaster(
  projectRoot: string,
  inputAbsolutePath: string,
  candidates: AssetCandidate[]
): Promise<CheckAssetResult> {
  const inputHash = await perceptualHash(inputAbsolutePath);
  let best: AssetMatch | undefined;

  for (const candidate of candidates) {
    const candidateHash = await perceptualHash(candidate.absolutePath);
    const similarity = hashSimilarity(inputHash, candidateHash);
    if (!best || similarity > best.similarity) {
      best = toAssetMatch(projectRoot, candidate, similarity, "raster");
    }
  }

  return finalizeMatch(best);
}

function finalizeMatch(best?: AssetMatch): CheckAssetResult {
  if (best && best.similarity >= SIMILARITY_THRESHOLD) {
    return best;
  }

  return {
    exists: false,
    similarity: best?.similarity ?? 0,
    closestMatch: best
      ? {
          path: best.path,
          absolutePath: best.absolutePath,
          similarity: best.similarity,
          suggestedImport: best.suggestedImport
        }
      : undefined
  };
}

function toAssetMatch(
  projectRoot: string,
  candidate: AssetCandidate,
  similarity: number,
  matchType: "svg" | "raster"
): AssetMatch {
  return {
    exists: true,
    path: candidate.relativePath,
    absolutePath: candidate.absolutePath,
    similarity,
    matchType,
    suggestedImport: getSuggestedImport(projectRoot, candidate.absolutePath)
  };
}

async function resolveInputPath(projectRoot: string, inputImagePath: string): Promise<string> {
  const absolutePath = path.isAbsolute(inputImagePath)
    ? inputImagePath
    : path.resolve(projectRoot, inputImagePath);

  const stat = await fs.stat(absolutePath);
  if (!stat.isFile()) {
    throw new Error(`Input path is not a file: ${inputImagePath}`);
  }

  return absolutePath;
}

function assertSupportedExtension(extension: string): void {
  if (!SUPPORTED_EXTENSIONS.has(extension)) {
    throw new Error(`Unsupported file extension "${extension}". Supported: svg, png, jpg, jpeg, webp.`);
  }
}
