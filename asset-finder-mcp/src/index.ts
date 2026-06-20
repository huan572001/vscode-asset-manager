#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import { addAsset, checkAssetExists } from "./assetService.js";
import { getProjectRoot } from "./pathUtils.js";

const projectRoot = getProjectRoot();

const server = new McpServer({
  name: "asset-finder-mcp",
  version: "0.1.0"
});

server.registerTool(
  "check_asset_exists",
  {
    title: "Check whether an image or icon asset already exists",
    description:
      "Scans src/assets/icons, src/assets/images, and public/images for a matching SVG or raster image.",
    inputSchema: {
      inputImagePath: z.string().describe("Absolute path or project-relative path to an SVG, PNG, JPG, JPEG, or WebP file.")
    }
  },
  async ({ inputImagePath }) => {
    const result = await checkAssetExists(projectRoot, inputImagePath);
    return asJsonContent(result);
  }
);

server.registerTool(
  "add_asset",
  {
    title: "Add an image or icon asset if it does not already exist",
    description:
      "Checks for an existing match first. If none exists, copies the asset to src/assets/icons or src/assets/images.",
    inputSchema: {
      inputImagePath: z.string().describe("Absolute path or project-relative path to an SVG, PNG, JPG, JPEG, or WebP file."),
      type: z.enum(["icon", "image"]).describe("Use icon for src/assets/icons or image for src/assets/images."),
      name: z.string().optional().describe("Optional output filename without extension. Converted to kebab-case.")
    }
  },
  async ({ inputImagePath, type, name }) => {
    const result = await addAsset(projectRoot, inputImagePath, type, name);
    return asJsonContent(result);
  }
);

await server.connect(new StdioServerTransport());

function asJsonContent(data: Record<string, unknown>) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data, null, 2)
      }
    ],
    structuredContent: data
  };
}
