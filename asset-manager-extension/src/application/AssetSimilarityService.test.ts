import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { AssetRecord } from "../domain/Asset.js";
import { FileSystemAssetRepository } from "../infrastructure/FileSystemAssetRepository.js";
import { AssetSimilarityService } from "./AssetSimilarityService.js";

describe("AssetSimilarityService", () => {
  it("falls back to filename matching when SVG parsing fails", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "asset-similarity-test-"));
    const inputPath = path.join(root, "search-icon.svg");
    await fs.writeFile(inputPath, "<svg><g></svg>");
    const logs: string[] = [];
    const service = new AssetSimilarityService(new FileSystemAssetRepository(root), {
      debug: (message) => logs.push(message)
    });
    const indexedAsset: AssetRecord = {
      filename: "search-icon.svg",
      path: "src/components/icons/search-icon.svg",
      absolutePath: path.join(root, "src/components/icons/search-icon.svg"),
      tags: ["search", "icon"],
      fileType: "svg",
      kind: "icon",
      updatedAt: new Date(0).toISOString()
    };

    const matches = await service.findSimilar(inputPath, [indexedAsset], 3);

    expect(service.consumeLastWarning()).toBe("Unable to parse SVG. Fallback to filename matching.");
    expect(matches[0]?.reason).toBe("tag");
    expect(matches[0]?.asset.path).toBe(indexedAsset.path);
    expect(logs.join("\n")).toContain("SVG parse failed:");
  });
});
