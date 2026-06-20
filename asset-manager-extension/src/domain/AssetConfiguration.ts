export type AssetManagerConfig = {
  assetFolders: string[];
};

export type AssetFolderCandidate = {
  folder: string;
  fileCount: number;
};

export type AssetFolderScanSummary = {
  folder: string;
  fileCount: number;
  exists: boolean;
};

export type AssetIndexRebuildResult<TAsset> = {
  assets: TAsset[];
  folders: AssetFolderScanSummary[];
  totalAssets: number;
};

export function normalizeAssetFolders(folders: readonly string[]): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const folder of folders) {
    const value = folder.trim().replaceAll("\\", "/").replace(/^\/+/, "").replace(/\/+$/, "");
    if (!value || value.includes("..") || seen.has(value)) {
      continue;
    }

    seen.add(value);
    normalized.push(value);
  }

  return normalized;
}
