# asset-finder-mcp

MCP server TypeScript để kiểm tra asset ảnh/icon đã tồn tại trong project React/TypeScript hay chưa, rồi copy asset mới vào đúng thư mục khi cần.

## Tính năng

- Quét các thư mục:
  - `src/assets/icons`
  - `src/assets/images`
  - `public/images` nếu có
- Hỗ trợ `svg`, `png`, `jpg`, `jpeg`, `webp`.
- Tool MCP:
  - `check_asset_exists(inputImagePath: string)`
  - `add_asset(inputImagePath: string, type: "icon" | "image", name?: string)`
- SVG được normalize trước khi so sánh: bỏ comment, XML/doctype, các thuộc tính nhiễu như `width`, `height`, `fill`, `stroke`, `class`, `id`, `style`, rồi ưu tiên so sánh `path d`.
- PNG/JPG/WebP dùng perceptual average hash. Nếu similarity `>= 90%` thì coi là đã tồn tại.
- Trả về path file gần giống nhất và import alias gợi ý:
  - `src/assets/...` -> `@/assets/...`
  - `public/...` -> `/...`
- Khi thêm asset mới:
  - Copy vào `src/assets/icons` hoặc `src/assets/images`.
  - Tự đặt tên kebab-case nếu không truyền `name`.
  - Không ghi đè file cũ, tự thêm hậu tố `-2`, `-3`, ...

## Cài đặt

```bash
cd asset-finder-mcp
npm install
npm run build
```

Yêu cầu Node.js `>=20`.

## Chạy MCP server

Chạy trong thư mục root của React/TypeScript project:

```bash
node /absolute/path/to/asset-finder-mcp/dist/index.js
```

Hoặc truyền project root rõ ràng:

```bash
node /absolute/path/to/asset-finder-mcp/dist/index.js --project-root /absolute/path/to/react-project
```

Bạn cũng có thể dùng biến môi trường:

```bash
ASSET_FINDER_PROJECT_ROOT=/absolute/path/to/react-project node /absolute/path/to/asset-finder-mcp/dist/index.js
```

## Add vào Codex CLI

Thêm server vào cấu hình MCP của Codex CLI. Ví dụ với `~/.codex/config.toml`:

```toml
[mcp_servers.asset-finder-mcp]
command = "node"
args = [
  "/absolute/path/to/asset-finder-mcp/dist/index.js",
  "--project-root",
  "/absolute/path/to/react-project"
]
```

Sau đó restart Codex CLI. Server sẽ expose hai tool:

```ts
check_asset_exists({ inputImagePath: "/path/to/logo.svg" })
add_asset({ inputImagePath: "/path/to/logo.svg", type: "icon", name: "brand-logo" })
```

## Kết quả mẫu

Nếu asset đã tồn tại:

```json
{
  "exists": true,
  "path": "src/assets/icons/search.svg",
  "absolutePath": "/project/src/assets/icons/search.svg",
  "similarity": 1,
  "matchType": "svg",
  "suggestedImport": "@/assets/icons/search.svg"
}
```

Nếu asset chưa tồn tại và được thêm mới:

```json
{
  "added": true,
  "exists": false,
  "path": "src/assets/images/hero-banner.webp",
  "absolutePath": "/project/src/assets/images/hero-banner.webp",
  "suggestedImport": "@/assets/images/hero-banner.webp",
  "message": "Asset copied into the project."
}
```

## Ghi chú mở rộng

- Logic quét thư mục nằm trong `src/scanner.ts`.
- Logic normalize SVG nằm trong `src/svgCompare.ts`.
- Logic hash ảnh raster nằm trong `src/imageHash.ts`.
- Logic MCP entrypoint nằm trong `src/index.ts`.

Nếu muốn đổi ngưỡng similarity, chỉnh `SIMILARITY_THRESHOLD` trong `src/constants.ts`.
