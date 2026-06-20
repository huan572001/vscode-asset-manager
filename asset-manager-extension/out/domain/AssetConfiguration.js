"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeAssetFolders = normalizeAssetFolders;
function normalizeAssetFolders(folders) {
    const seen = new Set();
    const normalized = [];
    for (const folder of folders) {
        const value = folder.trim().replaceAll("\\", "/").replace(/^\/+/, "").replace(/\/+$/, "");
        if (!value || value.includes("..") || seen.has(value)) {
            continue;
        }
        seen.add(value);
        normalized.push(value);
    }
    return normalized;
}
//# sourceMappingURL=AssetConfiguration.js.map