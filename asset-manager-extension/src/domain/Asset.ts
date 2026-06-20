export type AssetKind = "icon" | "image";
export type AssetFileType = "svg" | "png" | "jpg" | "jpeg" | "webp";

export type AssetRecord = {
  filename: string;
  path: string;
  absolutePath: string;
  width?: number;
  height?: number;
  hash?: string;
  svgSignature?: string;
  svgPathSignature?: string;
  svgNodeCount?: number;
  svgPathCount?: number;
  svgParseError?: string;
  tags: string[];
  fileType: AssetFileType;
  kind: AssetKind | "public";
  updatedAt: string;
};

export type SimilarAsset = {
  asset: AssetRecord;
  similarity: number;
  reason: "svg" | "hash" | "filename" | "tag";
};

export type AssetMatch = {
  path: string;
  absolutePath: string;
  filename: string;
  similarity: number;
  matchType: "svg" | "hash" | "filename" | "tag";
  suggestedImport: string;
};

export type CheckAssetResult = {
  exists: boolean;
  matches: AssetMatch[];
};

export type AddAssetResult = {
  added: boolean;
  path: string;
  absolutePath: string;
  importAlias: string;
  importStatement: string;
};
