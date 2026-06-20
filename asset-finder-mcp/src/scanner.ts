import fs from "node:fs/promises";
import path from "node:path";

import { ASSET_DIRECTORIES, SUPPORTED_EXTENSIONS } from "./constants.js";
import { toProjectRelativePath } from "./pathUtils.js";
import { AssetCandidate } from "./types.js";

export async function scanAssets(projectRoot: string): Promise<AssetCandidate[]> {
  const groups = await Promise.all(
    ASSET_DIRECTORIES.map(async (directory) => {
      const absoluteDirectory = path.join(projectRoot, directory);
      if (!(await directoryExists(absoluteDirectory))) {
        return [];
      }

      return walkAssetDirectory(projectRoot, absoluteDirectory);
    })
  );

  return groups.flat();
}

async function walkAssetDirectory(projectRoot: string, directory: string): Promise<AssetCandidate[]> {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const absolutePath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        return walkAssetDirectory(projectRoot, absolutePath);
      }

      if (!entry.isFile()) {
        return [];
      }

      const extension = path.extname(entry.name).toLowerCase();
      if (!SUPPORTED_EXTENSIONS.has(extension)) {
        return [];
      }

      return [
        {
          absolutePath,
          relativePath: toProjectRelativePath(projectRoot, absolutePath),
          extension
        }
      ];
    })
  );

  return nested.flat();
}

async function directoryExists(directory: string): Promise<boolean> {
  try {
    const stat = await fs.stat(directory);
    return stat.isDirectory();
  } catch {
    return false;
  }
}
