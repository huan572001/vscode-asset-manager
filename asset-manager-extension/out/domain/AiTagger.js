"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.inferTags = inferTags;
const node_path_1 = __importDefault(require("node:path"));
const KebabCase_js_1 = require("./KebabCase.js");
const synonymMap = {
    google: ["login", "social", "brand", "oauth"],
    bell: ["notification", "alert", "alarm"],
    notification: ["bell", "alert", "alarm"],
    alert: ["warning", "notification", "bell"],
    search: ["find", "magnifier"],
    close: ["x", "remove", "cancel"],
    user: ["person", "profile", "account"],
    cart: ["shopping", "bag", "checkout"],
    heart: ["favorite", "like", "wishlist"]
};
function inferTags(filePath) {
    const base = node_path_1.default.basename(filePath, node_path_1.default.extname(filePath));
    const words = (0, KebabCase_js_1.kebabCase)(base).split("-").filter(Boolean);
    const tags = new Set(words);
    for (const word of words) {
        for (const synonym of synonymMap[word] ?? []) {
            tags.add(synonym);
        }
    }
    return [...tags].sort();
}
//# sourceMappingURL=AiTagger.js.map