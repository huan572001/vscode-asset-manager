import { parse } from "svgson";

export type SvgSignature = {
  content: string;
  paths: string;
  nodeCount: number;
  pathCount: number;
  parseError?: string;
};

type SvgNode = {
  name?: unknown;
  type?: unknown;
  value?: unknown;
  attributes?: unknown;
  children?: unknown;
};

type TraversalFrame =
  | {
      phase: "enter";
      node: SvgNode;
    }
  | {
      phase: "exit";
      tag: string;
    };

const ignoredAttributes = new Set([
  "width",
  "height",
  "fill",
  "stroke",
  "stroke-width",
  "class",
  "style",
  "id",
  "data-name",
  "xmlns",
  "version"
]);

const geometryTags = new Set(["path", "circle", "rect", "polygon", "polyline", "ellipse", "line"]);
const maxComparableLength = 12_000;

export async function normalizeSvg(svg: string): Promise<SvgSignature> {
  const withoutNoise = stripSvgNoise(svg);

  try {
    const parsed = await parse(withoutNoise);
    return normalizeParsedSvg(parsed);
  } catch (error) {
    return {
      content: "",
      paths: "",
      nodeCount: 0,
      pathCount: 0,
      parseError: error instanceof Error ? error.message : String(error)
    };
  }
}

export function normalizeParsedSvg(root: unknown): SvgSignature {
  if (!isObjectNode(root)) {
    return { content: "", paths: "", nodeCount: 0, pathCount: 0, parseError: "SVG root is not an object." };
  }

  const visited = new WeakSet<object>();
  const paths: string[] = [];
  const content: string[] = [];
  const stack: TraversalFrame[] = [{ phase: "enter", node: root }];
  let nodeCount = 0;

  while (stack.length > 0) {
    const frame = stack.pop();
    if (!frame) {
      continue;
    }

    if (frame.phase === "exit") {
      content.push(`</${frame.tag}>`);
      continue;
    }

    const node = frame.node;
    if (visited.has(node)) {
      continue;
    }
    visited.add(node);

    const name = typeof node.name === "string" ? node.name : "";
    const tag = name.trim().toLowerCase();
    if (!tag) {
      continue;
    }

    nodeCount += 1;
    const attributes = normalizeAttributes(node.attributes);
    const geometry = normalizeGeometry(tag, attributes);
    if (geometry) {
      paths.push(geometry);
    }

    const attrs = attributes.map(([attrName, value]) => `${attrName}="${value}"`).join(" ");
    content.push(attrs ? `<${tag} ${attrs}>` : `<${tag}>`);
    stack.push({ phase: "exit", tag });

    const children = Array.isArray(node.children) ? node.children : [];
    for (let index = children.length - 1; index >= 0; index -= 1) {
      const child = children[index];
      if (isObjectNode(child)) {
        stack.push({ phase: "enter", node: child });
      }
    }
  }

  return {
    content: content.join(""),
    paths: paths.sort().join("|"),
    nodeCount,
    pathCount: paths.length
  };
}

export function collectPathD(root: unknown): string[] {
  if (!isObjectNode(root)) {
    return [];
  }

  const visited = new WeakSet<object>();
  const paths: string[] = [];
  const stack: SvgNode[] = [root];

  while (stack.length > 0) {
    const node = stack.pop();
    if (!node || visited.has(node)) {
      continue;
    }
    visited.add(node);

    const name = typeof node.name === "string" ? node.name.toLowerCase() : "";
    const d = name === "path" ? getAttribute(node.attributes, "d") : undefined;
    if (d) {
      paths.push(normalizePathData(d));
    }

    const children = Array.isArray(node.children) ? node.children : [];
    for (let index = children.length - 1; index >= 0; index -= 1) {
      const child = children[index];
      if (isObjectNode(child)) {
        stack.push(child);
      }
    }
  }

  return paths;
}

export function svgSimilarity(left: SvgSignature, right: SvgSignature): number {
  if (left.parseError || right.parseError) {
    return 0;
  }

  if (left.paths && left.paths === right.paths) {
    return 1;
  }

  if (left.content && left.content === right.content) {
    return 1;
  }

  return stringSimilarity(left.paths || left.content, right.paths || right.content);
}

function stripSvgNoise(svg: string): string {
  return svg
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!doctype[\s\S]*?>/gi, "")
    .trim();
}

