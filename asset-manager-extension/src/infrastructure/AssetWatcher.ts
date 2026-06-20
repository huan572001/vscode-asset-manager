import chokidar, { FSWatcher } from "chokidar";
import path from "node:path";

import { AssetConfigurationService } from "../application/AssetConfigurationService.js";

export class AssetWatcher {
  private watcher?: FSWatcher;
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly projectRoot: string,
    private readonly configuration: AssetConfigurationService,
    private readonly onChange: () => Promise<void>
  ) {}

  async start(): Promise<void> {
    const folders = (await this.configuration.resolveAssetFolders()).folders;
    const paths = folders.map((directory) => path.join(this.projectRoot, directory));
    this.watcher = chokidar.watch(paths, {
      ignoreInitial: true,
      awaitWriteFinish: true
    });
    this.watcher.on("add", () => this.debounce());
    this.watcher.on("change", () => this.debounce());
    this.watcher.on("unlink", () => this.debounce());
  }

  async dispose(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
    }
    await this.watcher?.close();
  }

  async restart(): Promise<void> {
    await this.dispose();
    await this.start();
  }

  private debounce(): void {
    if (this.timer) {
      clearTimeout(this.timer);
    }

    this.timer = setTimeout(() => {
      void this.onChange();
    }, 500);
  }
}
