import { z } from "zod";

export const restoreRequestSchema = z.object({
  brokenText: z.string().min(1, "텍스트를 입력해주세요"),
});

export const restoreResponseSchema = z.object({
  original: z.string(),
  restored: z.string(),
  encoding: z.string(),
  confidence: z.number(),
});

export type RestoreRequest = z.infer<typeof restoreRequestSchema>;
export type RestoreResponse = z.infer<typeof restoreResponseSchema>;

export const mcpToolSchema = z.object({
  name: z.string(),
  description: z.string(),
  inputSchema: z.object({
    type: z.literal("object"),
    properties: z.record(z.any()),
    required: z.array(z.string()).optional(),
  }),
});

export type McpTool = z.infer<typeof mcpToolSchema>;
