import path from "node:path";

import { pascalCaseFromFileName } from "./KebabCase.js";

export function toPosixPath(value: string): string {
  return value.split(path.sep).join("/");
}

export function relativeProjectPath(projectRoot: string, absolutePath: string): string {
  return toPosixPath(path.relative(projectRoot, absolutePath));
}

export function importAliasFor(relativePath: string): string {
  if (relativePath.startsWith("src/assets/")) {
    return `@/assets/${relativePath.slice("src/assets/".length)}`;
  }

  if (relativePath.startsWith("public/")) {
    return `/${relativePath.slice("public/".length)}`;
  }

  return relativePath;
}

export function importStatementFor(relativePath: string): string {
  const alias = importAliasFor(relativePath);
  const componentName = pascalCaseFromFileName(path.basename(relativePath));
  return `import ${componentName} from "${alias}";`;
}
