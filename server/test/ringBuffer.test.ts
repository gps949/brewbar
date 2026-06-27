import { describe, expect, test } from "bun:test";
import { RingBuffer } from "../src/util/ringBuffer.ts";

describe("RingBuffer", () => {
  test("keeps last N items, drops oldest", () => {
    const rb = new RingBuffer<number>(3);
    rb.pushAll([1, 2, 3, 4, 5]);
    expect(rb.toArray()).toEqual([3, 4, 5]);
    expect(rb.length).toBe(3);
  });

  test("under capacity keeps all", () => {
    const rb = new RingBuffer<string>(10);
    rb.push("a");
    rb.push("b");
    expect(rb.toArray()).toEqual(["a", "b"]);
  });

  test("clear empties it", () => {
    const rb = new RingBuffer<number>(2);
    rb.pushAll([1, 2]);
    rb.clear();
    expect(rb.length).toBe(0);
  });

  test("rejects non-positive capacity", () => {
    expect(() => new RingBuffer<number>(0)).toThrow();
  });
});
