"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.FileSystemAssetFolderDiscovery = void 0;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const AssetRules_js_1 = require("../domain/AssetRules.js");
const preferredCandidates = [
    "src/assets",
    "src/images",
    "src/icons",
    "public/assets",
    "public/images",
    "assets",
    "images",
    "icons"
];
const ignoredDirectories = new Set([
    ".asset-manager",
    ".git",
    ".hg",
    ".svn",
    "node_modules",
    "out",
    "dist",
    "build",
    "coverage"
]);
class FileSystemAssetFolderDiscovery {
    projectRoot;
    constructor(projectRoot) {
        this.projectRoot = projectRoot;
    }
    async discover() {
        const candidates = new Set(preferredCandidates);
        await this.discoverByName(this.projectRoot, candidates, 0);
        const discovered = await Promise.all([...candidates].map(async (folder) => ({
            folder,
            fileCount: await this.countAssets(folder),
            exists: await this.directoryExists(folder)
        })));
        return discovered
            .filter((candidate) => candidate.exists && candidate.fileCount > 0)
            .map(({ folder, fileCount }) => ({ folder, fileCount }))
            .sort((left, right) => right.fileCount - left.fileCount || left.folder.localeCompare(right.folder));
    }
    async directoryExists(folder) {
        try {
            const stat = await promises_1.default.stat(node_path_1.default.join(this.projectRoot, folder));
            return stat.isDirectory();
        }
        catch {
            return false;
        }
    }
    async countAssets(folder) {
        const absoluteFolder = node_path_1.default.join(this.projectRoot, folder);
        if (!(await this.directoryExists(folder))) {
            return 0;
        }
        return this.countAssetsInDirectory(absoluteFolder);
    }
    async discoverByName(directory, candidates, depth) {
        if (depth > 5) {
            return;
        }
        let entries;
        try {
            entries = await promises_1.default.readdir(directory, { withFileTypes: true });
        }
        catch {
            return;
        }
        await Promise.all(entries.map(async (entry) => {
            if (!entry.isDirectory() || ignoredDirectories.has(entry.name)) {
                return;
            }
            const absolutePath = node_path_1.default.join(directory, entry.name);
            const relativePath = node_path_1.default.relative(this.projectRoot, absolutePath).replaceAll(node_path_1.default.sep, "/");
            if (["assets", "images", "icons"].includes(entry.name.toLowerCase())) {
                candidates.add(relativePath);
            }
            await this.discoverByName(absolutePath, candidates, depth + 1);
        }));
    }
    async countAssetsInDirectory(directory) {
        let entries;
        try {
            entries = await promises_1.default.readdir(directory, { withFileTypes: true });
        }
        catch {
            return 0;
        }
        const counts = await Promise.all(entries.map(async (entry) => {
            const absolutePath = node_path_1.default.join(directory, entry.name);
            if (entry.isDirectory()) {
                if (ignoredDirectories.has(entry.name)) {
                    return 0;
                }
                return this.countAssetsInDirectory(absolutePath);
            }
            return entry.isFile() && AssetRules_js_1.supportedExtensions.has(node_path_1.default.extname(entry.name).toLowerCase()) ? 1 : 0;
        }));
        return counts.reduce((total, count) => total + count, 0);
    }
}
exports.FileSystemAssetFolderDiscovery = FileSystemAssetFolderDiscovery;
//# sourceMappingURL=FileSystemAssetFolderDiscovery.js.map