import * as vscode from "vscode";
import path from "node:path";

import { AssetMatch, CheckAssetResult } from "../../domain/Asset.js";

export function showCheckResultPanel(title: string, result: CheckAssetResult): void {
  const localResourceRoots = result.matches.map((match) => vscode.Uri.file(path.dirname(match.absolutePath)));
  const panel = vscode.window.createWebviewPanel(
    "assetManagerResult",
    title,
    vscode.ViewColumn.Beside,
    {
      enableScripts: false,
      enableCommandUris: true,
      localResourceRoots
    }
  );

  panel.webview.html = result.exists
    ? renderFound(panel.webview, result)
    : renderMissing();
}

function renderFound(webview: vscode.Webview, result: CheckAssetResult): string {
  return html(`
    <h1>Found ${result.matches.length} Similar Assets</h1>
    <ol class="matches">
      ${result.matches.map((match) => renderMatch(webview, match)).join("")}
    </ol>
  `);
}

function renderMissing(): string {
  return html(`
    <h1>Asset Not Found</h1>
    <p>No similar assets found.</p>
  `);
}

function renderMatch(webview: vscode.Webview, match: AssetMatch): string {
  const imageUri = webview.asWebviewUri(vscode.Uri.file(match.absolutePath));
  const copyUri = commandUri("assetManager.copyImportPath", match.suggestedImport);
  const openUri = commandUri("assetManager.openAbsolutePath", match.absolutePath);
  const revealUri = commandUri("assetManager.revealAbsolutePath", match.absolutePath);

  return `
    <li class="match">
      <img src="${imageUri}" alt="${escapeHtml(match.filename)}" />
      <div class="details">
        <div class="path"><code>${escapeHtml(match.path)}</code></div>
        <dl>
          <dt>Similarity</dt><dd>${Math.round(match.similarity * 100)}%</dd>
          <dt>Match Type</dt><dd>${escapeHtml(match.matchType)}</dd>
          <dt>Import</dt><dd><code>${escapeHtml(match.suggestedImport)}</code></dd>
        </dl>
        <div class="actions">
          <a href="${copyUri}">Copy Import</a>
          <a href="${openUri}">Open File</a>
          <a href="${revealUri}">Reveal in Explorer</a>
        </div>
      </div>
    </li>`;
}

function html(body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    body { font-family: var(--vscode-font-family); padding: 24px; color: var(--vscode-foreground); }
    h1 { font-size: 20px; margin: 0 0 16px; }
    .matches { display: grid; gap: 16px; padding-left: 24px; }
    .match { padding-bottom: 16px; border-bottom: 1px solid var(--vscode-panel-border); }
    .match::marker { font-weight: 700; }
    img { max-width: 160px; max-height: 120px; border: 1px solid var(--vscode-panel-border); background: var(--vscode-editor-background); padding: 12px; margin: 0 0 10px; }
    .path { margin-bottom: 10px; }
    dl { margin: 0; }
    dt { margin-top: 10px; font-weight: 700; }
    dd { margin: 4px 0 0; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    .actions a { color: var(--vscode-button-foreground); background: var(--vscode-button-background); text-decoration: none; padding: 4px 10px; border-radius: 2px; }
    .actions a:hover { background: var(--vscode-button-hoverBackground); }
    code { user-select: all; }
  </style>
</head>
<body>${body}</body>
</html>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function commandUri(command: string, ...args: unknown[]): string {
  return `command:${command}?${encodeURIComponent(JSON.stringify(args))}`;
}
