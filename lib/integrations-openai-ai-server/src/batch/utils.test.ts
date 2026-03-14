import { describe, it, expect, vi } from "vitest";
import { isRateLimitError, batchProcess, batchProcessWithSSE } from "./utils.js";

describe("isRateLimitError", () => {
  it("detects HTTP 429 status code in message", () => {
    expect(isRateLimitError(new Error("HTTP 429 Too Many Requests"))).toBe(true);
  });

  it("detects RATELIMIT_EXCEEDED string", () => {
    expect(isRateLimitError(new Error("RATELIMIT_EXCEEDED for this API key"))).toBe(true);
  });

  it("detects quota keyword (case-insensitive)", () => {
    expect(isRateLimitError(new Error("You have exceeded your Quota limit"))).toBe(true);
    expect(isRateLimitError(new Error("quota exceeded"))).toBe(true);
  });

  it("detects rate limit phrase (case-insensitive)", () => {
    expect(isRateLimitError(new Error("Rate Limit reached for the model"))).toBe(true);
    expect(isRateLimitError(new Error("rate limit exceeded"))).toBe(true);
  });

  it("returns false for unrelated errors", () => {
    expect(isRateLimitError(new Error("Network error"))).toBe(false);
    expect(isRateLimitError(new Error("Internal server error"))).toBe(false);
    expect(isRateLimitError(new Error("Timeout"))).toBe(false);
  });

  it("handles non-Error values (string, object, null)", () => {
    expect(isRateLimitError("429 error")).toBe(true);
    expect(isRateLimitError("network failure")).toBe(false);
    expect(isRateLimitError(null)).toBe(false);
    expect(isRateLimitError(undefined)).toBe(false);
  });
});

describe("batchProcess", () => {
  it("processes all items and returns results in order", async () => {
    const results = await batchProcess(
      ["a", "b", "c"],
      async (x) => x.toUpperCase(),
      { concurrency: 2, retries: 0 }
    );
    expect(results).toEqual(["A", "B", "C"]);
  });

  it("handles empty input", async () => {
    const results = await batchProcess([], async (x: string) => x);
    expect(results).toEqual([]);
  });

  it("passes index to processor", async () => {
    const indices: number[] = [];
    await batchProcess(
      ["x", "y"],
      async (_item, index) => {
        indices.push(index);
        return index;
      },
      { retries: 0 }
    );
    expect(indices).toContain(0);
    expect(indices).toContain(1);
  });

  it("calls onProgress callback for each completed item", async () => {
    const progress: Array<{ completed: number; total: number }> = [];
    await batchProcess(
      ["a", "b", "c"],
      async (x) => x,
      {
        retries: 0,
        onProgress: (completed, total) => {
          progress.push({ completed, total });
        },
      }
    );
    expect(progress).toHaveLength(3);
    expect(progress[progress.length - 1]).toMatchObject({ completed: 3, total: 3 });
  });

  it("retries on rate limit errors and eventually succeeds", async () => {
    let callCount = 0;
    const results = await batchProcess(
      ["item"],
      async () => {
        callCount++;
        if (callCount < 3) {
          throw new Error("Rate limit 429 exceeded");
        }
        return "success";
      },
      { retries: 5, minTimeout: 1, maxTimeout: 5 }
    );
    expect(results).toEqual(["success"]);
    expect(callCount).toBe(3);
  });

  it("aborts immediately (no retry) on non-rate-limit errors", async () => {
    let callCount = 0;
    await expect(
      batchProcess(
        ["item"],
        async () => {
          callCount++;
          throw new Error("Database connection refused");
        },
        { retries: 5, minTimeout: 1, maxTimeout: 5 }
      )
    ).rejects.toThrow("Database connection refused");
    // Should not have retried — only 1 call expected
    expect(callCount).toBe(1);
  });

  it("processes multiple items with limited concurrency", async () => {
    const running: number[] = [];
    let maxConcurrent = 0;
    await batchProcess(
      [1, 2, 3, 4, 5],
      async (item) => {
        running.push(item);
        maxConcurrent = Math.max(maxConcurrent, running.length);
        await new Promise((r) => setTimeout(r, 5));
        running.pop();
        return item * 2;
      },
      { concurrency: 2, retries: 0 }
    );
    expect(maxConcurrent).toBeLessThanOrEqual(2);
  });
});

describe("batchProcessWithSSE", () => {
  it("emits started, processing, progress, and complete events", async () => {
    const events: object[] = [];
    const sendEvent = (e: object) => events.push(e);

    await batchProcessWithSSE(
      ["a", "b"],
      async (x) => x.toUpperCase(),
      sendEvent,
      { retries: 0, minTimeout: 1 }
    );

    expect(events[0]).toEqual({ type: "started", total: 2 });
    expect(events[events.length - 1]).toEqual({
      type: "complete",
      processed: 2,
      errors: 0,
    });

    const processingEvents = events.filter(
      (e) => (e as { type: string }).type === "processing"
    );
    expect(processingEvents).toHaveLength(2);

    const progressEvents = events.filter(
      (e) => (e as { type: string }).type === "progress"
    );
    expect(progressEvents).toHaveLength(2);
  });

  it("returns results in correct order", async () => {
    const results = await batchProcessWithSSE(
      ["a", "b", "c"],
      async (x) => x.toUpperCase(),
      () => {},
      { retries: 0, minTimeout: 1 }
    );
    expect(results).toEqual(["A", "B", "C"]);
  });

  it("handles item failure gracefully — increments error count and pushes undefined", async () => {
    const events: object[] = [];
    const results = await batchProcessWithSSE(
      ["ok", "fail", "ok"],
      async (x) => {
        if (x === "fail") throw new Error("non-rate-limit error");
        return x.toUpperCase();
      },
      (e) => events.push(e),
      { retries: 0, minTimeout: 1 }
    );

    const completeEvent = events.find(
      (e) => (e as { type: string }).type === "complete"
    ) as { errors: number } | undefined;
    expect(completeEvent?.errors).toBe(1);
    expect(results[1]).toBeUndefined();
    expect(results[0]).toBe("OK");
    expect(results[2]).toBe("OK");
  });

  it("emits error info in progress event on failure", async () => {
    const events: object[] = [];
    await batchProcessWithSSE(
      ["fail"],
      async () => {
        throw new Error("something broke");
      },
      (e) => events.push(e),
      { retries: 0, minTimeout: 1 }
    );

    const progressEvent = events.find(
      (e) => (e as { type: string }).type === "progress"
    ) as { error?: string } | undefined;
    expect(progressEvent?.error).toBe("something broke");
  });

  it("handles empty items array", async () => {
    const events: object[] = [];
    const results = await batchProcessWithSSE(
      [],
      async (x: string) => x,
      (e) => events.push(e),
      { retries: 0, minTimeout: 1 }
    );
    expect(results).toEqual([]);
    expect(events[0]).toEqual({ type: "started", total: 0 });
    expect(events[events.length - 1]).toEqual({
      type: "complete",
      processed: 0,
      errors: 0,
    });
  });
});
