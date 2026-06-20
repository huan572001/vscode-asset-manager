export const ASSET_DIRECTORIES = [
  "src/assets/icons",
  "src/assets/images",
  "public/images",
  "public/assets"
] as const;

export const SUPPORTED_EXTENSIONS = new Set([".svg", ".png", ".jpg", ".jpeg", ".webp"]);

export const RASTER_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp"]);

export const SIMILARITY_THRESHOLD = 0.9;
