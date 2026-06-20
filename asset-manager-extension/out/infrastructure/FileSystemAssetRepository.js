"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.FileSystemAssetRepository = void 0;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const sharp_1 = __importDefault(require("sharp"));
const AssetRules_js_1 = require("../domain/AssetRules.js");
const AiTagger_js_1 = require("../domain/AiTagger.js");
const ImportPath_js_1 = require("../domain/ImportPath.js");
const SvgNormalizer_js_1 = require("../domain/SvgNormalizer.js");
class FileSystemAssetRepository {
    projectRoot;
    constructor(projectRoot) {
        this.projectRoot = projectRoot;
    }
    async scan(assetFolders) {
        const result = await this.scanWithSummary(assetFolders);
        return result.assets;
    }
    async scanWithSummary(assetFolders) {
        const scans = await Promise.all(assetFolders.map(async (folder) => {
            const absoluteDirectory = node_path_1.default.join(this.projectRoot, folder);
            if (!(await this.directoryExists(absoluteDirectory))) {
                return {
                    assets: [],
                    summary: { folder, fileCount: 0, exists: false }
                };
            }
            const assets = await this.walk(absoluteDirectory);
            return {
                assets,
                summary: { folder, fileCount: assets.length, exists: true }
            };
        }));
        return {
            assets: scans.flatMap((scan) => scan.assets),
            folders: scans.map((scan) => scan.summary)
        };
    }
    async createRecord(absolutePath) {
        const relativePath = (0, ImportPath_js_1.relativeProjectPath)(this.projectRoot, absolutePath);
        const fileType = (0, AssetRules_js_1.getFileType)(absolutePath);
        const stat = await promises_1.default.stat(absolutePath);
        const base = {
            filename: node_path_1.default.basename(absolutePath),
            path: relativePath,
            absolutePath,
            tags: (0, AiTagger_js_1.inferTags)(absolutePath),
            fileType,
            kind: (0, AssetRules_js_1.inferAssetKind)(relativePath),
            updatedAt: stat.mtime.toISOString()
        };
        if (fileType === "svg") {
            const raw = await promises_1.default.readFile(absolutePath, "utf8");
            const signature = await (0, SvgNormalizer_js_1.normalizeSvg)(raw);
            if (signature.parseError) {
                return {
                    ...base,
                    svgNodeCount: signature.nodeCount,
                    svgPathCount: signature.pathCount,
                    svgParseError: signature.parseError
                };
            }
            return {
                ...base,
                svgSignature: signature.content,
                svgPathSignature: signature.paths,
                svgNodeCount: signature.nodeCount,
                svgPathCount: signature.pathCount
            };
        }
        if (AssetRules_js_1.rasterExtensions.has(`.${fileType}`)) {
            const metadata = await (0, sharp_1.default)(absolutePath).metadata();
            const hash = await this.averageHash(absolutePath);
            return {
                ...base,
                width: metadata.width,
                height: metadata.height,
                hash
            };
        }
        return base;
    }
    async copyAsset(inputAbsolutePath, destinationAbsolutePath) {
        await promises_1.default.mkdir(node_path_1.default.dirname(destinationAbsolutePath), { recursive: true });
        await promises_1.default.copyFile(inputAbsolutePath, destinationAbsolutePath);
    }
    async uniquePath(directory, baseName, extension) {
        let candidate = node_path_1.default.join(directory, `${baseName}${extension}`);
        let suffix = 2;
        while (await this.fileExists(candidate)) {
            candidate = node_path_1.default.join(directory, `${baseName}-${suffix}${extension}`);
            suffix += 1;
        }
        return candidate;
    }
    async walk(directory) {
        const assets = [];
        const stack = [directory];
        while (stack.length > 0) {
            const currentDirectory = stack.pop();
            if (!currentDirectory) {
                continue;
            }
            let entries;
            try {
                entries = await promises_1.default.readdir(currentDirectory, { withFileTypes: true });
            }
            catch {
                continue;
            }
            for (const entry of entries) {
                const absolutePath = node_path_1.default.join(currentDirectory, entry.name);
                if (entry.isDirectory()) {
                    stack.push(absolutePath);
                    continue;
                }
                if (!entry.isFile() || !AssetRules_js_1.supportedExtensions.has(node_path_1.default.extname(entry.name).toLowerCase())) {
                    continue;
                }
                try {
                    assets.push(await this.createRecord(absolutePath));
                }
                catch {
                    continue;
                }
            }
        }
        return assets;
    }
    async averageHash(filePath) {
        const pixels = await (0, sharp_1.default)(filePath)
            .rotate()
            .resize(8, 8, { fit: "fill" })
            .greyscale()
            .raw()
            .toBuffer();
        const average = pixels.reduce((total, value) => total + value, 0) / pixels.length;
        let bits = 0n;
        for (const value of pixels) {
            bits <<= 1n;
            if (value >= average) {
                bits |= 1n;
            }
        }
        return bits.toString(16).padStart(16, "0");
    }
    async directoryExists(directory) {
        try {
            const stat = await promises_1.default.stat(directory);
            return stat.isDirectory();
        }
        catch {
            return false;
        }
    }
    async fileExists(filePath) {
        try {
            await promises_1.default.access(filePath);
            return true;
        }
        catch {
            return false;
        }
    }
}
exports.FileSystemAssetRepository = FileSystemAssetRepository;
//# sourceMappingURL=FileSystemAssetRepository.js.map