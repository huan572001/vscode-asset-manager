import fs from "node:fs/promises";
import path from "node:path";

import { AssetRecord } from "../domain/Asset.js";

export type AssetIndexFile = {
  version: 1;
  generatedAt: string;
  assets: AssetRecord[];
};

export class JsonAssetIndexStore {
  private readonly indexPath: string;

  constructor(private readonly projectRoot: string) {
    this.indexPath = path.join(projectRoot, ".asset-manager", "index.json");
  }

  async read(): Promise<AssetIndexFile | undefined> {
    try {
      const raw = await fs.readFile(this.indexPath, "utf8");
      return JSON.parse(raw) as AssetIndexFile;
    } catch {
      return undefined;
    }
  }

  async write(assets: AssetRecord[]): Promise<void> {
    const payload: AssetIndexFile = {
      version: 1,
      generatedAt: new Date().toISOString(),
      assets
    };

    await fs.mkdir(path.dirname(this.indexPath), { recursive: true });
    await fs.writeFile(this.indexPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  }
}
