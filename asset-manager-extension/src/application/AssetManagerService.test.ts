import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { AssetConfigurationService } from "./AssetConfigurationService.js";
import { AssetIndexService } from "./AssetIndexService.js";
import { AssetManagerService } from "./AssetManagerService.js";
import { AssetSimilarityService } from "./AssetSimilarityService.js";
import { AssetRecord, SimilarAsset } from "../domain/Asset.js";
import { FileSystemAssetFolderDiscovery } from "../infrastructure/FileSystemAssetFolderDiscovery.js";
import { FileSystemAssetRepository } from "../infrastructure/FileSystemAssetRepository.js";
import { JsonAssetConfigStore } from "../infrastructure/JsonAssetConfigStore.js";
import { JsonAssetIndexStore } from "../infrastructure/JsonAssetIndexStore.js";

describe("AssetManagerService", () => {
  it("indexes assets from configured folders only", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "asset-manager-test-"));
    const repository = new FileSystemAssetRepository(root);
    const configuration = new AssetConfigurationService(
      new JsonAssetConfigStore(root),
      { getConfiguredFolders: () => undefined },
      new FileSystemAssetFolderDiscovery(root)
    );
    await configuration.saveAssetFolders(["src/components/icons"]);
    const index = new AssetIndexService(repository, new JsonAssetIndexStore(root), configuration);

    await fs.mkdir(path.join(root, "src/components/icons"), { recursive: true });
    await fs.writeFile(path.join(root, "src/components/icons/menu.svg"), '<svg><path d="M0 0"/></svg>');
    await fs.mkdir(path.join(root, "public/images"), { recursive: true });
    await fs.writeFile(path.join(root, "public/images/ignored.svg"), '<svg><path d="M1 1"/></svg>');

    const result = await index.rebuildWithSummary();

    expect(result.totalAssets).toBe(1);
    expect(result.assets[0]?.path).toBe("src/components/icons/menu.svg");
    expect(result.folders).toEqual([{ folder: "src/components/icons", fileCount: 1, exists: true }]);
  });

  it("adds a missing asset with kebab-case and avoids overwrites", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "asset-manager-test-"));
    const repository = new FileSystemAssetRepository(root);
    const configuration = new AssetConfigurationService(
      new JsonAssetConfigStore(root),
      { getConfiguredFolders: () => undefined },
      new FileSystemAssetFolderDiscovery(root)
    );
    await configuration.saveAssetFolders(["src/assets/icons"]);
    const index = new AssetIndexService(repository, new JsonAssetIndexStore(root), configuration);
    const service = new AssetManagerService(root, repository, index, new AssetSimilarityService(repository), configuration, 0.9);

    await fs.mkdir(path.join(root, "src/assets/icons"), { recursive: true });
    await fs.writeFile(path.join(root, "src/assets/icons/search.svg"), '<svg><path d="M0 0"/></svg>');
    await fs.writeFile(path.join(root, "incoming.svg"), '<svg><path d="M1 1"/></svg>');
    await index.initialize();

    const result = await service.addAsset(path.join(root, "incoming.svg"), "icon", "Search");

    expect(result.added).toBe(true);
    expect(result.path).toBe("src/assets/icons/search-2.svg");
    expect(result.importStatement).toBe('import Search2 from "@/assets/icons/search-2.svg";');
  });

  it("returns one matching asset", async () => {
    const asset = makeAsset("src/assets/icons/search.svg");
    const service = makeService([{ asset, similarity: 1, reason: "svg" }], 0.9);

    const result = await service.checkAssetExists("/project/incoming/search.svg");

    expect(result.exists).toBe(true);
    expect(result.matches).toEqual([
      {
        path: "src/assets/icons/search.svg",
        absolutePath: "/project/src/assets/icons/search.svg",
        filename: "search.svg",
        similarity: 1,
        matchType: "svg",
        suggestedImport: 'import Search from "@/assets/icons/search.svg";'
      }
    ]);
  });

  it("returns multiple matching assets", async () => {
    const first = makeAsset("src/assets/icons/search.svg");
    const second = makeAsset("public/assets/icon/search-icon.svg");
    const service = makeService([
      { asset: first, similarity: 1, reason: "svg" },
      { asset: second, similarity: 0.96, reason: "filename" }
    ], 0.9);

    const result = await service.checkAssetExists("/project/incoming/search.svg");

    expect(result.exists).toBe(true);
    expect(result.matches).toHaveLength(2);
    expect(result.matches.map((match) => match.path)).toEqual([
      "src/assets/icons/search.svg",
      "public/assets/icon/search-icon.svg"
    ]);
    expect(result.matches[1]?.suggestedImport).toBe("/assets/icon/search-icon.svg");
  });

  it("returns no matches when no asset meets the threshold", async () => {
    const service = makeService([
      { asset: makeAsset("src/assets/icons/search.svg"), similarity: 0.89, reason: "svg" }
    ], 0.9);

    const result = await service.checkAssetExists("/project/incoming/search.svg");

    expect(result).toEqual({
      exists: false,
      matches: []
    });
  });

  it("sorts a 100 percent match first", async () => {
    const service = makeService([
      { asset: makeAsset("src/assets/icons/search-close.svg"), similarity: 0.96, reason: "filename" },
      { asset: makeAsset("src/assets/icons/search.svg"), similarity: 1, reason: "svg" }
    ], 0.9);

    const result = await service.checkAssetExists("/project/incoming/search.svg");

    expect(result.matches.map((match) => match.similarity)).toEqual([1, 0.96]);
    expect(result.matches[0]?.path).toBe("src/assets/icons/search.svg");
  });

  it("does not return assets below the similarity threshold", async () => {
    const service = makeService([
      { asset: makeAsset("src/assets/icons/search.svg"), similarity: 0.91, reason: "svg" },
      { asset: makeAsset("src/assets/icons/close.svg"), similarity: 0.7, reason: "filename" }
    ], 0.9);

    const result = await service.findSimilarAssets("/project/incoming/search.svg");

    expect(result.map((match) => match.path)).toEqual(["src/assets/icons/search.svg"]);
  });

  it("limits matches with maxMatches", async () => {
    const service = makeService([
      { asset: makeAsset("src/assets/icons/search-1.svg"), similarity: 1, reason: "svg" },
      { asset: makeAsset("src/assets/icons/search-2.svg"), similarity: 0.99, reason: "svg" },
      { asset: makeAsset("src/assets/icons/search-3.svg"), similarity: 0.98, reason: "svg" }
    ], 0.9, 2);

    const result = await service.checkAssetExists("/project/incoming/search.svg");

    expect(result.matches.map((match) => match.path)).toEqual([
      "src/assets/icons/search-1.svg",
      "src/assets/icons/search-2.svg"
    ]);
  });
});

function makeService(matches: SimilarAsset[], threshold: number, maxMatches = 20): AssetManagerService {
  const repository = {} as FileSystemAssetRepository;
  const index = { getAll: () => matches.map((match) => match.asset) } as unknown as AssetIndexService;
  const similarity = {
    findSimilar: async () => matches,
    consumeLastWarning: () => undefined
  } as unknown as AssetSimilarityService;
  const configuration = {} as AssetConfigurationService;

  return new AssetManagerService("/project", repository, index, similarity, configuration, threshold, maxMatches);
}

function makeAsset(relativePath: string): AssetRecord {
  return {
    filename: path.basename(relativePath),
    path: relativePath,
    absolutePath: path.join("/project", relativePath),
    tags: [],
    fileType: "svg",
    kind: "icon",
    updatedAt: new Date(0).toISOString()
  };
}
