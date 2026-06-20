import fs from "node:fs/promises";

export type NormalizedSvg = {
  contentSignature: string;
  pathSignature: string;
};

const IGNORED_ATTRIBUTES = new Set([
  "width",
  "height",
  "fill",
  "stroke",
  "stroke-width",
  "class",
  "id",
  "style",
  "xmlns",
  "version"
]);

export async function normalizeSvgFile(filePath: string): Promise<NormalizedSvg> {
  const raw = await fs.readFile(filePath, "utf8");
  return normalizeSvg(raw);
}

export function normalizeSvg(raw: string): NormalizedSvg {
  const withoutNoise = raw
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!doctype[\s\S]*?>/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  const pathSignature = extractPathData(withoutNoise);
  const contentSignature = withoutNoise
    .replace(/\s(?:width|height|fill|stroke|stroke-width|class|id|style|xmlns|version)="[^"]*"/gi, "")
    .replace(/\s(?:width|height|fill|stroke|stroke-width|class|id|style|xmlns|version)='[^']*'/gi, "")
    .replace(/<([a-z0-9:-]+)([^>]*)>/gi, (_match, tagName: string, attrs: string) => {
      const normalizedAttributes = normalizeAttributes(attrs);
      return normalizedAttributes ? `<${tagName.toLowerCase()} ${normalizedAttributes}>` : `<${tagName.toLowerCase()}>`;
    })
    .replace(/>\s+</g, "><")
    .toLowerCase();

  return {
    contentSignature,
    pathSignature
  };
}

export function svgSimilarity(left: NormalizedSvg, right: NormalizedSvg): number {
  if (left.pathSignature && left.pathSignature === right.pathSignature) {
    return 1;
  }

  if (left.contentSignature === right.contentSignature) {
    return 1;
  }

  return stringSimilarity(left.pathSignature || left.contentSignature, right.pathSignature || right.contentSignature);
}

function extractPathData(svg: string): string {
  const paths = [...svg.matchAll(/<path\b[^>]*\sd=(["'])(.*?)\1[^>]*>/gi)]
    .map((match) => normalizePathData(match[2] ?? ""))
    .filter(Boolean)
    .sort();

  return paths.join("|");
}

function normalizePathData(pathData: string): string {
  return pathData
    .replace(/,/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\s*([a-zA-Z])\s*/g, "$1")
    .replace(/(-?\d*\.\d+|-?\d+)/g, (value) => String(Number(Number(value).toFixed(4))))
    .trim()
    .toLowerCase();
}

function normalizeAttributes(attrs: string): string {
  return [...attrs.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)=(["'])(.*?)\2/g)]
    .map((match) => ({
      name: match[1].toLowerCase(),
      value: match[3].trim()
    }))
    .filter((attribute) => !IGNORED_ATTRIBUTES.has(attribute.name))
    .sort((left, right) => left.name.localeCompare(right.name))
    .map((attribute) => `${attribute.name}="${attribute.value}"`)
    .join(" ");
}

function stringSimilarity(left: string, right: string): number {
  if (!left || !right) {
    return 0;
  }

  const distance = levenshtein(left, right);
  return 1 - distance / Math.max(left.length, right.length);
}

function levenshtein(left: string, right: string): number {
  const previous = Array.from({ length: right.length + 1 }, (_value, index) => index);
  const current = Array.from({ length: right.length + 1 }, () => 0);

  for (let i = 1; i <= left.length; i += 1) {
    current[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const substitutionCost = left[i - 1] === right[j - 1] ? 0 : 1;
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + substitutionCost
      );
    }

    previous.splice(0, previous.length, ...current);
  }

  return previous[right.length];
}
