import { describe, expect, it } from "vitest";

import { collectPathD, normalizeParsedSvg, normalizeSvg, svgSimilarity } from "./SvgNormalizer.js";

describe("normalizeSvg", () => {
  it("ignores visual noise and matches path data", async () => {
    const left = await normalizeSvg('<svg width="24" height="24"><path fill="red" d="M 1 2 L 3 4"/></svg>');
    const right = await normalizeSvg('<svg class="x" style="color:red"><path stroke="blue" d="M1 2L3 4"/></svg>');

    expect(svgSimilarity(left, right)).toBe(1);
  });

  it("normalizes figma-style svg with defs, clipPath and mask", async () => {
    const result = await normalizeSvg(`
      <svg width="120" height="120" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <clipPath id="clip0"><rect width="120" height="120" rx="16"/></clipPath>
          <mask id="mask0"><path d="M 0 0 H 120 V 120 H 0 Z" fill="white"/></mask>
        </defs>
        <g clip-path="url(#clip0)">
          <g mask="url(#mask0)">
            <path d="M 10,10 C 20.123456,20.654321 40,40 80,80" fill="#111"/>
          </g>
        </g>
      </svg>
    `);

    expect(result.parseError).toBeUndefined();
    expect(result.nodeCount).toBeGreaterThan(5);
    expect(result.pathCount).toBe(2);
    expect(result.paths).toContain("m10 10c20.1235");
  });

  it("uses stack traversal for thousands of nested nodes", async () => {
    const depth = 3_000;
    const open = "<g>".repeat(depth);
    const close = "</g>".repeat(depth);
    const result = await normalizeSvg(`<svg>${open}<path d="M0 0L1 1"/>${close}</svg>`);

    expect(result.parseError).toBeUndefined();
    expect(result.nodeCount).toBe(depth + 2);
    expect(result.pathCount).toBe(1);
  });

  it("protects traversal from circular references", () => {
    const root: { name: string; attributes: Record<string, string>; children: unknown[] } = {
      name: "svg",
      attributes: {},
      children: []
    };
    const group = { name: "g", attributes: {}, children: [root, { name: "path", attributes: { d: "M0 0" }, children: [] }] };
    root.children.push(group);

    const result = normalizeParsedSvg(root);

    expect(result.nodeCount).toBe(3);
    expect(result.pathCount).toBe(1);
    expect(collectPathD(root)).toEqual(["m0 0"]);
  });

  it("returns parse error instead of throwing for invalid svg", async () => {
    const result = await normalizeSvg("<svg><g></svg>");

    expect(result.parseError).toBeTruthy();
    expect(result.content).toBe("");
    expect(result.paths).toBe("");
  });

  it("uses bounded similarity for very large SVG signatures", () => {
    const large = "M0 0L1 1".repeat(2_000);
    const left = { content: large, paths: large, nodeCount: 1, pathCount: 1 };
    const right = { content: `${large}z`, paths: `${large}z`, nodeCount: 1, pathCount: 1 };

    expect(svgSimilarity(left, right)).toBeGreaterThan(0.95);
  });
});
