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
exports.AssetFolderSetupController = void 0;
const vscode = __importStar(require("vscode"));
class AssetFolderSetupController {
    configuration;
    constructor(configuration) {
        this.configuration = configuration;
    }
    async runFirstSetupIfNeeded() {
        if (!(await this.configuration.shouldRunSetupWizard())) {
            return true;
        }
        const saved = await this.selectAssetFolders("Asset Manager Setup: Select asset folders to scan");
        if (!saved) {
            vscode.window.showWarningMessage("Asset Manager setup skipped. Run 'Asset Manager: Configure Asset Folders' later.");
        }
        return saved;
    }
    async configureAssetFolders() {
        while (true) {
            const resolution = await this.configuration.resolveAssetFolders();
            const picked = await vscode.window.showQuickPick([
                {
                    label: "Select asset folders",
                    description: currentDescription(resolution.folders)
                },
                {
                    label: "Add folder"
                },
                {
                    label: "Remove folder",
                    description: resolution.folders.length === 0 ? "No folders configured" : undefined
                }
            ], { title: "Asset Manager: Configure Asset Folders" });
            if (!picked) {
                return false;
            }
            if (picked.label === "Select asset folders") {
                return this.selectAssetFolders("Select asset folders to scan", resolution.folders);
            }
            if (picked.label === "Add folder") {
                return this.addFolder(resolution.folders);
            }
            if (picked.label === "Remove folder") {
                return this.removeFolders(resolution.folders);
            }
        }
    }
    async validateMissingFolders() {
        const missing = await this.configuration.getMissingFolders();
        for (const folder of missing) {
            const action = await vscode.window.showWarningMessage(`Folder not found: ${folder}`, "Remove", "Ignore");
            if (action === "Remove") {
                await this.removeMissingFolder(folder);
            }
        }
    }
    async selectAssetFolders(title, selectedFolders = []) {
        const [candidates, currentStats] = await Promise.all([
            this.configuration.discoverCandidateFolders(),
            this.configuration.folderStats(selectedFolders)
        ]);
        const byFolder = new Map();
        for (const candidate of [...candidates, ...currentStats]) {
            byFolder.set(candidate.folder, candidate);
        }
        const selected = new Set(selectedFolders);
        const items = [...byFolder.values()].map((candidate) => toFolderPickItem(candidate, selected.has(candidate.folder)));
        const picked = await vscode.window.showQuickPick(items, {
            title,
            canPickMany: true,
            matchOnDescription: true,
            placeHolder: "Choose one or more folders that contain svg/png/jpg/jpeg/webp assets"
        });
        if (!picked) {
            return false;
        }
        const folders = picked.map((item) => item.folder);
        if (folders.length === 0) {
            vscode.window.showWarningMessage("Select at least one asset folder.");
            return false;
        }
        await this.saveConfiguredFolders(folders);
        vscode.window.showInformationMessage(`Asset folders saved: ${folders.join(", ")}`);
        return true;
    }
    async addFolder(currentFolders) {
        const picked = await vscode.window.showOpenDialog({
            canSelectFiles: false,
            canSelectFolders: true,
            canSelectMany: true,
            title: "Add Asset Folders"
        });
        if (!picked?.length) {
            return false;
        }
        if (!vscode.workspace.workspaceFolders?.[0]) {
            return false;
        }
        const folders = [
            ...currentFolders,
            ...picked.map((uri) => vscode.workspace.asRelativePath(uri, false).replaceAll("\\", "/"))
        ];
        await this.saveConfiguredFolders(folders);
        vscode.window.showInformationMessage("Asset folder configuration updated.");
        return true;
    }
    async removeFolders(currentFolders) {
        if (currentFolders.length === 0) {
            vscode.window.showInformationMessage("No asset folders configured.");
            return false;
        }
        const picked = await vscode.window.showQuickPick(currentFolders.map((folder) => ({ label: folder, folder })), { title: "Remove asset folders", canPickMany: true });
        if (!picked?.length) {
            return false;
        }
        await this.removeConfiguredFolders(picked.map((item) => item.folder));
        vscode.window.showInformationMessage("Asset folder configuration updated.");
        return true;
    }
    async removeMissingFolder(folder) {
        await this.removeConfiguredFolders([folder]);
    }
    async removeConfiguredFolders(folders) {
        const resolution = await this.configuration.resolveAssetFolders();
        const remaining = resolution.folders.filter((folder) => !folders.includes(folder));
        if (resolution.source === "settings") {
            await vscode.workspace.getConfiguration("assetManager").update("assetFolders", remaining, vscode.ConfigurationTarget.Workspace);
            return;
        }
        await this.saveConfiguredFolders(remaining);
    }
    async saveConfiguredFolders(folders) {
        const resolution = await this.configuration.resolveAssetFolders();
        if (resolution.source === "settings") {
            await vscode.workspace.getConfiguration("assetManager").update("assetFolders", [...folders], vscode.ConfigurationTarget.Workspace);
            return;
        }
        await this.configuration.saveAssetFolders(folders);
    }
}
exports.AssetFolderSetupController = AssetFolderSetupController;
function toFolderPickItem(candidate, picked) {
    return {
        label: candidate.folder,
        description: `${candidate.fileCount} files`,
        picked,
        folder: candidate.folder,
        fileCount: candidate.fileCount
    };
}
function currentDescription(folders) {
    return folders.length === 0 ? "No folders configured" : `${folders.length} folders configured`;
}
//# sourceMappingURL=AssetFolderSetupController.js.map