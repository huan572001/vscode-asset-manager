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
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const AssetConfigurationService_js_1 = require("./application/AssetConfigurationService.js");
const AssetIndexService_js_1 = require("./application/AssetIndexService.js");
const AssetManagerService_js_1 = require("./application/AssetManagerService.js");
const AssetSimilarityService_js_1 = require("./application/AssetSimilarityService.js");
const AssetWatcher_js_1 = require("./infrastructure/AssetWatcher.js");
const FileSystemAssetFolderDiscovery_js_1 = require("./infrastructure/FileSystemAssetFolderDiscovery.js");
const FileSystemAssetRepository_js_1 = require("./infrastructure/FileSystemAssetRepository.js");
const JsonAssetConfigStore_js_1 = require("./infrastructure/JsonAssetConfigStore.js");
const JsonAssetIndexStore_js_1 = require("./infrastructure/JsonAssetIndexStore.js");
const AssetFolderSetupController_js_1 = require("./presentation/vscode/AssetFolderSetupController.js");
const AssetTreeView_js_1 = require("./presentation/vscode/AssetTreeView.js");
const CommandController_js_1 = require("./presentation/vscode/CommandController.js");
const VscodeAssetFolderSettings_js_1 = require("./presentation/vscode/VscodeAssetFolderSettings.js");
let watcher;
async function activate(context) {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) {
        return;
    }
    const output = vscode.window.createOutputChannel("Asset Manager");
    const projectRoot = workspaceFolder.uri.fsPath;
    const assetManagerConfiguration = vscode.workspace.getConfiguration("assetManager");
    const threshold = assetManagerConfiguration.get("similarityThreshold", 0.9);
    const maxMatches = assetManagerConfiguration.get("maxMatches", 20);
    const configuration = new AssetConfigurationService_js_1.AssetConfigurationService(new JsonAssetConfigStore_js_1.JsonAssetConfigStore(projectRoot), new VscodeAssetFolderSettings_js_1.VscodeAssetFolderSettings(), new FileSystemAssetFolderDiscovery_js_1.FileSystemAssetFolderDiscovery(projectRoot));
    const setupController = new AssetFolderSetupController_js_1.AssetFolderSetupController(configuration);
    await setupController.runFirstSetupIfNeeded();
    const repository = new FileSystemAssetRepository_js_1.FileSystemAssetRepository(projectRoot);
    const indexStore = new JsonAssetIndexStore_js_1.JsonAssetIndexStore(projectRoot);
    const indexService = new AssetIndexService_js_1.AssetIndexService(repository, indexStore, configuration);
    const similarityService = new AssetSimilarityService_js_1.AssetSimilarityService(repository, {
        debug: (message) => output.appendLine(message)
    });
    const assetManager = new AssetManagerService_js_1.AssetManagerService(projectRoot, repository, indexService, similarityService, configuration, threshold, maxMatches);
    await indexService.initialize();
    const treeProvider = new AssetTreeView_js_1.AssetTreeProvider(indexService, assetManager, output);
    const treeView = vscode.window.createTreeView("assetManager.assets", {
        treeDataProvider: treeProvider,
        dragAndDropController: treeProvider
    });
    const commands = new CommandController_js_1.CommandController(assetManager, indexService, setupController, () => treeProvider.refresh(), async () => watcher?.restart());
    context.subscriptions.push(output, treeView, vscode.commands.registerCommand("assetManager.checkAssetExists", (uri) => commands.checkAssetExists(uri)), vscode.commands.registerCommand("assetManager.addAssetToProject", (uri) => commands.addAssetToProject(uri)), vscode.commands.registerCommand("assetManager.findSimilarAssets", (uri) => commands.findSimilarAssets(uri)), vscode.commands.registerCommand("assetManager.openAssetChat", () => commands.openAssetChat()), vscode.commands.registerCommand("assetManager.copyImportPath", (uriOrText) => commands.copyImportPath(uriOrText)), vscode.commands.registerCommand("assetManager.openAssetLocation", (uri) => commands.openAssetLocation(uri)), vscode.commands.registerCommand("assetManager.openAbsolutePath", (absolutePath) => commands.openAbsolutePath(absolutePath)), vscode.commands.registerCommand("assetManager.revealAbsolutePath", (absolutePath) => commands.revealAbsolutePath(absolutePath)), vscode.commands.registerCommand("assetManager.rebuildIndex", () => commands.rebuildIndex()), vscode.commands.registerCommand("assetManager.configureAssetFolders", () => commands.configureAssetFolders()), vscode.workspace.onDidChangeConfiguration(async (event) => {
        if (!event.affectsConfiguration("assetManager.assetFolders")) {
            return;
        }
        await watcher?.restart();
        await commands.rebuildIndex();
    }));
    watcher = new AssetWatcher_js_1.AssetWatcher(projectRoot, configuration, async () => {
        await indexService.rebuild();
        treeProvider.refresh();
        output.appendLine("Asset index updated.");
    });
    await watcher.start();
}
async function deactivate() {
    await watcher?.dispose();
}
//# sourceMappingURL=extension.js.map