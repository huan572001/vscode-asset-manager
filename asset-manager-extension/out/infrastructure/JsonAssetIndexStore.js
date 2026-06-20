"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.JsonAssetIndexStore = void 0;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
class JsonAssetIndexStore {
    projectRoot;
    indexPath;
    constructor(projectRoot) {
        this.projectRoot = projectRoot;
        this.indexPath = node_path_1.default.join(projectRoot, ".asset-manager", "index.json");
    }
    async read() {
        try {
            const raw = await promises_1.default.readFile(this.indexPath, "utf8");
            return JSON.parse(raw);
        }
        catch {
            return undefined;
        }
    }
    async write(assets) {
        const payload = {
            version: 1,
            generatedAt: new Date().toISOString(),
            assets
        };
        await promises_1.default.mkdir(node_path_1.default.dirname(this.indexPath), { recursive: true });
        await promises_1.default.writeFile(this.indexPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
    }
}
exports.JsonAssetIndexStore = JsonAssetIndexStore;
//# sourceMappingURL=JsonAssetIndexStore.js.map