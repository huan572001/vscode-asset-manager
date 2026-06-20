import path from "node:path";

import { AssetType } from "./types.js";

export function getProjectRoot(): string {
  const argRootIndex = process.argv.findIndex((arg) => arg === "--project-root");
  const argRoot = argRootIndex >= 0 ? process.argv[argRootIndex + 1] : undefined;
  return path.resolve(argRoot ?? process.env.ASSET_FINDER_PROJECT_ROOT ?? process.cwd());
}

export function toPosixPath(value: string): string {
  return value.split(path.sep).join("/");
}

export function toProjectRelativePath(projectRoot: string, absolutePath: string): string {
  return toPosixPath(path.relative(projectRoot, absolutePath));
}

export function getDestinationDirectory(type: AssetType): string {
  return type === "icon" ? "public/assets/Icons" : "public/assets/images";
}

export function getSuggestedImport(projectRoot: string, absolutePath: string): string {
  const relativePath = toProjectRelativePath(projectRoot, absolutePath);
  const srcAssetPrefix = "src/assets/";

  if (relativePath.startsWith(srcAssetPrefix)) {
    return `@/assets/${relativePath.slice(srcAssetPrefix.length)}`;
  }

  if (relativePath.startsWith("public/")) {
    return `/${relativePath.slice("public/".length)}`;
  }

  return relativePath;
}
