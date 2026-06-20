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
exports.AssetChatPanel = void 0;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const vscode = __importStar(require("vscode"));
const supportedExtensions = new Set([".svg", ".png", ".jpg", ".jpeg", ".webp"]);
class AssetChatPanel {
    panel;
    projectRoot;
    assetManager;
    refreshTree;
    static currentPanel;
    constructor(panel, projectRoot, assetManager, refreshTree) {
        this.panel = panel;
        this.projectRoot = projectRoot;
        this.assetManager = assetManager;
        this.refreshTree = refreshTree;
        this.panel.onDidDispose(() => {
            if (AssetChatPanel.currentPanel === this) {
                AssetChatPanel.currentPanel = undefined;
            }
        });
        this.panel.webview.onDidReceiveMessage((message) => {
            void this.handleMessage(message);
        });
    }
    static show(projectRoot, assetManager, refreshTree) {
        if (AssetChatPanel.currentPanel) {
            AssetChatPanel.currentPanel.panel.reveal(vscode.ViewColumn.Beside);
            return;
        }
        const tmpRoot = vscode.Uri.file(node_path_1.default.join(projectRoot, ".asset-manager", "tmp"));
        const panel = vscode.window.createWebviewPanel("assetManagerChat", "Asset Manager Chat", vscode.ViewColumn.Beside, {
            enableScripts: true,
            localResourceRoots: [vscode.Uri.file(projectRoot), tmpRoot]
        });
        const chatPanel = new AssetChatPanel(panel, projectRoot, assetManager, refreshTree);
        AssetChatPanel.currentPanel = chatPanel;
        panel.webview.html = chatPanel.render();
    }
    async handleMessage(message) {
        try {
            switch (message.type) {
                case "OPEN_FILE_PICKER":
                    await this.openFilePicker();
                    return;
                case "CHECK_ASSET":
                    await this.checkAsset(message.filePath);
                    return;
                case "CHECK_DROPPED_ASSET":
                    await this.checkDroppedAsset(message.filename, message.contentBase64);
                    return;
                case "ADD_ASSET":
                    await this.addAsset(message.filePath, message.assetType);
                    return;
                case "COPY_IMPORT":
                    await vscode.env.clipboard.writeText(message.value);
                    this.post({ type: "ACTION_DONE", message: "Import copied." });
                    return;
                case "OPEN_FILE":
                    await vscode.commands.executeCommand("vscode.open", vscode.Uri.file(message.filePath));
                    return;
                case "REVEAL_FILE":
                    await vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(message.filePath));
                    return;
            }
        }
        catch (error) {
            this.post({
                type: "ERROR",
                message: error instanceof Error ? error.message : String(error)
            });
        }
    }
    async openFilePicker() {
        const picked = await vscode.window.showOpenDialog({
            canSelectFiles: true,
            canSelectFolders: false,
            canSelectMany: false,
            filters: {
                Images: ["svg", "png", "jpg", "jpeg", "webp"]
            }
        });
        const uri = picked?.[0];
        if (!uri) {
            return;
        }
        if (!isSupported(uri.fsPath)) {
            this.postUnsupportedFileType();
            return;
        }
        await this.checkAsset(uri.fsPath);
    }
    async checkDroppedAsset(filename, contentBase64) {
        if (!isSupported(filename)) {
            this.postUnsupportedFileType();
            return;
        }
        const tmpDirectory = node_path_1.default.join(this.projectRoot, ".asset-manager", "tmp");
        await promises_1.default.mkdir(tmpDirectory, { recursive: true });
        const tmpPath = node_path_1.default.join(tmpDirectory, `${Date.now()}-${safeFilename(filename)}`);
        await promises_1.default.writeFile(tmpPath, Buffer.from(contentBase64, "base64"));
        await this.checkAsset(tmpPath, filename);
    }
    async checkAsset(filePath, displayName) {
        if (!isSupported(filePath)) {
            this.postUnsupportedFileType();
            return;
        }
        const stat = await promises_1.default.stat(filePath);
        this.post({
            type: "CHECK_STARTED",
            payload: {
                filePath,
                filename: displayName ?? node_path_1.default.basename(filePath),
                filesize: stat.size,
                previewUri: this.panel.webview.asWebviewUri(vscode.Uri.file(filePath)).toString()
            }
        });
        const result = await this.assetManager.checkAssetExists(filePath);
        const warning = this.assetManager.consumeLastWarning();
        if (warning) {
            this.post({ type: "WARNING", message: warning });
        }
        this.post({
            type: "CHECK_RESULT",
            filePath,
            payload: result
        });
    }
    async addAsset(filePath, assetType) {
        const result = await this.assetManager.addAsset(filePath, assetType);
        await vscode.env.clipboard.writeText(result.importStatement);
        this.refreshTree();
        this.post({
            type: "ADD_RESULT",
            payload: result
        });
    }
    postUnsupportedFileType() {
        this.post({
            type: "ERROR",
            message: "Unsupported file type.\nOnly svg, png, jpg, jpeg, webp are supported."
        });
    }
    post(message) {
        void this.panel.webview.postMessage(message);
    }
    render() {
        const nonce = createNonce();
        return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    :root {
      color-scheme: light dark;
    }
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      height: 100vh;
      overflow: hidden;
      color: var(--vscode-foreground);
      background: var(--vscode-editor-background);
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size);
    }
    .chat {
      display: grid;
      grid-template-rows: auto 1fr auto;
      height: 100vh;
      min-width: 0;
    }
    header {
      padding: 18px 20px 14px;
      border-bottom: 1px solid var(--vscode-panel-border);
      background: var(--vscode-sideBar-background);
    }
    h1 {
      margin: 0;
      font-size: 18px;
      line-height: 1.3;
      font-weight: 700;
    }
    .subtitle {
      margin-top: 4px;
      color: var(--vscode-descriptionForeground);
      font-size: 12px;
    }
    .messages {
      overflow: auto;
      padding: 18px 20px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .row {
      display: flex;
      width: 100%;
    }
    .row.user {
      justify-content: flex-end;
    }
    .row.assistant {
      justify-content: flex-start;
    }
    .bubble {
      max-width: min(760px, 92%);
      border: 1px solid var(--vscode-panel-border);
      background: var(--vscode-editorWidget-background);
      padding: 12px;
      border-radius: 8px;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
    }
    .user .bubble {
      background: var(--vscode-inputOption-activeBackground);
      border-color: var(--vscode-focusBorder);
    }
    .bubble-title {
      font-weight: 700;
      margin-bottom: 8px;
    }
    .asset-preview {
      display: block;
      max-width: 260px;
      max-height: 190px;
      object-fit: contain;
      margin-bottom: 10px;
      padding: 10px;
      border: 1px solid var(--vscode-panel-border);
      background: var(--vscode-editor-background);
    }
    .meta {
      color: var(--vscode-descriptionForeground);
      font-size: 12px;
      line-height: 1.5;
      overflow-wrap: anywhere;
    }
    .matches {
      display: grid;
      gap: 12px;
      margin: 10px 0 0;
      padding: 0;
      list-style: none;
    }
    .match {
      border-top: 1px solid var(--vscode-panel-border);
      padding-top: 12px;
    }
    .match-path,
    code {
      user-select: all;
      overflow-wrap: anywhere;
      font-family: var(--vscode-editor-font-family);
      font-size: 12px;
    }
    pre {
      margin: 8px 0 0;
      padding: 8px;
      overflow: auto;
      background: var(--vscode-textCodeBlock-background);
      border-radius: 4px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 10px;
    }
    button {
      appearance: none;
      border: 0;
      color: var(--vscode-button-foreground);
      background: var(--vscode-button-background);
      padding: 6px 10px;
      border-radius: 4px;
      cursor: pointer;
      font: inherit;
      font-size: 12px;
    }
    button:hover {
      background: var(--vscode-button-hoverBackground);
    }
    .secondary {
      color: var(--vscode-button-secondaryForeground);
      background: var(--vscode-button-secondaryBackground);
    }
    .secondary:hover {
      background: var(--vscode-button-secondaryHoverBackground);
    }
    .composer {
      border-top: 1px solid var(--vscode-panel-border);
      padding: 12px 16px 16px;
      background: var(--vscode-sideBar-background);
    }
    .drop-zone {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 10px;
      align-items: center;
      min-height: 54px;
      border: 1px dashed var(--vscode-panel-border);
      border-radius: 8px;
      padding: 10px;
      background: var(--vscode-editor-background);
    }
    .drop-zone.dragging {
      border-color: var(--vscode-focusBorder);
      background: var(--vscode-list-hoverBackground);
    }
    .readonly-input {
      min-width: 0;
      color: var(--vscode-descriptionForeground);
      user-select: none;
    }
    .warning {
      color: var(--vscode-inputValidation-warningForeground);
    }
  </style>
</head>
<body>
  <main class="chat">
    <header>
      <h1>Asset Manager</h1>
      <div class="subtitle">Drop image/icon to check existing assets</div>
    </header>
    <section id="messages" class="messages" aria-live="polite"></section>
    <footer class="composer">
      <div id="dropZone" class="drop-zone">
        <div id="readonlyInput" class="readonly-input" tabindex="0" role="textbox" aria-readonly="true">Drop Image Here</div>
        <button id="uploadButton" type="button">Upload Image</button>
      </div>
    </footer>
  </main>
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    const supportedExtensions = new Set(["svg", "png", "jpg", "jpeg", "webp"]);
    const messages = document.getElementById("messages");
    const dropZone = document.getElementById("dropZone");
    const readonlyInput = document.getElementById("readonlyInput");
    const uploadButton = document.getElementById("uploadButton");
    let currentFilePath = "";
    let loadingBubble = null;

    uploadButton.addEventListener("click", () => {
      vscode.postMessage({ type: "OPEN_FILE_PICKER" });
    });

    for (const eventName of ["keydown", "beforeinput", "paste"]) {
      readonlyInput.addEventListener(eventName, (event) => {
        event.preventDefault();
        showAssistantText("This chat only supports image/icon upload.\\nPlease drop or upload an asset file.", "warning");
      });
    }

    dropZone.addEventListener("dragover", (event) => {
      event.preventDefault();
      dropZone.classList.add("dragging");
    });

    dropZone.addEventListener("dragleave", () => {
      dropZone.classList.remove("dragging");
    });

    dropZone.addEventListener("drop", async (event) => {
      event.preventDefault();
      dropZone.classList.remove("dragging");
      const file = event.dataTransfer?.files?.[0];
      if (!file) {
        return;
      }

      if (!isSupported(file.name)) {
        showUnsupported();
        return;
      }

      const dataUrl = await readDataUrl(file);
      addUserBubble({
        filename: file.name,
        filesize: file.size,
        previewUri: dataUrl
      });
      loadingBubble = addAssistantLoading();
      vscode.postMessage({
        type: "CHECK_DROPPED_ASSET",
        filename: file.name,
        contentBase64: dataUrl.split(",")[1] ?? ""
      });
    });

    window.addEventListener("message", (event) => {
      const message = event.data;
      switch (message.type) {
        case "CHECK_STARTED":
          currentFilePath = message.payload.filePath;
          if (!loadingBubble) {
            addUserBubble(message.payload);
            loadingBubble = addAssistantLoading();
          }
          return;
        case "CHECK_RESULT":
          currentFilePath = message.filePath;
          replaceLoading(renderCheckResult(message.payload, message.filePath));
          return;
        case "ADD_RESULT":
          addAssistantNode(renderAddResult(message.payload));
          return;
        case "ACTION_DONE":
          showAssistantText(message.message);
          return;
        case "WARNING":
          showAssistantText(message.message, "warning");
          return;
        case "ERROR":
          replaceLoading(textNode(message.message, "warning"));
          return;
      }
    });

    function isSupported(filename) {
      const extension = filename.split(".").pop()?.toLowerCase();
      return extension ? supportedExtensions.has(extension) : false;
    }

    function showUnsupported() {
      showAssistantText("Unsupported file type.\\nOnly svg, png, jpg, jpeg, webp are supported.", "warning");
    }

    function readDataUrl(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
    }

    function addUserBubble(asset) {
      const row = document.createElement("div");
      row.className = "row user";
      const bubble = document.createElement("div");
      bubble.className = "bubble";
      const image = document.createElement("img");
      image.className = "asset-preview";
      image.src = asset.previewUri;
      image.alt = asset.filename;
      bubble.append(image);
      const meta = document.createElement("div");
      meta.className = "meta";
      meta.textContent = asset.filename + " · " + formatBytes(asset.filesize);
      bubble.append(meta);
      row.append(bubble);
      messages.append(row);
      scrollToBottom();
    }

    function addAssistantLoading() {
      return addAssistantNode(textNode("Checking asset in project..."));
    }

    function showAssistantText(value, className = "") {
      addAssistantNode(textNode(value, className));
    }

    function textNode(value, className = "") {
      const wrapper = document.createElement("div");
      for (const [index, line] of value.split("\\n").entries()) {
        if (index > 0) {
          wrapper.append(document.createElement("br"));
        }
        const span = document.createElement("span");
        if (className) {
          span.className = className;
        }
        span.textContent = line;
        wrapper.append(span);
      }
      return wrapper;
    }

    function addAssistantNode(node) {
      const row = document.createElement("div");
      row.className = "row assistant";
      const bubble = document.createElement("div");
      bubble.className = "bubble";
      bubble.append(node);
      row.append(bubble);
      messages.append(row);
      scrollToBottom();
      return row;
    }

    function replaceLoading(node) {
      if (!loadingBubble) {
        addAssistantNode(node);
        return;
      }
      const bubble = loadingBubble.querySelector(".bubble");
      bubble.replaceChildren(node);
      loadingBubble = null;
      scrollToBottom();
    }

    function renderCheckResult(result, filePath) {
      const wrapper = document.createElement("div");
      if (!result.exists) {
        const title = document.createElement("div");
        title.className = "bubble-title";
        title.textContent = "Asset Not Found";
        wrapper.append(title, textNode("No similar assets found."));
        const actions = document.createElement("div");
        actions.className = "actions";
        actions.append(
          actionButton("Add To Icons", () => vscode.postMessage({ type: "ADD_ASSET", filePath, assetType: "icon" })),
          actionButton("Add To Images", () => vscode.postMessage({ type: "ADD_ASSET", filePath, assetType: "image" }))
        );
        wrapper.append(actions);
        return wrapper;
      }

      const title = document.createElement("div");
      title.className = "bubble-title";
      title.textContent = "Found " + result.matches.length + " similar assets";
      wrapper.append(title);
      const list = document.createElement("ol");
      list.className = "matches";
      result.matches.forEach((match, index) => {
        const item = document.createElement("li");
        item.className = "match";
        const pathLine = document.createElement("div");
        pathLine.className = "match-path";
        pathLine.textContent = (index + 1) + ". " + match.path;
        const similarity = document.createElement("div");
        similarity.className = "meta";
        similarity.textContent = "Similarity: " + Math.round(match.similarity * 100) + "%";
        const importLabel = document.createElement("div");
        importLabel.className = "meta";
        importLabel.textContent = "Import:";
        const pre = document.createElement("pre");
        const code = document.createElement("code");
        code.textContent = match.suggestedImport;
        pre.append(code);
        const actions = document.createElement("div");
        actions.className = "actions";
        actions.append(
          actionButton("Copy Import", () => vscode.postMessage({ type: "COPY_IMPORT", value: match.suggestedImport })),
          actionButton("Open File", () => vscode.postMessage({ type: "OPEN_FILE", filePath: match.absolutePath }), true),
          actionButton("Reveal in Explorer", () => vscode.postMessage({ type: "REVEAL_FILE", filePath: match.absolutePath }), true)
        );
        item.append(pathLine, similarity, importLabel, pre, actions);
        list.append(item);
      });
      wrapper.append(list);
      return wrapper;
    }

    function renderAddResult(result) {
      const wrapper = document.createElement("div");
      const title = document.createElement("div");
      title.className = "bubble-title";
      title.textContent = "Asset added successfully";
      const pathLabel = document.createElement("div");
      pathLabel.className = "meta";
      pathLabel.textContent = "Path:";
      const assetPath = document.createElement("code");
      assetPath.textContent = result.path;
      const importLabel = document.createElement("div");
      importLabel.className = "meta";
      importLabel.textContent = "Import:";
      const pre = document.createElement("pre");
      const code = document.createElement("code");
      code.textContent = result.importStatement;
      pre.append(code);
      wrapper.append(title, pathLabel, assetPath, importLabel, pre);
      return wrapper;
    }

    function actionButton(label, onClick, secondary = false) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      if (secondary) {
        button.className = "secondary";
      }
      button.addEventListener("click", onClick);
      return button;
    }

    function formatBytes(bytes) {
      if (bytes < 1024) {
        return bytes + " B";
      }
      if (bytes < 1024 * 1024) {
        return (bytes / 1024).toFixed(1) + " KB";
      }
      return (bytes / 1024 / 1024).toFixed(1) + " MB";
    }

    function scrollToBottom() {
      messages.scrollTop = messages.scrollHeight;
    }
  </script>
</body>
</html>`;
    }
}
exports.AssetChatPanel = AssetChatPanel;
function isSupported(filePath) {
    return supportedExtensions.has(node_path_1.default.extname(filePath).toLowerCase());
}
function safeFilename(filename) {
    const extension = node_path_1.default.extname(filename).toLowerCase();
    const base = node_path_1.default.basename(filename, extension).replace(/[^a-z0-9._-]+/gi, "-") || "asset";
    return `${base}${extension}`;
}
function createNonce() {
    const possible = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    let text = "";
    for (let i = 0; i < 32; i += 1) {
        text += possible.charAt(Math.floor(Math.random() * possible.length));
    }
    return text;
}
//# sourceMappingURL=AssetChatPanel.js.map