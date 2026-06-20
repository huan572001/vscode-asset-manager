import { describe, expect, it } from "vitest";

import { kebabCase, pascalCaseFromFileName } from "./KebabCase.js";

describe("kebabCase", () => {
  it("normalizes user supplied asset names", () => {
    expect(kebabCase("Google Login Icon")).toBe("google-login-icon");
    expect(kebabCase("Chuông Notification")).toBe("chuong-notification");
    expect(kebabCase("search_icon@2x")).toBe("search-icon-2x");
  });

  it("builds import component names from filenames", () => {
    expect(pascalCaseFromFileName("google-login.svg")).toBe("GoogleLogin");
  });
});
