"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AssetWatcher = void 0;
const chokidar_1 = __importDefault(require("chokidar"));
const node_path_1 = __importDefault(require("node:path"));
class AssetWatcher {
    projectRoot;
    configuration;
    onChange;
    watcher;
    timer;
    constructor(projectRoot, configuration, onChange) {
        this.projectRoot = projectRoot;
        this.configuration = configuration;
        this.onChange = onChange;
    }
    async start() {
        const folders = (await this.configuration.resolveAssetFolders()).folders;
        const paths = folders.map((directory) => node_path_1.default.join(this.projectRoot, directory));
        this.watcher = chokidar_1.default.watch(paths, {
            ignoreInitial: true,
            awaitWriteFinish: true
        });
        this.watcher.on("add", () => this.debounce());
        this.watcher.on("change", () => this.debounce());
        this.watcher.on("unlink", () => this.debounce());
    }
    async dispose() {
        if (this.timer) {
            clearTimeout(this.timer);
        }
        await this.watcher?.close();
    }
    async restart() {
        await this.dispose();
        await this.start();
    }
    debounce() {
        if (this.timer) {
            clearTimeout(this.timer);
        }
        this.timer = setTimeout(() => {
            void this.onChange();
        }, 500);
    }
}
exports.AssetWatcher = AssetWatcher;
//# sourceMappingURL=AssetWatcher.js.map