# Asset Manager

Check, reuse, and manage image/icon assets in React and TypeScript projects.

Asset Manager helps teams avoid duplicate design assets by checking incoming SVG, PNG, JPG, JPEG, and WebP files against the assets already indexed in a workspace.

## Features

- Chat-style asset checker: upload or drop an image/icon into `Asset Manager Chat` and get matches immediately.
- Explorer context actions for supported asset files.
- Asset index view in the Activity Bar.
- Automatic asset folder discovery and configuration.
- Similarity matching for SVG and raster images.
- Import path generation for `src/assets/...` and `public/...` assets.
- Copy, open, and reveal matched assets from webview results.
- Add missing assets into configured icon/image folders.

## Usage

1. Open a React or TypeScript workspace in VS Code.
2. Run `Asset Manager: Configure Asset Folders`.
3. Select folders such as `public/assets` or `src/assets`.
4. Run `Asset Manager: Rebuild Asset Index`.
5. Run `Asset Manager: Open Asset Chat`.
6. Drop or upload an SVG, PNG, JPG, JPEG, or WebP file.

The chat panel does not accept free-form text prompts. It only supports image/icon upload.

## Commands

- `Asset Manager: Open Asset Chat`
- `Asset Manager: Rebuild Asset Index`
- `Asset Manager: Configure Asset Folders`
- `Asset Manager: Check Asset Exists`
- `Asset Manager: Add Asset To Project`
- `Asset Manager: Find Similar Assets`
- `Asset Manager: Copy Import Path`
- `Asset Manager: Open Asset Location`

## Settings

```json
{
  "assetManager.assetFolders": [
    "public/assets",
    "src/assets"
  ],
  "assetManager.similarityThreshold": 0.9,
  "assetManager.maxMatches": 20
}
```

## Demo Workflow

```text
Drop image/icon into Asset Manager Chat
↓
Extension checks the file against the workspace asset index
↓
Results appear in the chat panel
↓
Copy import, open file, reveal file, or add the missing asset
```

When similar assets are found, Asset Manager shows paths, similarity scores, import output, and quick actions.

When no similar asset is found, Asset Manager offers:

- `Add To Icons`
- `Add To Images`

After adding an asset, the import output is copied to the clipboard.

## Matching Logic

### SVG

SVG assets are parsed and normalized before comparison. The normalizer removes noisy attributes such as width, height, fill, stroke, class, style, id, and data-name. It compares path and common geometry data including path, circle, rect, polygon, polyline, ellipse, and line.

### Raster Images

PNG, JPG, JPEG, and WebP assets use `sharp` to generate an 8x8 perceptual average hash. Hash similarity is used to find visually similar images.

### Ranking

Asset Manager prioritizes:

1. Exact path matches.
2. Exact hash/signature matches.
3. Image/SVG visual similarity.
4. Filename and tag matching as fallback.

## Import Output

Asset in `src/assets/...`:

```ts
import SearchIcon from "@/assets/icons/search.svg";
```

Asset in `public/...`:

```text
/assets/icons/search-icon.svg
```

## Known Limitations

- The extension does not call external AI APIs.
- Filename and tag matching are local heuristics.
- Drag/drop in the chat panel stores dropped files temporarily in `.asset-manager/tmp`.
- Very large asset libraries may take longer to scan and compare.
- The extension is optimized for React and TypeScript project conventions.

## Development

```bash
npm install
npm run compile
npm test
```

Press `F5` in VS Code to launch an Extension Development Host.

## Packaging

```bash
npm run compile
vsce package
```

## Release Notes

See [CHANGELOG.md](CHANGELOG.md).
