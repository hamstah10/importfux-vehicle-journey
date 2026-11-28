import { z } from "zod";

/** Contracts for the planned own Symfony proxy. See docs/INTEGRATION.md. */
export const healthResponse = z.object({
  status: z.literal("ok"),
  version: z.string().optional(),
  services: z.object({ ai: z.boolean().optional(), vin: z.boolean().optional() }).optional(),
});
export type HealthResponse = z.infer<typeof healthResponse>;

export const aiChatRequest = z.object({
  locale: z.literal("de-DE"),
  template: z.string(),
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string() })),
  context: z.record(z.string(), z.unknown()),
});
export type AiChatRequest = z.infer<typeof aiChatRequest>;

const draft = z.object({ type: z.enum(["task", "matrix", "knowledge"]), data: z.record(z.string(), z.union([z.string(), z.number(), z.null()])) });
export const aiChatResponse = z.object({
  message: z.object({ content: z.string() }),
  sources: z.array(z.object({ title: z.string(), url: z.string().default("") })).default([]),
  uncertainty: z.enum(["niedrig", "mittel", "hoch", "unbekannt"]).default("unbekannt"),
  missingInfo: z.array(z.string()).default([]),
  drafts: z.array(draft).default([]),
});
export type AiChatResponse = z.infer<typeof aiChatResponse>;

export const vinDecodeRequest = z.object({ vin: z.string().length(17) });
export const vinDecodeResponse = z.object({
  vin: z.string(),
  provider: z.string(),
  decodedAt: z.string(),
  fields: z.record(z.string(), z.union([z.string(), z.number(), z.null()])),
});
export type VinDecodeResponse = z.infer<typeof vinDecodeResponse>;
