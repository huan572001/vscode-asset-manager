import { describe, expect, it, vi } from "vitest";

import { AssetConfigurationService, AssetConfigStore, AssetFolderDiscovery } from "./AssetConfigurationService.js";

describe("AssetConfigurationService", () => {
  it("prioritizes non-empty VSCode settings over config file folders", async () => {
    const service = new AssetConfigurationService(
      memoryStore({ assetFolders: ["public/assets"] }),
      { getConfiguredFolders: () => ["src/components/icons"] },
      discovery()
    );

    await expect(service.resolveAssetFolders()).resolves.toEqual({
      source: "settings",
      folders: ["src/components/icons"]
    });
  });

  it("falls back to config when settings are empty", async () => {
    const service = new AssetConfigurationService(
      memoryStore({ assetFolders: ["public/assets"] }),
      { getConfiguredFolders: () => [] },
      discovery()
    );

    await expect(service.resolveAssetFolders()).resolves.toEqual({
      source: "config",
      folders: ["public/assets"]
    });
  });

  it("detects missing folders from the active source", async () => {
    const service = new AssetConfigurationService(
      memoryStore({ assetFolders: ["src/assets", "src/icons-old"] }),
      { getConfiguredFolders: () => undefined },
      discovery(["src/assets"])
    );

    await expect(service.getMissingFolders()).resolves.toEqual(["src/icons-old"]);
  });

  it("saves normalized unique folders", async () => {
    const store = memoryStore();
    const service = new AssetConfigurationService(store, { getConfiguredFolders: () => undefined }, discovery());

    await service.saveAssetFolders(["/public/assets/", "public\\assets", "../outside", "src/assets"]);

    expect(store.write).toHaveBeenCalledWith({
      assetFolders: ["public/assets", "src/assets"]
    });
  });
});

function memoryStore(config?: { assetFolders: string[] }): AssetConfigStore & { write: ReturnType<typeof vi.fn> } {
  let current = config;
  const write = vi.fn(async (next: { assetFolders: string[] }) => {
    current = next;
  });

  return {
    read: async () => current,
    write,
    exists: async () => current !== undefined
  };
}

function discovery(existingFolders: string[] = []): AssetFolderDiscovery {
  const existing = new Set(existingFolders);
  return {
    discover: async () => [],
    directoryExists: async (folder) => existing.has(folder),
    countAssets: async () => 0
  };
}
