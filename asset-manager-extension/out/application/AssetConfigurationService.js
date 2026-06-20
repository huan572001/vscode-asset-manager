"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AssetConfigurationService = void 0;
const AssetConfiguration_js_1 = require("../domain/AssetConfiguration.js");
class AssetConfigurationService {
    configStore;
    settings;
    discovery;
    constructor(configStore, settings, discovery) {
        this.configStore = configStore;
        this.settings = settings;
        this.discovery = discovery;
    }
    async resolveAssetFolders() {
        const configuredFolders = (0, AssetConfiguration_js_1.normalizeAssetFolders)(this.settings.getConfiguredFolders() ?? []);
        if (configuredFolders.length > 0) {
            return { source: "settings", folders: configuredFolders };
        }
        const config = await this.configStore.read();
        const configFolders = (0, AssetConfiguration_js_1.normalizeAssetFolders)(config?.assetFolders ?? []);
        if (configFolders.length > 0) {
            return { source: "config", folders: configFolders };
        }
        return { source: "missing", folders: [] };
    }
    async saveAssetFolders(folders) {
        const normalized = (0, AssetConfiguration_js_1.normalizeAssetFolders)(folders);
        await this.configStore.write({ assetFolders: normalized });
        return normalized;
    }
    async shouldRunSetupWizard() {
        const configuredFolders = (0, AssetConfiguration_js_1.normalizeAssetFolders)(this.settings.getConfiguredFolders() ?? []);
        if (configuredFolders.length > 0) {
            return false;
        }
        return !(await this.configStore.exists());
    }
    discoverCandidateFolders() {
        return this.discovery.discover();
    }
    async getMissingFolders(folders) {
        const resolved = folders ? (0, AssetConfiguration_js_1.normalizeAssetFolders)(folders) : (await this.resolveAssetFolders()).folders;
        const checks = await Promise.all(resolved.map(async (folder) => ({
            folder,
            exists: await this.discovery.directoryExists(folder)
        })));
        return checks.filter((check) => !check.exists).map((check) => check.folder);
    }
    async removeFolders(foldersToRemove) {
        const current = await this.resolveAssetFolders();
        const remove = new Set((0, AssetConfiguration_js_1.normalizeAssetFolders)(foldersToRemove));
        return this.saveAssetFolders(current.folders.filter((folder) => !remove.has(folder)));
    }
    async folderStats(folders) {
        const resolved = folders ? (0, AssetConfiguration_js_1.normalizeAssetFolders)(folders) : (await this.resolveAssetFolders()).folders;
        return Promise.all(resolved.map(async (folder) => ({
            folder,
            fileCount: await this.discovery.countAssets(folder)
        })));
    }
    async destinationFolderFor(kind) {
        const folders = (await this.resolveAssetFolders()).folders;
        if (folders.length === 0) {
            throw new Error("No asset folders configured.");
        }
        const preferred = folders.find((folder) => matchesKind(folder, kind));
        return preferred ?? folders[0];
    }
}
exports.AssetConfigurationService = AssetConfigurationService;
function matchesKind(folder, kind) {
    const normalized = folder.toLowerCase();
    if (kind === "icon") {
        return normalized.includes("icon");
    }
    return normalized.includes("image") || normalized.includes("asset");
}
//# sourceMappingURL=AssetConfigurationService.js.map