import fs from "node:fs/promises";
import path from "node:path";

export function kebabCase(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

export function assetBaseName(inputImagePath: string, name?: string): string {
  const rawName = name?.trim() || path.basename(inputImagePath, path.extname(inputImagePath));
  return kebabCase(rawName) || "asset";
}

export async function uniqueFilePath(directory: string, baseName: string, extension: string): Promise<string> {
  let candidate = path.join(directory, `${baseName}${extension}`);
  let suffix = 2;

  while (await fileExists(candidate)) {
    candidate = path.join(directory, `${baseName}-${suffix}${extension}`);
    suffix += 1;
  }

  return candidate;
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}
