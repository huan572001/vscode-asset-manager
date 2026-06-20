import fs from "node:fs/promises";
import path from "node:path";

import { AssetConfigStore } from "../application/AssetConfigurationService.js";
import { AssetManagerConfig, normalizeAssetFolders } from "../domain/AssetConfiguration.js";

const configFileName = path.join(".asset-manager", "config.json");

export class JsonAssetConfigStore implements AssetConfigStore {
  private readonly configPath: string;

  constructor(private readonly projectRoot: string) {
    this.configPath = path.join(projectRoot, configFileName);
  }

  async read(): Promise<AssetManagerConfig | undefined> {
    try {
      const raw = await fs.readFile(this.configPath, "utf8");
      const parsed = JSON.parse(raw) as Partial<AssetManagerConfig>;
      return {
        assetFolders: normalizeAssetFolders(Array.isArray(parsed.assetFolders) ? parsed.assetFolders : [])
      };
    } catch (error) {
      if (isMissingFile(error)) {
        return undefined;
      }

      throw error;
    }
  }

  async write(config: AssetManagerConfig): Promise<void> {
    await fs.mkdir(path.dirname(this.configPath), { recursive: true });
    const payload: AssetManagerConfig = {
      assetFolders: normalizeAssetFolders(config.assetFolders)
    };
    await fs.writeFile(this.configPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  }

  async exists(): Promise<boolean> {
    try {
      await fs.access(this.configPath);
      return true;
    } catch (error) {
      if (isMissingFile(error)) {
        return false;
      }

      throw error;
    }
  }
}

function isMissingFile(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}
