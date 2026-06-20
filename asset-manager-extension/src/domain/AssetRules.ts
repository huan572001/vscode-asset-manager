import path from "node:path";

import { AssetFileType, AssetKind } from "./Asset.js";

export const supportedExtensions = new Set([".svg", ".png", ".jpg", ".jpeg", ".webp"]);
export const rasterExtensions = new Set([".png", ".jpg", ".jpeg", ".webp"]);

export function getFileType(filePath: string): AssetFileType {
  const extension = path.extname(filePath).slice(1).toLowerCase();
  if (!["svg", "png", "jpg", "jpeg", "webp"].includes(extension)) {
    throw new Error(`Unsupported asset file type: ${extension}`);
  }

  return extension as AssetFileType;
}

export function inferAssetKind(relativePath: string): AssetKind | "public" {
  const normalized = relativePath.toLowerCase().replaceAll(path.sep, "/");

  if (normalized.includes("/icons/") || normalized.startsWith("icons/") || normalized.endsWith("/icons")) {
    return "icon";
  }

  if (normalized.startsWith("public/")) {
    return "public";
  }

  if (normalized.includes("/images/") || normalized.startsWith("images/") || normalized.endsWith("/images")) {
    return "image";
  }

  return "image";
}
