"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.JsonAssetConfigStore = void 0;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const AssetConfiguration_js_1 = require("../domain/AssetConfiguration.js");
const configFileName = node_path_1.default.join(".asset-manager", "config.json");
class JsonAssetConfigStore {
    projectRoot;
    configPath;
    constructor(projectRoot) {
        this.projectRoot = projectRoot;
        this.configPath = node_path_1.default.join(projectRoot, configFileName);
    }
    async read() {
        try {
            const raw = await promises_1.default.readFile(this.configPath, "utf8");
            const parsed = JSON.parse(raw);
            return {
                assetFolders: (0, AssetConfiguration_js_1.normalizeAssetFolders)(Array.isArray(parsed.assetFolders) ? parsed.assetFolders : [])
            };
        }
        catch (error) {
            if (isMissingFile(error)) {
                return undefined;
            }
            throw error;
        }
    }
    async write(config) {
        await promises_1.default.mkdir(node_path_1.default.dirname(this.configPath), { recursive: true });
        const payload = {
            assetFolders: (0, AssetConfiguration_js_1.normalizeAssetFolders)(config.assetFolders)
        };
        await promises_1.default.writeFile(this.configPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
    }
    async exists() {
        try {
            await promises_1.default.access(this.configPath);
            return true;
        }
        catch (error) {
            if (isMissingFile(error)) {
                return false;
            }
            throw error;
        }
    }
}
exports.JsonAssetConfigStore = JsonAssetConfigStore;
function isMissingFile(error) {
    return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}
//# sourceMappingURL=JsonAssetConfigStore.js.map