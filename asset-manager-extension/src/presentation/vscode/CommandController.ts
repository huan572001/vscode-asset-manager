import path from "node:path";
import * as vscode from "vscode";

import { AssetManagerService } from "../../application/AssetManagerService.js";
import { AssetIndexService } from "../../application/AssetIndexService.js";
import { AssetFolderSetupController } from "./AssetFolderSetupController.js";
import { AssetChatPanel } from "./AssetChatPanel.js";
import { showCheckResultPanel } from "./PreviewPanel.js";

export class CommandController {
  constructor(
    private readonly assetManager: AssetManagerService,
    private readonly indexService: AssetIndexService,
    private readonly setupController: AssetFolderSetupController,
    private readonly refreshTree: () => void,
    private readonly onConfigurationChanged: () => Promise<void>
  ) {}

  async checkAssetExists(uri?: vscode.Uri): Promise<void> {
    const assetUri = await this.resolveAssetUri(uri);
    if (!assetUri) {
      return;
    }

    const result = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: "Checking asset..." },
      () => this.assetManager.checkAssetExists(assetUri.fsPath)
    );
    const warning = this.assetManager.consumeLastWarning();
    if (warning) {
      vscode.window.showWarningMessage(warning);
    }
    showCheckResultPanel("Asset Manager", result);

    if (result.exists) {
      const best = result.matches[0];
      await vscode.env.clipboard.writeText(best.suggestedImport);
      vscode.window.showInformationMessage("Best match import copied to clipboard.");
    } else {
      const action = await vscode.window.showInformationMessage("Asset Not Found: No similar assets found.", "Add To Icons", "Add To Images");
      if (action === "Add To Icons" || action === "Add To Images") {
        await this.addAssetToProject(assetUri, action === "Add To Icons" ? "icon" : "image");
      }
    }
  }

  openAssetChat(): void {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) {
      vscode.window.showWarningMessage("Open a workspace folder before using Asset Manager Chat.");
      return;
    }

    AssetChatPanel.show(workspaceFolder.uri.fsPath, this.assetManager, this.refreshTree);
  }

  async addAssetToProject(uri?: vscode.Uri, forcedKind?: "icon" | "image"): Promise<void> {
    const assetUri = await this.resolveAssetUri(uri);
    if (!assetUri) {
      return;
    }

    const kind = forcedKind ?? await this.pickKind();
    if (!kind) {
      return;
    }

    const result = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: "Adding asset..." },
      () => this.assetManager.addAsset(assetUri.fsPath, kind)
    );

    await vscode.env.clipboard.writeText(result.importStatement);
    this.refreshTree();
    vscode.window.showInformationMessage(`${result.added ? "Added" : "Reused"} ${result.path}. Import copied.`);
  }

  async findSimilarAssets(uri?: vscode.Uri): Promise<void> {
    const assetUri = await this.resolveAssetUri(uri);
    if (!assetUri) {
      return;
    }

    const matches = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: "Finding similar assets..." },
      () => this.assetManager.findSimilarAssets(assetUri.fsPath)
    );
    const warning = this.assetManager.consumeLastWarning();
    if (warning) {
      vscode.window.showWarningMessage(warning);
    }
    showCheckResultPanel("Find Similar Assets", {
      exists: matches.length > 0,
      matches
    });

    if (matches.length === 0) {
      vscode.window.showInformationMessage("Asset Not Found: No similar assets found.");
      return;
    }

    const picked = await vscode.window.showQuickPick(
      matches.map((match) => ({
        label: `${Math.round(match.similarity * 100)}% ${match.filename}`,
        description: match.path,
        detail: `Match Type: ${match.matchType}. Import: ${match.suggestedImport}`,
        match
      })),
      { title: "Find Similar Assets" }
    );

    if (picked) {
      await vscode.commands.executeCommand("vscode.open", vscode.Uri.file(picked.match.absolutePath));
    }
  }

  async copyImportPath(uriOrText?: vscode.Uri | string): Promise<void> {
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

  async openAssetLocation(uri?: vscode.Uri): Promise<void> {
    const assetUri = await this.resolveAssetUri(uri);
    if (assetUri) {
      await vscode.commands.executeCommand("revealFileInOS", assetUri);
    }
  }

  async openAbsolutePath(absolutePath: string): Promise<void> {
    await vscode.commands.executeCommand("vscode.open", vscode.Uri.file(absolutePath));
  }

  async revealAbsolutePath(absolutePath: string): Promise<void> {
    await vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(absolutePath));
  }

  async rebuildIndex(): Promise<void> {
    await this.setupController.validateMissingFolders();
    const result = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: "Rebuilding asset index..." },
      async (progress) => {
        progress.report({ message: "Scanning configured folders..." });
        return this.indexService.rebuildWithSummary();
      }
    );
    this.refreshTree();
    vscode.window.showInformationMessage(formatScanSummary(result.folders, result.totalAssets));
  }

  async configureAssetFolders(): Promise<void> {
    const changed = await this.setupController.configureAssetFolders();
    if (!changed) {
      return;
    }

    await this.onConfigurationChanged();
    await this.rebuildIndex();
  }

  private async resolveAssetUri(uri?: vscode.Uri): Promise<vscode.Uri | undefined> {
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

  private async pickKind(): Promise<"icon" | "image" | undefined> {
    const picked = await vscode.window.showQuickPick(
      [
        { label: "Add To Icons", assetKind: "icon" as const },
        { label: "Add To Images", assetKind: "image" as const }
      ],
      { title: "Choose asset destination" }
    );

    return picked?.assetKind;
  }
}

function formatScanSummary(folders: { folder: string; fileCount: number; exists: boolean }[], totalAssets: number): string {
  const lines = [
    "Scanning:",
    ...folders.map((folder) => `${folder.exists ? "✓" : "!"} ${folder.folder} (${folder.fileCount} files)`),
    "",
    `Total Assets: ${totalAssets}`
  ];

  return lines.join("\n");
}
