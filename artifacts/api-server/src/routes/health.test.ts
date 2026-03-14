import { describe, it, expect, vi } from "vitest";
import request from "supertest";
import app from "../app.js";

// Mock the Zod schema so we don't need the full @workspace/api-zod chain
vi.mock("@workspace/api-zod", () => ({
  HealthCheckResponse: {
    parse: (x: unknown) => x,
  },
  CreateOpenaiConversationBody: {
    parse: (x: unknown) => x,
  },
  SendOpenaiMessageBody: {
    parse: (x: unknown) => x,
  },
}));

// Mock @workspace/db to prevent real DB connections
vi.mock("@workspace/db", () => ({
  db: {},
  conversations: {},
  messages: {},
}));

// Mock OpenAI integration
vi.mock("@workspace/integrations-openai-ai-server", () => ({
  openai: {},
}));

describe("GET /api/healthz", () => {
  it("returns 200 with status ok", async () => {
    const res = await request(app).get("/api/healthz");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("returns JSON content-type", async () => {
    const res = await request(app).get("/api/healthz");
    expect(res.headers["content-type"]).toMatch(/application\/json/);
  });
});
