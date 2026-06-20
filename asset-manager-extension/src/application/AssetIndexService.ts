import { AssetRecord } from "../domain/Asset.js";
import { AssetIndexRebuildResult } from "../domain/AssetConfiguration.js";
import { FileSystemAssetRepository } from "../infrastructure/FileSystemAssetRepository.js";
import { JsonAssetIndexStore } from "../infrastructure/JsonAssetIndexStore.js";
import { AssetConfigurationService } from "./AssetConfigurationService.js";

export class AssetIndexService {
  private assets: AssetRecord[] = [];

  constructor(
    private readonly repository: FileSystemAssetRepository,
    private readonly store: JsonAssetIndexStore,
    private readonly configuration: AssetConfigurationService
  ) {}

  async initialize(): Promise<void> {
    const existing = await this.store.read();
    if (existing) {
      this.assets = existing.assets;
    }

    await this.rebuild();
  }

  async rebuild(): Promise<AssetRecord[]> {
    const result = await this.rebuildWithSummary();
    return result.assets;
  }

  async rebuildWithSummary(): Promise<AssetIndexRebuildResult<AssetRecord>> {
    const folders = (await this.configuration.resolveAssetFolders()).folders;
    const result = await this.repository.scanWithSummary(folders);
    this.assets = result.assets;
    await this.store.write(this.assets);
    return {
      assets: this.assets,
      folders: result.folders,
      totalAssets: this.assets.length
    };
  }

  getAll(): AssetRecord[] {
    return this.assets;
  }
}
