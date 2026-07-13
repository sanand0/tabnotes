// @ts-check

import { describe, expect, test, vi } from "vitest";

import { createSerializedWriter } from "../src/file-writer.js";

const deferred = () => {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

describe("serialized live-file writes", () => {
  test("never overlaps writes and never lets old content overwrite newer content", async () => {
    const gates = [deferred(), deferred()];
    const writes = [];
    let active = 0;
    let maxActive = 0;
    const write = vi.fn(async (content) => {
      const index = writes.length;
      writes.push(content);
      active += 1;
      maxActive = Math.max(maxActive, active);
      await gates[index].promise;
      active -= 1;
    });
    const writer = createSerializedWriter(write);

    const first = writer.schedule("old");
    const second = writer.schedule("new");
    await Promise.resolve();
    expect(writes).toEqual(["old"]);
    gates[0].resolve();
    await first;
    await Promise.resolve();
    expect(writes).toEqual(["old", "new"]);
    gates[1].resolve();
    await second;
    expect(maxActive).toBe(1);
    expect(writes.at(-1)).toBe("new");
  });

  test("coalesces queued updates to the newest content", async () => {
    const gate = deferred();
    const writes = [];
    const write = vi.fn(async (content) => {
      writes.push(content);
      if (content === "first") await gate.promise;
    });
    const writer = createSerializedWriter(write);
    const first = writer.schedule("first");
    const obsolete = writer.schedule("obsolete");
    const newest = writer.schedule("newest");
    gate.resolve();
    await Promise.all([first, obsolete, newest]);
    expect(writes).toEqual(["first", "newest"]);
  });

  test("deduplicates content equal to the last successful write", async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    const writer = createSerializedWriter(write);
    await writer.schedule("same");
    await writer.schedule("same");
    await writer.schedule("changed");
    await writer.schedule("changed");
    expect(write.mock.calls).toEqual([["same"], ["changed"]]);
  });

  test("a failed write remains retryable and reports the error", async () => {
    const error = new DOMException("Permission denied", "NotAllowedError");
    const write = vi
      .fn()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(undefined);
    const onError = vi.fn();
    const writer = createSerializedWriter(write, { onError });
    await expect(writer.schedule("content")).rejects.toBe(error);
    expect(onError).toHaveBeenCalledWith(error);
    await expect(writer.schedule("content")).resolves.toBeUndefined();
    expect(write).toHaveBeenCalledTimes(2);
  });
});
