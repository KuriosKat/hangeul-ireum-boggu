import type { Express } from "express";
import { createServer, type Server } from "http";
import { restoreKoreanText } from "./korean-restorer";
import { handleMcpRequest, handleSseEndpoint, handleMessagesEndpoint } from "./mcp-server";
import { restoreRequestSchema } from "@shared/schema";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // API endpoint for Korean text restoration
  app.post("/api/restore", (req, res) => {
    try {
      const parsed = restoreRequestSchema.safeParse(req.body);
      
      if (!parsed.success) {
        res.status(400).json({
          error: "Invalid request",
          details: parsed.error.errors,
        });
        return;
      }

      const result = restoreKoreanText(parsed.data.brokenText);
      res.json(result);
    } catch (error) {
      res.status(500).json({
        error: "Failed to restore text",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  // MCP SSE endpoints (standard pattern)
  app.get("/sse", handleSseEndpoint);
  app.post("/messages", handleMessagesEndpoint);

  // Legacy MCP endpoint for backward compatibility
  app.all("/mcp", handleMcpRequest);

  return httpServer;
}
