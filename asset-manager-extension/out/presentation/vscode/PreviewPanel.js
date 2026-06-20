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
exports.showCheckResultPanel = showCheckResultPanel;
const vscode = __importStar(require("vscode"));
const node_path_1 = __importDefault(require("node:path"));
function showCheckResultPanel(title, result) {
    const localResourceRoots = result.matches.map((match) => vscode.Uri.file(node_path_1.default.dirname(match.absolutePath)));
    const panel = vscode.window.createWebviewPanel("assetManagerResult", title, vscode.ViewColumn.Beside, {
        enableScripts: false,
        enableCommandUris: true,
        localResourceRoots
    });
    panel.webview.html = result.exists
        ? renderFound(panel.webview, result)
        : renderMissing();
}
function renderFound(webview, result) {
    return html(`
    <h1>Found ${result.matches.length} Similar Assets</h1>
    <ol class="matches">
      ${result.matches.map((match) => renderMatch(webview, match)).join("")}
    </ol>
  `);
}
function renderMissing() {
    return html(`
    <h1>Asset Not Found</h1>
    <p>No similar assets found.</p>
  `);
}
function renderMatch(webview, match) {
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
function html(body) {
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
function escapeHtml(value) {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}
function commandUri(command, ...args) {
    return `command:${command}?${encodeURIComponent(JSON.stringify(args))}`;
}
//# sourceMappingURL=PreviewPanel.js.map