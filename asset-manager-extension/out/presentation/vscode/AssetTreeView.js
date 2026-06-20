"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AssetTreeProvider = void 0;
const node_path_1 = __importDefault(require("node:path"));
const vscode = __importStar(require("vscode"));
class AssetTreeProvider {
    indexService;
    assetManager;
    output;
    dropMimeTypes = ["text/uri-list"];
    dragMimeTypes = [];
    emitter = new vscode.EventEmitter();
    onDidChangeTreeData = this.emitter.event;
    constructor(indexService, assetManager, output) {
        this.indexService = indexService;
        this.assetManager = assetManager;
        this.output = output;
    }
    refresh() {
        this.emitter.fire(undefined);
    }
    getTreeItem(asset) {
        const item = new vscode.TreeItem(asset.filename, vscode.TreeItemCollapsibleState.None);
        item.description = asset.kind;
        item.tooltip = `${asset.path}\n${asset.tags.join(", ")}`;
        item.resourceUri = vscode.Uri.file(asset.absolutePath);
        item.command = {
            command: "vscode.open",
            title: "Open Asset",
            arguments: [vscode.Uri.file(asset.absolutePath)]
        };
        return item;
    }
    getChildren() {
        return this.indexService.getAll().sort((left, right) => left.path.localeCompare(right.path));
    }
    async handleDrop(_target, dataTransfer) {
        const item = dataTransfer.get("text/uri-list");
        const raw = await item?.asString();
        if (!raw) {
            return;
        }
        const uri = parseFirstUri(raw);
        if (!uri) {
            return;
        }
        const result = await this.assetManager.checkAssetExists(uri.fsPath);
        if (result.exists) {
            const best = result.matches[0];
            this.output.appendLine(`Found existing asset: ${best.path}`);
            await vscode.env.clipboard.writeText(best.suggestedImport);
            vscode.window.showInformationMessage("Best match import copied to clipboard.");
            return;
        }
        const pick = await vscode.window.showQuickPick(["Add To Icons", "Add To Images"], {
            title: `Asset Not Found: ${node_path_1.default.basename(uri.fsPath)}`
        });
        if (!pick) {
            return;
        }
        const added = await this.assetManager.addAsset(uri.fsPath, pick === "Add To Icons" ? "icon" : "image");
        await vscode.env.clipboard.writeText(added.importStatement);
        this.refresh();
        vscode.window.showInformationMessage(`Added ${added.path}. Import copied.`);
    }
}
exports.AssetTreeProvider = AssetTreeProvider;
function parseFirstUri(uriList) {
    const line = uriList
        .split(/\r?\n/)
        .map((value) => value.trim())
        .find((value) => value && !value.startsWith("#"));
    return line ? vscode.Uri.parse(line) : undefined;
}
//# sourceMappingURL=AssetTreeView.js.map