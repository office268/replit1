import { describe, it, expect, vi, beforeEach } from "vitest";
import { customFetch, ApiError, ResponseParseError } from "./custom-fetch.js";

// Helper: build a minimal mock Response
function mockResponse(
  body: string | null,
  status: number,
  headers: Record<string, string> = {},
  statusText = "OK"
): Response {
  const h = new Headers(headers);
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    headers: h,
    url: "https://api.example.com/test",
    body: body === null ? null : new ReadableStream(),
    text: () => Promise.resolve(body ?? ""),
    json: () => Promise.resolve(JSON.parse(body ?? "null")),
    blob: () => Promise.resolve(new Blob([body ?? ""])),
  } as unknown as Response;
}

describe("customFetch — success paths", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("parses JSON response when content-type is application/json", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        mockResponse('{"hello":"world"}', 200, {
          "content-type": "application/json",
        })
      )
    );
    const result = await customFetch<{ hello: string }>("https://api.example.com/test");
    expect(result).toEqual({ hello: "world" });
  });

  it("parses JSON when responseType is forced to 'json'", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        mockResponse('{"x":1}', 200, { "content-type": "text/plain" })
      )
    );
    const result = await customFetch<{ x: number }>("https://api.example.com/test", {
      responseType: "json",
    });
    expect(result).toEqual({ x: 1 });
  });

  it("returns text when content-type is text/plain", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        mockResponse("hello text", 200, { "content-type": "text/plain" })
      )
    );
    const result = await customFetch<string>("https://api.example.com/test");
    expect(result).toBe("hello text");
  });

  it("returns null for 204 No Content", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(mockResponse(null, 204, {}, "No Content"))
    );
    const result = await customFetch("https://api.example.com/test", {
      method: "DELETE",
    });
    expect(result).toBeNull();
  });

  it("auto-sets content-type to application/json when body looks like JSON", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      mockResponse('{"ok":true}', 200, { "content-type": "application/json" })
    );
    vi.stubGlobal("fetch", fetchMock);
    await customFetch("https://api.example.com/test", {
      method: "POST",
      body: '{"key":"value"}',
    });
    const calledHeaders = fetchMock.mock.calls[0][1].headers as Headers;
    expect(calledHeaders.get("content-type")).toBe("application/json");
  });

  it("does not override an explicit content-type header", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      mockResponse("ok", 200, { "content-type": "text/plain" })
    );
    vi.stubGlobal("fetch", fetchMock);
    await customFetch("https://api.example.com/test", {
      method: "POST",
      body: '{"key":"value"}',
      headers: { "content-type": "application/x-ndjson" },
    });
    const calledHeaders = fetchMock.mock.calls[0][1].headers as Headers;
    expect(calledHeaders.get("content-type")).toBe("application/x-ndjson");
  });

  it("strips BOM from JSON response body", async () => {
    const bodyWithBom = "\uFEFF{\"stripped\":true}";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        mockResponse(bodyWithBom, 200, { "content-type": "application/json" })
      )
    );
    const result = await customFetch<{ stripped: boolean }>(
      "https://api.example.com/test"
    );
    expect(result).toEqual({ stripped: true });
  });

  it("sets Accept: application/json header when responseType is 'json'", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      mockResponse("{}", 200, { "content-type": "application/json" })
    );
    vi.stubGlobal("fetch", fetchMock);
    await customFetch("https://api.example.com/test", { responseType: "json" });
    const calledHeaders = fetchMock.mock.calls[0][1].headers as Headers;
    expect(calledHeaders.get("accept")).toContain("application/json");
  });
});

describe("customFetch — error paths", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("throws ApiError on 404 response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        mockResponse('{"message":"Not found"}', 404, {
          "content-type": "application/json",
        }, "Not Found")
      )
    );
    await expect(customFetch("https://api.example.com/test")).rejects.toBeInstanceOf(
      ApiError
    );
  });

  it("ApiError carries the correct status and data", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        mockResponse('{"detail":"Forbidden"}', 403, {
          "content-type": "application/json",
        }, "Forbidden")
      )
    );
    try {
      await customFetch("https://api.example.com/test");
      expect.fail("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      const err = e as ApiError;
      expect(err.status).toBe(403);
      expect(err.data).toEqual({ detail: "Forbidden" });
      expect(err.message).toContain("Forbidden");
    }
  });

  it("ApiError message uses title+detail when both present", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        mockResponse(
          '{"title":"Validation Error","detail":"Field required"}',
          422,
          { "content-type": "application/json" },
          "Unprocessable Entity"
        )
      )
    );
    try {
      await customFetch("https://api.example.com/test");
    } catch (e) {
      const err = e as ApiError;
      expect(err.message).toContain("Validation Error");
      expect(err.message).toContain("Field required");
    }
  });

  it("ApiError message uses message field when title/detail absent", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        mockResponse(
          '{"message":"Something went wrong"}',
          500,
          { "content-type": "application/json" },
          "Internal Server Error"
        )
      )
    );
    try {
      await customFetch("https://api.example.com/test");
    } catch (e) {
      const err = e as ApiError;
      expect(err.message).toContain("Something went wrong");
    }
  });

  it("throws TypeError when GET request has a body", async () => {
    await expect(
      customFetch("https://api.example.com/test", {
        method: "GET",
        body: '{"key":"val"}',
      })
    ).rejects.toThrow(TypeError);
  });

  it("throws ResponseParseError when JSON is malformed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        mockResponse("not-valid-json", 200, {
          "content-type": "application/json",
        })
      )
    );
    await expect(
      customFetch("https://api.example.com/test", { responseType: "json" })
    ).rejects.toBeInstanceOf(ResponseParseError);
  });

  it("throws ApiError on 500 with plain text body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        mockResponse("Internal Server Error", 500, {
          "content-type": "text/plain",
        }, "Internal Server Error")
      )
    );
    await expect(customFetch("https://api.example.com/test")).rejects.toBeInstanceOf(
      ApiError
    );
  });
});

describe("ApiError", () => {
  it("is an instance of Error", () => {
    const response = mockResponse("{}", 404, {}, "Not Found");
    const err = new ApiError(response, { message: "not found" }, {
      method: "GET",
      url: "https://example.com",
    });
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe("ApiError");
    expect(err.status).toBe(404);
    expect(err.method).toBe("GET");
  });
});

describe("ResponseParseError", () => {
  it("is an instance of Error with expected fields", () => {
    const response = mockResponse("bad", 200, {}, "OK");
    const err = new ResponseParseError(response, "bad", new SyntaxError("bad"), {
      method: "GET",
      url: "https://example.com",
    });
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe("ResponseParseError");
    expect(err.rawBody).toBe("bad");
    expect(err.status).toBe(200);
  });
});
