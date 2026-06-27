import { describe, expect, test } from "vitest";
import { formatBytes, cn } from "./utils.ts";

describe("formatBytes", () => {
  test("formats across units", () => {
    expect(formatBytes(0)).toBe("0B");
    expect(formatBytes(512)).toBe("512B");
    expect(formatBytes(1024)).toBe("1.0KB");
    expect(formatBytes(1024 * 1024 * 5.5)).toBe("5.5MB");
    expect(formatBytes(null)).toBe("—");
  });
});

describe("cn", () => {
  test("merges and dedupes tailwind classes", () => {
    expect(cn("px-2", "px-4")).toBe("px-4");
    expect(cn("text-sm", false, "font-bold")).toBe("text-sm font-bold");
  });
});
