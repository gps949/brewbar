import { describe, expect, test } from "bun:test";
import { parseDu } from "../src/brew/disk.ts";

describe("parseDu", () => {
  test("parses du -k -d 1 output, excludes the parent dir", () => {
    const dir = "/opt/homebrew/Cellar";
    const text = `4096\t${dir}/abseil\n2048\t${dir}/fd\n9999\t${dir}\n`;
    const entries = parseDu(text, dir, "formula");
    expect(entries).toEqual([
      { name: "abseil", kind: "formula", bytes: 4096 * 1024 },
      { name: "fd", kind: "formula", bytes: 2048 * 1024 },
    ]);
  });

  test("ignores dotfiles and malformed lines", () => {
    const dir = "/x";
    expect(parseDu(`12\t${dir}/.DS_Store\ngarbage line\n`, dir, "cask")).toEqual([]);
  });
});
