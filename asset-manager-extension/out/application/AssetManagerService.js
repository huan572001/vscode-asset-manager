"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AssetManagerService = void 0;
const node_path_1 = __importDefault(require("node:path"));
const AssetRules_js_1 = require("../domain/AssetRules.js");
const ImportPath_js_1 = require("../domain/ImportPath.js");
const KebabCase_js_1 = require("../domain/KebabCase.js");
class AssetManagerService {
    projectRoot;
    repository;
    indexService;
    similarityService;
    configuration;
    similarityThreshold;
    maxMatches;
    constructor(projectRoot, repository, indexService, similarityService, configuration, similarityThreshold, maxMatches = 20) {
        this.projectRoot = projectRoot;
        this.repository = repository;
        this.indexService = indexService;
        this.similarityService = similarityService;
        this.configuration = configuration;
        this.similarityThreshold = similarityThreshold;
        this.maxMatches = maxMatches;
    }
    async checkAssetExists(inputAbsolutePath) {
        this.assertSupported(inputAbsolutePath);
        const matches = await this.findSimilarAssets(inputAbsolutePath);
        return {
            exists: matches.length > 0,
            matches
        };
    }
    async findSimilarAssets(inputAbsolutePath, limit = this.maxMatches) {
        this.assertSupported(inputAbsolutePath);
        const matches = await this.similarityService.findSimilar(inputAbsolutePath, this.indexService.getAll());
        return matches
            .filter((match) => match.similarity >= this.similarityThreshold)
            .sort((left, right) => right.similarity - left.similarity)
            .slice(0, limit)
            .map((match) => this.toAssetMatch(match));
    }
    consumeLastWarning() {
        return this.similarityService.consumeLastWarning();
    }
    async addAsset(inputAbsolutePath, kind, name) {
        const existing = await this.checkAssetExists(inputAbsolutePath);
        if (existing.exists) {
            const best = existing.matches[0];
            if (!best) {
                throw new Error("Asset exists result did not include a match.");
            }
            return {
                added: false,
                path: best.path,
                absolutePath: best.absolutePath,
                importAlias: (0, ImportPath_js_1.importAliasFor)(best.path),
                importStatement: (0, ImportPath_js_1.importStatementFor)(best.path)
            };
        }
        const extension = node_path_1.default.extname(inputAbsolutePath).toLowerCase();
        const rawBaseName = name?.trim() || node_path_1.default.basename(inputAbsolutePath, extension);
        const baseName = (0, KebabCase_js_1.kebabCase)(rawBaseName) || "asset";
        const destinationDirectory = node_path_1.default.join(this.projectRoot, await this.configuration.destinationFolderFor(kind));
        const destinationPath = await this.repository.uniquePath(destinationDirectory, baseName, extension);
        await this.repository.copyAsset(inputAbsolutePath, destinationPath);
        await this.indexService.rebuild();
        const relativePath = (0, ImportPath_js_1.relativeProjectPath)(this.projectRoot, destinationPath);
        return {
            added: true,
            path: relativePath,
            absolutePath: destinationPath,
            importAlias: (0, ImportPath_js_1.importAliasFor)(relativePath),
            importStatement: (0, ImportPath_js_1.importStatementFor)(relativePath)
        };
    }
    importForAsset(absolutePath) {
        const relativePath = (0, ImportPath_js_1.relativeProjectPath)(this.projectRoot, absolutePath);
        return {
            importAlias: (0, ImportPath_js_1.importAliasFor)(relativePath),
            importStatement: (0, ImportPath_js_1.importStatementFor)(relativePath)
        };
    }
    assertSupported(filePath) {
        const extension = node_path_1.default.extname(filePath).toLowerCase();
        if (!AssetRules_js_1.supportedExtensions.has(extension)) {
            throw new Error(`Unsupported asset type: ${extension}`);
        }
    }
    toAssetMatch(match) {
        return {
            path: match.asset.path,
            absolutePath: match.asset.absolutePath,
            filename: match.asset.filename,
            similarity: match.similarity,
            matchType: match.reason,
            suggestedImport: suggestedImportFor(match.asset.path)
        };
    }
}
exports.AssetManagerService = AssetManagerService;
function suggestedImportFor(relativePath) {
    const alias = (0, ImportPath_js_1.importAliasFor)(relativePath);
    return alias.startsWith("/") ? alias : (0, ImportPath_js_1.importStatementFor)(relativePath);
}
//# sourceMappingURL=AssetManagerService.js.map