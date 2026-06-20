"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.kebabCase = kebabCase;
exports.pascalCaseFromFileName = pascalCaseFromFileName;
function kebabCase(value) {
    return value
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .replace(/-{2,}/g, "-");
}
function pascalCaseFromFileName(filename) {
    const base = filename.replace(/\.[^.]+$/, "");
    const words = kebabCase(base).split("-").filter(Boolean);
    const pascal = words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join("");
    return pascal || "Asset";
}
//# sourceMappingURL=KebabCase.js.map