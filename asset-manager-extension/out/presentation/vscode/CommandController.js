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
Object.defineProperty(exports, "__esModule", { value: true });
exports.CommandController = void 0;
const vscode = __importStar(require("vscode"));
const AssetChatPanel_js_1 = require("./AssetChatPanel.js");
const PreviewPanel_js_1 = require("./PreviewPanel.js");
class CommandController {
    assetManager;
    indexService;
    setupController;
    refreshTree;
    onConfigurationChanged;
    constructor(assetManager, indexService, setupController, refreshTree, onConfigurationChanged) {
        this.assetManager = assetManager;
        this.indexService = indexService;
        this.setupController = setupController;
        this.refreshTree = refreshTree;
        this.onConfigurationChanged = onConfigurationChanged;
    }
    async checkAssetExists(uri) {
        const assetUri = await this.resolveAssetUri(uri);
        if (!assetUri) {
            return;
        }
        const result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Checking asset..." }, () => this.assetManager.checkAssetExists(assetUri.fsPath));
        const warning = this.assetManager.consumeLastWarning();
        if (warning) {
            vscode.window.showWarningMessage(warning);
        }
        (0, PreviewPanel_js_1.showCheckResultPanel)("Asset Manager", result);
        if (result.exists) {
            const best = result.matches[0];
            await vscode.env.clipboard.writeText(best.suggestedImport);
            vscode.window.showInformationMessage("Best match import copied to clipboard.");
        }
        else {
            const action = await vscode.window.showInformationMessage("Asset Not Found: No similar assets found.", "Add To Icons", "Add To Images");
            if (action === "Add To Icons" || action === "Add To Images") {
                await this.addAssetToProject(assetUri, action === "Add To Icons" ? "icon" : "image");
            }
        }
    }
    openAssetChat() {
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
        if (!workspaceFolder) {
            vscode.window.showWarningMessage("Open a workspace folder before using Asset Manager Chat.");
            return;
        }
        AssetChatPanel_js_1.AssetChatPanel.show(workspaceFolder.uri.fsPath, this.assetManager, this.refreshTree);
    }
    async addAssetToProject(uri, forcedKind) {
        const assetUri = await this.resolveAssetUri(uri);
        if (!assetUri) {
            return;
        }
        const kind = forcedKind ?? await this.pickKind();
        if (!kind) {
            return;
        }
        const result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Adding asset..." }, () => this.assetManager.addAsset(assetUri.fsPath, kind));
        await vscode.env.clipboard.writeText(result.importStatement);
        this.refreshTree();
        vscode.window.showInformationMessage(`${result.added ? "Added" : "Reused"} ${result.path}. Import copied.`);
    }
    async findSimilarAssets(uri) {
        const assetUri = await this.resolveAssetUri(uri);
        if (!assetUri) {
            return;
        }
        const matches = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Finding similar assets..." }, () => this.assetManager.findSimilarAssets(assetUri.fsPath));
        const warning = this.assetManager.consumeLastWarning();
        if (warning) {
            vscode.window.showWarningMessage(warning);
        }
        (0, PreviewPanel_js_1.showCheckResultPanel)("Find Similar Assets", {
            exists: matches.length > 0,
            matches
        });
        if (matches.length === 0) {
            vscode.window.showInformationMessage("Asset Not Found: No similar assets found.");
            return;
        }
        const picked = await vscode.window.showQuickPick(matches.map((match) => ({
            label: `${Math.round(match.similarity * 100)}% ${match.filename}`,
            description: match.path,
            detail: `Match Type: ${match.matchType}. Import: ${match.suggestedImport}`,
            match
        })), { title: "Find Similar Assets" });
        if (picked) {
            await vscode.commands.executeCommand("vscode.open", vscode.Uri.file(picked.match.absolutePath));
        }
    }
    async copyImportPath(uriOrText) {
        if (typeof uriOrText === "string") {
            await vscode.env.clipboard.writeText(uriOrText);
            vscode.window.showInformationMessage(`Copied: ${uriOrText}`);
            return;
        }
        const assetUri = await this.resolveAssetUri(uriOrText);
        if (!assetUri) {
            return;
        }
        const importInfo = this.assetManager.importForAsset(assetUri.fsPath);
        await vscode.env.clipboard.writeText(importInfo.importStatement);
        vscode.window.showInformationMessage(`Copied: ${importInfo.importStatement}`);
    }
    async openAssetLocation(uri) {
        const assetUri = await this.resolveAssetUri(uri);
        if (assetUri) {
            await vscode.commands.executeCommand("revealFileInOS", assetUri);
        }
    }
    async openAbsolutePath(absolutePath) {
        await vscode.commands.executeCommand("vscode.open", vscode.Uri.file(absolutePath));
    }
    async revealAbsolutePath(absolutePath) {
        await vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(absolutePath));
    }
    async rebuildIndex() {
        await this.setupController.validateMissingFolders();
        const result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Rebuilding asset index..." }, async (progress) => {
            progress.report({ message: "Scanning configured folders..." });
            return this.indexService.rebuildWithSummary();
        });
        this.refreshTree();
        vscode.window.showInformationMessage(formatScanSummary(result.folders, result.totalAssets));
    }
    async configureAssetFolders() {
        const changed = await this.setupController.configureAssetFolders();
        if (!changed) {
            return;
        }
        await this.onConfigurationChanged();
        await this.rebuildIndex();
    }
    async resolveAssetUri(uri) {
        if (uri) {
            return uri;
        }
        const picked = await vscode.window.showOpenDialog({
            canSelectFiles: true,
            canSelectFolders: false,
            canSelectMany: false,
            filters: {
                Assets: ["svg", "png", "jpg", "jpeg", "webp"]
            }
        });
        return picked?.[0];
    }
    async pickKind() {
        const picked = await vscode.window.showQuickPick([
            { label: "Add To Icons", assetKind: "icon" },
            { label: "Add To Images", assetKind: "image" }
        ], { title: "Choose asset destination" });
        return picked?.assetKind;
    }
}
exports.CommandController = CommandController;
function formatScanSummary(folders, totalAssets) {
    const lines = [
        "Scanning:",
        ...folders.map((folder) => `${folder.exists ? "✓" : "!"} ${folder.folder} (${folder.fileCount} files)`),
        "",
        `Total Assets: ${totalAssets}`
    ];
    return lines.join("\n");
}
//# sourceMappingURL=CommandController.js.map