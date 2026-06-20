import path from "node:path";

import { kebabCase } from "./KebabCase.js";

const synonymMap: Record<string, string[]> = {
  google: ["login", "social", "brand", "oauth"],
  bell: ["notification", "alert", "alarm"],
  notification: ["bell", "alert", "alarm"],
  alert: ["warning", "notification", "bell"],
  search: ["find", "magnifier"],
  close: ["x", "remove", "cancel"],
  user: ["person", "profile", "account"],
  cart: ["shopping", "bag", "checkout"],
  heart: ["favorite", "like", "wishlist"]
};

export function inferTags(filePath: string): string[] {
  const base = path.basename(filePath, path.extname(filePath));
  const words = kebabCase(base).split("-").filter(Boolean);
  const tags = new Set(words);

  for (const word of words) {
    for (const synonym of synonymMap[word] ?? []) {
      tags.add(synonym);
    }
  }

  return [...tags].sort();
}
