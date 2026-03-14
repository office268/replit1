import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import app from "../../app.js";

// ── Mock workspace dependencies ────────────────────────────────────────────
vi.mock("@workspace/api-zod", () => ({
  HealthCheckResponse: { parse: (x: unknown) => x },
  CreateOpenaiConversationBody: {
    parse: (x: unknown) => {
      // Minimal validation: require a title field
      const body = x as Record<string, unknown>;
      if (!body || typeof body.title !== "string") {
        throw new Error("Validation failed");
      }
      return body;
    },
  },
  SendOpenaiMessageBody: { parse: (x: unknown) => x },
}));

vi.mock("@workspace/integrations-openai-ai-server", () => ({
  openai: {},
}));

// ── Configurable DB mock ───────────────────────────────────────────────────
const mockDb = {
  select: vi.fn(),
  insert: vi.fn(),
  delete: vi.fn(),
  update: vi.fn(),
};

vi.mock("@workspace/db", () => ({
  get db() {
    return mockDb;
  },
  conversations: { id: {}, title: {}, createdAt: {} },
  messages: { conversationId: {}, createdAt: {} },
}));

// ── Sample data ────────────────────────────────────────────────────────────
const sampleConv = { id: 1, title: "Test conv", createdAt: new Date().toISOString() };
const sampleMsg = {
  id: 10,
  conversationId: 1,
  role: "user",
  content: "hello",
  createdAt: new Date().toISOString(),
};

beforeEach(() => {
  vi.clearAllMocks();
});

// ── GET /api/openai/conversations ──────────────────────────────────────────
describe("GET /api/openai/conversations", () => {
  it("returns 200 with list of conversations", async () => {
    mockDb.select.mockReturnValue({
      from: vi.fn().mockReturnValue({
        orderBy: vi.fn().mockResolvedValue([sampleConv]),
      }),
    });

    const res = await request(app).get("/api/openai/conversations");
    expect(res.status).toBe(200);
    expect(res.body).toEqual([sampleConv]);
  });

  it("returns an empty array when no conversations exist", async () => {
    mockDb.select.mockReturnValue({
      from: vi.fn().mockReturnValue({
        orderBy: vi.fn().mockResolvedValue([]),
      }),
    });

    const res = await request(app).get("/api/openai/conversations");
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("returns 500 when the database throws", async () => {
    mockDb.select.mockReturnValue({
      from: vi.fn().mockReturnValue({
        orderBy: vi.fn().mockRejectedValue(new Error("DB down")),
      }),
    });

    const res = await request(app).get("/api/openai/conversations");
    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ error: "Internal server error" });
  });
});

// ── POST /api/openai/conversations ─────────────────────────────────────────
describe("POST /api/openai/conversations", () => {
  it("creates a conversation and returns 201", async () => {
    mockDb.insert.mockReturnValue({
      values: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([sampleConv]),
      }),
    });

    const res = await request(app)
      .post("/api/openai/conversations")
      .send({ title: "Test conv" });

    expect(res.status).toBe(201);
    expect(res.body).toEqual(sampleConv);
  });

  it("returns 400 when body validation fails", async () => {
    const res = await request(app)
      .post("/api/openai/conversations")
      .send({ badField: "no title" });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: "Bad request" });
  });
});

// ── GET /api/openai/conversations/:id ─────────────────────────────────────
describe("GET /api/openai/conversations/:id", () => {
  it("returns 200 with conversation and its messages", async () => {
    const selectChain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockResolvedValue([sampleMsg]),
    };
    mockDb.select
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([sampleConv]),
        }),
      })
      .mockReturnValueOnce(selectChain);

    const res = await request(app).get("/api/openai/conversations/1");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: 1, messages: [sampleMsg] });
  });

  it("returns 404 when conversation does not exist", async () => {
    mockDb.select.mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue([]),
      }),
    });

    const res = await request(app).get("/api/openai/conversations/999");
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ error: "Conversation not found" });
  });
});

// ── DELETE /api/openai/conversations/:id ───────────────────────────────────
describe("DELETE /api/openai/conversations/:id", () => {
  it("returns 204 on successful deletion", async () => {
    mockDb.select.mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue([sampleConv]),
      }),
    });
    mockDb.delete.mockReturnValue({
      where: vi.fn().mockResolvedValue(undefined),
    });

    const res = await request(app).delete("/api/openai/conversations/1");
    expect(res.status).toBe(204);
  });

  it("returns 404 when conversation does not exist", async () => {
    mockDb.select.mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue([]),
      }),
    });

    const res = await request(app).delete("/api/openai/conversations/999");
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ error: "Conversation not found" });
  });
});

// ── GET /api/openai/conversations/:id/messages ────────────────────────────
describe("GET /api/openai/conversations/:id/messages", () => {
  it("returns the list of messages for a conversation", async () => {
    mockDb.select.mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          orderBy: vi.fn().mockResolvedValue([sampleMsg]),
        }),
      }),
    });

    const res = await request(app).get("/api/openai/conversations/1/messages");
    expect(res.status).toBe(200);
    expect(res.body).toEqual([sampleMsg]);
  });
});
