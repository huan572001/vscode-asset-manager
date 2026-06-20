"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AssetSimilarityService = void 0;
const fuse_js_1 = __importDefault(require("fuse.js"));
const node_path_1 = __importDefault(require("node:path"));
const AssetRules_js_1 = require("../domain/AssetRules.js");
const AiTagger_js_1 = require("../domain/AiTagger.js");
const ImageHash_js_1 = require("../domain/ImageHash.js");
const SvgNormalizer_js_1 = require("../domain/SvgNormalizer.js");
class AssetSimilarityService {
    repository;
    logger;
    lastWarning;
    constructor(repository, logger) {
        this.repository = repository;
        this.logger = logger;
    }
    consumeLastWarning() {
        const warning = this.lastWarning;
        this.lastWarning = undefined;
        return warning;
    }
    async findSimilar(inputAbsolutePath, assets, limit = Number.POSITIVE_INFINITY) {
        const extension = node_path_1.default.extname(inputAbsolutePath).toLowerCase();
        const directMatches = extension === ".svg"
            ? await this.findSimilarSvg(inputAbsolutePath, assets)
            : AssetRules_js_1.rasterExtensions.has(extension)
                ? await this.findSimilarRaster(inputAbsolutePath, assets)
                : [];
        const fuzzyMatches = this.findSimilarByText(inputAbsolutePath, assets);
        const byPath = new Map();
        for (const match of [...directMatches, ...fuzzyMatches]) {
            const existing = byPath.get(match.asset.path);
            if (!existing || compareMatches(match, existing, inputAbsolutePath) < 0) {
                byPath.set(match.asset.path, match);
            }
        }
        return [...byPath.values()]
            .map((match) => prioritizeExactInputMatch(match, inputAbsolutePath))
            .sort((left, right) => compareMatches(left, right, inputAbsolutePath))
            .slice(0, limit);
    }
    async findSimilarSvg(inputAbsolutePath, assets) {
        const inputRecord = await this.repository.createRecord(inputAbsolutePath);
        this.logger?.debug(`Checking SVG:\n${node_path_1.default.basename(inputAbsolutePath)}`);
        if (inputRecord.svgParseError) {
            this.lastWarning = "Unable to parse SVG. Fallback to filename matching.";
            this.logger?.debug(`SVG parse failed:\n${inputRecord.svgParseError}`);
            return [];
        }
        const inputSignature = {
            content: inputRecord.svgSignature ?? "",
            paths: inputRecord.svgPathSignature ?? "",
            nodeCount: inputRecord.svgNodeCount ?? 0,
            pathCount: inputRecord.svgPathCount ?? 0
        };
        const matches = assets
            .filter((asset) => asset.fileType === "svg")
            .map((asset) => ({
            asset,
            similarity: (0, SvgNormalizer_js_1.svgSimilarity)(inputSignature, {
                content: asset.svgSignature ?? "",
                paths: asset.svgPathSignature ?? "",
                nodeCount: asset.svgNodeCount ?? 0,
                pathCount: asset.svgPathCount ?? 0,
                parseError: asset.svgParseError
            }),
            reason: "svg"
        }));
        const best = matches.reduce((current, match) => (!current || match.similarity > current.similarity ? match : current), undefined);
        this.logger?.debug([
            `Nodes:\n${inputSignature.nodeCount}`,
            `Paths:\n${inputSignature.pathCount}`,
            `Similarity:\n${best ? best.similarity.toFixed(2) : "0.00"}`
        ].join("\n\n"));
        return matches;
    }
    async findSimilarRaster(inputAbsolutePath, assets) {
        const inputRecord = await this.repository.createRecord(inputAbsolutePath);
        if (!inputRecord.hash) {
            return [];
        }
        return assets
            .filter((asset) => asset.hash)
            .map((asset) => ({
            asset,
            similarity: (0, ImageHash_js_1.hashSimilarity)(inputRecord.hash, asset.hash),
            reason: "hash"
        }));
    }
    findSimilarByText(inputAbsolutePath, assets) {
        const tags = (0, AiTagger_js_1.inferTags)(inputAbsolutePath);
        const query = [node_path_1.default.basename(inputAbsolutePath, node_path_1.default.extname(inputAbsolutePath)), ...tags].join(" ");
        const fuse = new fuse_js_1.default(assets, {
            includeScore: true,
            threshold: 0.45,
            keys: ["filename", "path", "tags"]
        });
        const fuseMatches = fuse.search(query).map((result) => ({
            asset: result.item,
            similarity: 1 - (result.score ?? 1),
            reason: result.item.tags.some((tag) => tags.includes(tag)) ? "tag" : "filename"
        }));
        if (fuseMatches.length > 0) {
            return fuseMatches;
        }
        const queryTokens = tokenizeText(query);
        return assets
            .map((asset) => {
            const assetTokens = new Set(tokenizeText([asset.filename, asset.path, ...asset.tags].join(" ")));
            const overlap = queryTokens.filter((token) => assetTokens.has(token)).length;
            const reason = asset.tags.some((tag) => tags.includes(tag)) ? "tag" : "filename";
            return {
                asset,
                similarity: queryTokens.length === 0 ? 0 : overlap / queryTokens.length,
                reason
            };
        })
            .filter((match) => match.similarity > 0);
    }
}
exports.AssetSimilarityService = AssetSimilarityService;
function tokenizeText(value) {
    return value
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(Boolean);
}
function prioritizeExactInputMatch(match, inputAbsolutePath) {
    if (!samePath(match.asset.absolutePath, inputAbsolutePath)) {
        return match;
    }
    if (match.similarity >= 1) {
        return match;
    }
    return {
        ...match,
        similarity: 1
    };
}
function compareMatches(left, right, inputAbsolutePath) {
    const leftExactPath = samePath(left.asset.absolutePath, inputAbsolutePath) ? 1 : 0;
    const rightExactPath = samePath(right.asset.absolutePath, inputAbsolutePath) ? 1 : 0;
    if (leftExactPath !== rightExactPath) {
        return rightExactPath - leftExactPath;
    }
    const leftVisualPriority = visualPriority(left);
    const rightVisualPriority = visualPriority(right);
    if (leftVisualPriority !== rightVisualPriority) {
        return rightVisualPriority - leftVisualPriority;
    }
    if (left.similarity !== right.similarity) {
        return right.similarity - left.similarity;
    }
    return left.asset.path.localeCompare(right.asset.path);
}
function visualPriority(match) {
    if (match.reason === "svg" || match.reason === "hash") {
        return 2;
    }
    return 1;
}
function samePath(left, right) {
    return node_path_1.default.resolve(left) === node_path_1.default.resolve(right);
}
//# sourceMappingURL=AssetSimilarityService.js.map