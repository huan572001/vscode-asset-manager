import * as vscode from "vscode";

import { AssetConfigurationService } from "./application/AssetConfigurationService.js";
import { AssetIndexService } from "./application/AssetIndexService.js";
import { AssetManagerService } from "./application/AssetManagerService.js";
import { AssetSimilarityService } from "./application/AssetSimilarityService.js";
import { AssetWatcher } from "./infrastructure/AssetWatcher.js";
import { FileSystemAssetFolderDiscovery } from "./infrastructure/FileSystemAssetFolderDiscovery.js";
import { FileSystemAssetRepository } from "./infrastructure/FileSystemAssetRepository.js";
import { JsonAssetConfigStore } from "./infrastructure/JsonAssetConfigStore.js";
import { JsonAssetIndexStore } from "./infrastructure/JsonAssetIndexStore.js";
import { AssetFolderSetupController } from "./presentation/vscode/AssetFolderSetupController.js";
import { AssetTreeProvider } from "./presentation/vscode/AssetTreeView.js";
import { CommandController } from "./presentation/vscode/CommandController.js";
import { VscodeAssetFolderSettings } from "./presentation/vscode/VscodeAssetFolderSettings.js";

let watcher: AssetWatcher | undefined;

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
  if (!workspaceFolder) {
    return;
  }

  const output = vscode.window.createOutputChannel("Asset Manager");
  const projectRoot = workspaceFolder.uri.fsPath;
  const assetManagerConfiguration = vscode.workspace.getConfiguration("assetManager");
  const threshold = assetManagerConfiguration.get<number>("similarityThreshold", 0.9);
  const maxMatches = assetManagerConfiguration.get<number>("maxMatches", 20);
  const configuration = new AssetConfigurationService(
    new JsonAssetConfigStore(projectRoot),
    new VscodeAssetFolderSettings(),
    new FileSystemAssetFolderDiscovery(projectRoot)
  );
  const setupController = new AssetFolderSetupController(configuration);
  await setupController.runFirstSetupIfNeeded();

  const repository = new FileSystemAssetRepository(projectRoot);
  const indexStore = new JsonAssetIndexStore(projectRoot);
  const indexService = new AssetIndexService(repository, indexStore, configuration);
  const similarityService = new AssetSimilarityService(repository, {
    debug: (message) => output.appendLine(message)
  });
  const assetManager = new AssetManagerService(
    projectRoot,
    repository,
    indexService,
    similarityService,
    configuration,
    threshold,
    maxMatches
  );

  await indexService.initialize();

  const treeProvider = new AssetTreeProvider(indexService, assetManager, output);
  const treeView = vscode.window.createTreeView("assetManager.assets", {
    treeDataProvider: treeProvider,
    dragAndDropController: treeProvider
  });
  const commands = new CommandController(
    assetManager,
    indexService,
    setupController,
    () => treeProvider.refresh(),
    async () => watcher?.restart()
  );

  context.subscriptions.push(
    output,
    treeView,
    vscode.commands.registerCommand("assetManager.checkAssetExists", (uri?: vscode.Uri) => commands.checkAssetExists(uri)),
    vscode.commands.registerCommand("assetManager.addAssetToProject", (uri?: vscode.Uri) => commands.addAssetToProject(uri)),
    vscode.commands.registerCommand("assetManager.findSimilarAssets", (uri?: vscode.Uri) => commands.findSimilarAssets(uri)),
    vscode.commands.registerCommand("assetManager.openAssetChat", () => commands.openAssetChat()),
    vscode.commands.registerCommand("assetManager.copyImportPath", (uriOrText?: vscode.Uri | string) => commands.copyImportPath(uriOrText)),
    vscode.commands.registerCommand("assetManager.openAssetLocation", (uri?: vscode.Uri) => commands.openAssetLocation(uri)),
    vscode.commands.registerCommand("assetManager.openAbsolutePath", (absolutePath: string) => commands.openAbsolutePath(absolutePath)),
    vscode.commands.registerCommand("assetManager.revealAbsolutePath", (absolutePath: string) => commands.revealAbsolutePath(absolutePath)),
    vscode.commands.registerCommand("assetManager.rebuildIndex", () => commands.rebuildIndex()),
    vscode.commands.registerCommand("assetManager.configureAssetFolders", () => commands.configureAssetFolders()),
    vscode.workspace.onDidChangeConfiguration(async (event) => {
      if (!event.affectsConfiguration("assetManager.assetFolders")) {
        return;
      }

      await watcher?.restart();
      await commands.rebuildIndex();
    })
  );

  watcher = new AssetWatcher(projectRoot, configuration, async () => {
    await indexService.rebuild();
    treeProvider.refresh();
    output.appendLine("Asset index updated.");
  });
  await watcher.start();
}

export async function deactivate(): Promise<void> {
  await watcher?.dispose();
}
