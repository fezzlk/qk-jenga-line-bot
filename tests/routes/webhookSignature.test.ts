import { createHmac } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const SECRET = "test-channel-secret";

/** Real HTTP requests through @line/bot-sdk's middleware, signed the way LINE signs them. */
describe("POST /callback signature check", () => {
  const handle = vi.fn(async () => {});
  let server: Server;
  let url: string;

  beforeAll(async () => {
    vi.resetModules();
    vi.stubEnv("LINE_CHANNEL_SECRET", SECRET);
    vi.stubEnv("LINE_CHANNEL_ACCESS_TOKEN", "test-token");
    const { createWebhookRouter } = await import("../../src/routes/webhook.js");
    const app = express().use(createWebhookRouter({ handle }));
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", resolve);
    });
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/callback`;
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await new Promise((resolve) => server.close(resolve));
  });
  beforeEach(() => handle.mockClear());

  const sign = (body: string, secret = SECRET) =>
    createHmac("sha256", secret).update(body).digest("base64");
  const post = (body: string, signature?: string) =>
    fetch(url, {
      method: "POST",
      body,
      headers: {
        "content-type": "application/json",
        ...(signature ? { "x-line-signature": signature } : {}),
      },
    });

  it("passes events with a valid signature to the handler", async () => {
    const event = { type: "message", message: { id: "1", type: "text", text: "挑戦状況" } };
    const body = JSON.stringify({ destination: "U1", events: [event] });
    expect((await post(body, sign(body))).status).toBe(200);
    expect(handle).toHaveBeenCalledTimes(1);
    expect(handle).toHaveBeenCalledWith(event);
  });

  it("answers 200 to LINE's connection check, which has no events", async () => {
    const body = JSON.stringify({ destination: "U1", events: [] });
    expect((await post(body, sign(body))).status).toBe(200);
  });

  it("rejects a wrong or missing signature with 401", async () => {
    const body = JSON.stringify({ destination: "U1", events: [{ type: "join" }] });
    expect((await post(body, sign(body, "other-secret"))).status).toBe(401);
    expect((await post(body)).status).toBe(401);
    expect(handle).not.toHaveBeenCalled();
  });

  it("rejects signed but broken JSON with 400", async () => {
    expect((await post("{broken", sign("{broken"))).status).toBe(400);
    expect(handle).not.toHaveBeenCalled();
  });
});
