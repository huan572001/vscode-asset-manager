import path from "node:path";
import * as vscode from "vscode";

import { AssetRecord } from "../../domain/Asset.js";
import { AssetIndexService } from "../../application/AssetIndexService.js";
import { AssetManagerService } from "../../application/AssetManagerService.js";

export class AssetTreeProvider implements vscode.TreeDataProvider<AssetRecord>, vscode.TreeDragAndDropController<AssetRecord> {
  readonly dropMimeTypes = ["text/uri-list"];
  readonly dragMimeTypes: string[] = [];
  private readonly emitter = new vscode.EventEmitter<AssetRecord | undefined>();
  readonly onDidChangeTreeData = this.emitter.event;

  constructor(
    private readonly indexService: AssetIndexService,
    private readonly assetManager: AssetManagerService,
    private readonly output: vscode.OutputChannel
  ) {}

  refresh(): void {
    this.emitter.fire(undefined);
  }

  getTreeItem(asset: AssetRecord): vscode.TreeItem {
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

  getChildren(): AssetRecord[] {
    return this.indexService.getAll().sort((left, right) => left.path.localeCompare(right.path));
  }

  async handleDrop(_target: AssetRecord | undefined, dataTransfer: vscode.DataTransfer): Promise<void> {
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
      title: `Asset Not Found: ${path.basename(uri.fsPath)}`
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

function parseFirstUri(uriList: string): vscode.Uri | undefined {
  const line = uriList
    .split(/\r?\n/)
    .map((value) => value.trim())
    .find((value) => value && !value.startsWith("#"));

  return line ? vscode.Uri.parse(line) : undefined;
}
