"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.toPosixPath = toPosixPath;
exports.relativeProjectPath = relativeProjectPath;
exports.importAliasFor = importAliasFor;
exports.importStatementFor = importStatementFor;
const node_path_1 = __importDefault(require("node:path"));
const KebabCase_js_1 = require("./KebabCase.js");
function toPosixPath(value) {
    return value.split(node_path_1.default.sep).join("/");
}
function relativeProjectPath(projectRoot, absolutePath) {
    return toPosixPath(node_path_1.default.relative(projectRoot, absolutePath));
}
function importAliasFor(relativePath) {
    if (relativePath.startsWith("src/assets/")) {
        return `@/assets/${relativePath.slice("src/assets/".length)}`;
    }
    if (relativePath.startsWith("public/")) {
        return `/${relativePath.slice("public/".length)}`;
    }
    return relativePath;
}
function importStatementFor(relativePath) {
    const alias = importAliasFor(relativePath);
    const componentName = (0, KebabCase_js_1.pascalCaseFromFileName)(node_path_1.default.basename(relativePath));
    return `import ${componentName} from "${alias}";`;
}
//# sourceMappingURL=ImportPath.js.map