export type AssetType = "icon" | "image";

export type AssetCandidate = {
  absolutePath: string;
  relativePath: string;
  extension: string;
};

export type AssetMatch = {
  exists: true;
  path: string;
  absolutePath: string;
  similarity: number;
  matchType: "svg" | "raster";
  suggestedImport: string;
};

export type AssetMissing = {
  exists: false;
  similarity: number;
  closestMatch?: {
    path: string;
    absolutePath: string;
    similarity: number;
    suggestedImport: string;
  };
};

export type CheckAssetResult = AssetMatch | AssetMissing;

export type AddAssetResult =
  | (AssetMatch & { added: false; message: string })
  | {
      added: true;
      exists: false;
      path: string;
      absolutePath: string;
      suggestedImport: string;
      message: string;
    };
