import * as vscode from "vscode";

import { AssetFolderSettings } from "../../application/AssetConfigurationService.js";

export class VscodeAssetFolderSettings implements AssetFolderSettings {
  getConfiguredFolders(): string[] | undefined {
    const configuration = vscode.workspace.getConfiguration("assetManager");
    const inspected = configuration.inspect<string[]>("assetFolders");
    const value =
      inspected?.workspaceFolderValue ??
      inspected?.workspaceValue ??
      inspected?.globalValue ??
      inspected?.defaultValue;

    return Array.isArray(value) ? value : undefined;
  }
}
