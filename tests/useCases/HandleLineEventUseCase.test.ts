import { describe, expect, it, vi } from "vitest";
import type { webhook } from "@line/bot-sdk";
import {
  HandleLineEventUseCase,
  type HandlerDeps,
} from "../../src/useCases/HandleLineEventUseCase.js";

describe("events LINE sends without the fields needed to answer", () => {
  const message = {
    type: "message",
    mode: "active",
    timestamp: 0,
    webhookEventId: "e",
    deliveryContext: { isRedelivery: false },
    message: { id: "m", type: "text", text: "問題作成開始", quoteToken: "q" },
  } as const;
  const source = { type: "group", groupId: "g1", userId: "alice" } as const;

  it.each<[string, webhook.Event]>([
    ["no reply token", { ...message, source }],
    ["no source", { ...message, replyToken: "r" }],
  ])("ignores a message with %s", async (_name, event) => {
    const reply = vi.fn();
    // Only the replier is given, so touching any game state would throw.
    const handler = new HandleLineEventUseCase({
      lineMessaging: { reply },
    } as unknown as HandlerDeps);
    await handler.handle(event);
    expect(reply).not.toHaveBeenCalled();
  });
});
