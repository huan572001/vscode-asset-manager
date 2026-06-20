import * as vscode from "vscode";

import { AssetConfigurationService } from "../../application/AssetConfigurationService.js";
import { AssetFolderCandidate } from "../../domain/AssetConfiguration.js";

type FolderPickItem = vscode.QuickPickItem & {
  folder: string;
  fileCount?: number;
};

export class AssetFolderSetupController {
  constructor(private readonly configuration: AssetConfigurationService) {}

  async runFirstSetupIfNeeded(): Promise<boolean> {
    if (!(await this.configuration.shouldRunSetupWizard())) {
      return true;
    }

    const saved = await this.selectAssetFolders("Asset Manager Setup: Select asset folders to scan");
    if (!saved) {
      vscode.window.showWarningMessage("Asset Manager setup skipped. Run 'Asset Manager: Configure Asset Folders' later.");
    }

    return saved;
  }

  async configureAssetFolders(): Promise<boolean> {
    while (true) {
      const resolution = await this.configuration.resolveAssetFolders();
      const picked = await vscode.window.showQuickPick(
        [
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
        ],
        { title: "Asset Manager: Configure Asset Folders" }
      );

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

  async validateMissingFolders(): Promise<void> {
    const missing = await this.configuration.getMissingFolders();
    for (const folder of missing) {
      const action = await vscode.window.showWarningMessage(`Folder not found: ${folder}`, "Remove", "Ignore");
      if (action === "Remove") {
        await this.removeMissingFolder(folder);
      }
    }
  }

  private async selectAssetFolders(title: string, selectedFolders: readonly string[] = []): Promise<boolean> {
    const [candidates, currentStats] = await Promise.all([
      this.configuration.discoverCandidateFolders(),
      this.configuration.folderStats(selectedFolders)
    ]);
    const byFolder = new Map<string, AssetFolderCandidate>();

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

  private async addFolder(currentFolders: readonly string[]): Promise<boolean> {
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

  private async removeFolders(currentFolders: readonly string[]): Promise<boolean> {
    if (currentFolders.length === 0) {
      vscode.window.showInformationMessage("No asset folders configured.");
      return false;
    }

    const picked = await vscode.window.showQuickPick(
      currentFolders.map((folder) => ({ label: folder, folder })),
      { title: "Remove asset folders", canPickMany: true }
    );
    if (!picked?.length) {
      return false;
    }

    await this.removeConfiguredFolders(picked.map((item) => item.folder));
    vscode.window.showInformationMessage("Asset folder configuration updated.");
    return true;
  }

  private async removeMissingFolder(folder: string): Promise<void> {
    await this.removeConfiguredFolders([folder]);
  }

  private async removeConfiguredFolders(folders: readonly string[]): Promise<void> {
    const resolution = await this.configuration.resolveAssetFolders();
    const remaining = resolution.folders.filter((folder) => !folders.includes(folder));

    if (resolution.source === "settings") {
      await vscode.workspace.getConfiguration("assetManager").update("assetFolders", remaining, vscode.ConfigurationTarget.Workspace);
      return;
    }

    await this.saveConfiguredFolders(remaining);
  }

  private async saveConfiguredFolders(folders: readonly string[]): Promise<void> {
    const resolution = await this.configuration.resolveAssetFolders();
    if (resolution.source === "settings") {
      await vscode.workspace.getConfiguration("assetManager").update("assetFolders", [...folders], vscode.ConfigurationTarget.Workspace);
      return;
    }

    await this.configuration.saveAssetFolders(folders);
  }
}

function toFolderPickItem(candidate: AssetFolderCandidate, picked: boolean): FolderPickItem {
  return {
    label: candidate.folder,
    description: `${candidate.fileCount} files`,
    picked,
    folder: candidate.folder,
    fileCount: candidate.fileCount
  };
}

function currentDescription(folders: readonly string[]): string {
  return folders.length === 0 ? "No folders configured" : `${folders.length} folders configured`;
}
