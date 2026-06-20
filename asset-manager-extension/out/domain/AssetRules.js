"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.rasterExtensions = exports.supportedExtensions = void 0;
exports.getFileType = getFileType;
exports.inferAssetKind = inferAssetKind;
const node_path_1 = __importDefault(require("node:path"));
exports.supportedExtensions = new Set([".svg", ".png", ".jpg", ".jpeg", ".webp"]);
exports.rasterExtensions = new Set([".png", ".jpg", ".jpeg", ".webp"]);
function getFileType(filePath) {
    const extension = node_path_1.default.extname(filePath).slice(1).toLowerCase();
    if (!["svg", "png", "jpg", "jpeg", "webp"].includes(extension)) {
        throw new Error(`Unsupported asset file type: ${extension}`);
    }
    return extension;
}
function inferAssetKind(relativePath) {
    const normalized = relativePath.toLowerCase().replaceAll(node_path_1.default.sep, "/");
    if (normalized.includes("/icons/") || normalized.startsWith("icons/") || normalized.endsWith("/icons")) {
        return "icon";
    }
    if (normalized.startsWith("public/")) {
        return "public";
    }
    if (normalized.includes("/images/") || normalized.startsWith("images/") || normalized.endsWith("/images")) {
        return "image";
    }
    return "image";
}
//# sourceMappingURL=AssetRules.js.map