function normalizeAttributes(attributes: unknown): [string, string][] {
  if (!attributes || typeof attributes !== "object") {
    return [];
  }

  return Object.entries(attributes as Record<string, unknown>)
    .map(([name, value]): [string, string] => [name.toLowerCase(), normalizeAttributeValue(name, value)])
    .filter(([name]) => !ignoredAttributes.has(name))
    .sort(([left], [right]) => left.localeCompare(right));
}

function getAttribute(attributes: unknown, name: string): string | undefined {
  if (!attributes || typeof attributes !== "object") {
    return undefined;
  }

  const value = (attributes as Record<string, unknown>)[name];
  return typeof value === "string" && value.trim() ? value : undefined;
}

function isObjectNode(value: unknown): value is SvgNode & object {
  return Boolean(value && typeof value === "object");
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

function normalizeGeometry(tag: string, attributes: [string, string][]): string | undefined {
  if (!geometryTags.has(tag)) {
    return undefined;
  }

  if (tag === "path") {
    const d = attributes.find(([name]) => name === "d")?.[1];
    return d ? `path:${normalizePathData(d)}` : undefined;
  }

  const comparableAttributes = attributes
    .filter(([name]) => geometryAttributeNames(tag).has(name))
    .map(([name, value]) => `${name}=${name === "points" ? normalizePoints(value) : normalizeNumericTokens(value)}`);

  if (tag === "rect" && comparableAttributes.every((attribute) => attribute.startsWith("rx=") || attribute.startsWith("ry="))) {
    return undefined;
  }

  return comparableAttributes.length > 0 ? `${tag}:${comparableAttributes.join(";")}` : tag;
}

function geometryAttributeNames(tag: string): Set<string> {
  switch (tag) {
    case "circle":
      return new Set(["cx", "cy", "r"]);
    case "rect":
      return new Set(["x", "y", "width", "height", "rx", "ry"]);
    case "polygon":
    case "polyline":
      return new Set(["points"]);
    case "ellipse":
      return new Set(["cx", "cy", "rx", "ry"]);
    case "line":
      return new Set(["x1", "y1", "x2", "y2"]);
    default:
      return new Set(["d"]);
  }
}

function normalizeAttributeValue(name: string, value: unknown): string {
  const raw = String(value).trim();
  if (name.toLowerCase() === "d") {
    return normalizePathData(raw);
  }

  if (name.toLowerCase() === "points") {
    return normalizePoints(raw);
  }

  return normalizeNumericTokens(raw);
}

function normalizePoints(points: string): string {
  return normalizeNumericTokens(points)
    .replace(/\s+/g, " ")
    .replace(/\s*,\s*/g, ",")
    .trim();
}

function normalizeNumericTokens(value: string): string {
  return value
    .replace(/(-?\d*\.\d+|-?\d+)/g, (number) => String(Number(Number(number).toFixed(4))))
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function stringSimilarity(left: string, right: string): number {
  if (!left || !right) {
    return 0;
  }

  if (left.length > maxComparableLength || right.length > maxComparableLength) {
    return tokenSimilarity(left, right);
  }

  const distance = levenshtein(left, right);
  return 1 - distance / Math.max(left.length, right.length);
}

function tokenSimilarity(left: string, right: string): number {
  if (left.includes(right) || right.includes(left)) {
    return Math.min(left.length, right.length) / Math.max(left.length, right.length);
  }

  const leftTokens = tokenSet(left);
  const rightTokens = tokenSet(right);
  if (leftTokens.size === 0 || rightTokens.size === 0) {
    return 0;
  }

  let intersection = 0;
  for (const token of leftTokens) {
    if (rightTokens.has(token)) {
      intersection += 1;
    }
  }

  return intersection / Math.max(leftTokens.size, rightTokens.size);
}

function tokenSet(value: string): Set<string> {
  const tokens = new Set<string>();
  const chunkSize = 16;
  const step = 8;

  for (let index = 0; index < value.length; index += step) {
    tokens.add(value.slice(index, index + chunkSize));
  }

  return tokens;
}

function levenshtein(left: string, right: string): number {
  const previous = Array.from({ length: right.length + 1 }, (_value, index) => index);
  const current = Array.from({ length: right.length + 1 }, () => 0);

  for (let i = 1; i <= left.length; i += 1) {
    current[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const substitutionCost = left[i - 1] === right[j - 1] ? 0 : 1;
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + substitutionCost);
    }
    previous.splice(0, previous.length, ...current);
  }

  return previous[right.length];
}
