import { AssetKind } from "../domain/Asset.js";
import { AssetFolderCandidate, AssetManagerConfig, normalizeAssetFolders } from "../domain/AssetConfiguration.js";

export interface AssetConfigStore {
  read(): Promise<AssetManagerConfig | undefined>;
  write(config: AssetManagerConfig): Promise<void>;
  exists(): Promise<boolean>;
}

export interface AssetFolderSettings {
  getConfiguredFolders(): string[] | undefined;
}

export interface AssetFolderDiscovery {
  discover(): Promise<AssetFolderCandidate[]>;
  directoryExists(folder: string): Promise<boolean>;
  countAssets(folder: string): Promise<number>;
}

export type AssetFolderSource = "settings" | "config" | "missing";

export type AssetFolderResolution = {
  source: AssetFolderSource;
  folders: string[];
};

export class AssetConfigurationService {
  constructor(
    private readonly configStore: AssetConfigStore,
    private readonly settings: AssetFolderSettings,
    private readonly discovery: AssetFolderDiscovery
  ) {}

  async resolveAssetFolders(): Promise<AssetFolderResolution> {
    const configuredFolders = normalizeAssetFolders(this.settings.getConfiguredFolders() ?? []);
    if (configuredFolders.length > 0) {
      return { source: "settings", folders: configuredFolders };
    }

    const config = await this.configStore.read();
    const configFolders = normalizeAssetFolders(config?.assetFolders ?? []);
    if (configFolders.length > 0) {
      return { source: "config", folders: configFolders };
    }

    return { source: "missing", folders: [] };
  }

  async saveAssetFolders(folders: readonly string[]): Promise<string[]> {
    const normalized = normalizeAssetFolders(folders);
    await this.configStore.write({ assetFolders: normalized });
    return normalized;
  }

  async shouldRunSetupWizard(): Promise<boolean> {
    const configuredFolders = normalizeAssetFolders(this.settings.getConfiguredFolders() ?? []);
    if (configuredFolders.length > 0) {
      return false;
    }

    return !(await this.configStore.exists());
  }

  discoverCandidateFolders(): Promise<AssetFolderCandidate[]> {
    return this.discovery.discover();
  }

  async getMissingFolders(folders?: readonly string[]): Promise<string[]> {
    const resolved = folders ? normalizeAssetFolders(folders) : (await this.resolveAssetFolders()).folders;
    const checks = await Promise.all(
      resolved.map(async (folder) => ({
        folder,
        exists: await this.discovery.directoryExists(folder)
      }))
    );

    return checks.filter((check) => !check.exists).map((check) => check.folder);
  }

  async removeFolders(foldersToRemove: readonly string[]): Promise<string[]> {
    const current = await this.resolveAssetFolders();
    const remove = new Set(normalizeAssetFolders(foldersToRemove));
    return this.saveAssetFolders(current.folders.filter((folder) => !remove.has(folder)));
  }

  async folderStats(folders?: readonly string[]): Promise<AssetFolderCandidate[]> {
    const resolved = folders ? normalizeAssetFolders(folders) : (await this.resolveAssetFolders()).folders;
    return Promise.all(
      resolved.map(async (folder) => ({
        folder,
        fileCount: await this.discovery.countAssets(folder)
      }))
    );
  }

  async destinationFolderFor(kind: AssetKind): Promise<string> {
    const folders = (await this.resolveAssetFolders()).folders;
    if (folders.length === 0) {
      throw new Error("No asset folders configured.");
    }

    const preferred = folders.find((folder) => matchesKind(folder, kind));
    return preferred ?? folders[0];
  }
}

function matchesKind(folder: string, kind: AssetKind): boolean {
  const normalized = folder.toLowerCase();
  if (kind === "icon") {
    return normalized.includes("icon");
  }

  return normalized.includes("image") || normalized.includes("asset");
}
