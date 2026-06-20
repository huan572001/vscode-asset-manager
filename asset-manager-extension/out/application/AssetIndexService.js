"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AssetIndexService = void 0;
class AssetIndexService {
    repository;
    store;
    configuration;
    assets = [];
    constructor(repository, store, configuration) {
        this.repository = repository;
        this.store = store;
        this.configuration = configuration;
    }
    async initialize() {
        const existing = await this.store.read();
        if (existing) {
            this.assets = existing.assets;
        }
        await this.rebuild();
    }
    async rebuild() {
        const result = await this.rebuildWithSummary();
        return result.assets;
    }
    async rebuildWithSummary() {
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
    getAll() {
        return this.assets;
    }
}
exports.AssetIndexService = AssetIndexService;
//# sourceMappingURL=AssetIndexService.js.map