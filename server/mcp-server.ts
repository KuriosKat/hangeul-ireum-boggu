import type { Request, Response } from "express";
import { restoreKoreanText, detectEncoding, getEncodingInfo } from "./korean-restorer";
import { randomUUID } from "crypto";

// MCP Protocol Types
interface McpRequest {
  jsonrpc: "2.0";
  id?: string | number;
  method: string;
  params?: Record<string, unknown>;
}

interface McpResponse {
  jsonrpc: "2.0";
  id?: string | number;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

interface McpTool {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, {
      type: string;
      description: string;
    }>;
    required?: string[];
  };
}

// Supported protocol versions
const SUPPORTED_PROTOCOL_VERSIONS = ["2024-11-05", "2025-03-26"];

// Define available tools
const tools: McpTool[] = [
  {
    name: "restore_korean_text",
    description: "깨진 한글 텍스트를 원래 모습으로 복구합니다. EUC-KR, CP949, ISO-8859-1 등 다양한 인코딩 문제를 해결합니다.",
    inputSchema: {
      type: "object",
      properties: {
        text: {
          type: "string",
          description: "복구할 깨진 한글 텍스트",
        },
      },
      required: ["text"],
    },
  },
  {
    name: "detect_encoding",
    description: "텍스트의 인코딩을 감지합니다. 깨진 텍스트의 원래 인코딩을 추측합니다.",
    inputSchema: {
      type: "object",
      properties: {
        text: {
          type: "string",
          description: "인코딩을 감지할 텍스트",
        },
      },
      required: ["text"],
    },
  },
  {
    name: "get_encoding_info",
    description: "특정 인코딩에 대한 정보를 조회합니다. UTF-8, EUC-KR, CP949 등의 인코딩 정보를 제공합니다.",
    inputSchema: {
      type: "object",
      properties: {
        encoding_name: {
          type: "string",
          description: "조회할 인코딩 이름 (예: UTF-8, EUC-KR, CP949)",
        },
      },
      required: ["encoding_name"],
    },
  },
];

// Server info
const serverInfo = {
  name: "korean-text-restorer",
  version: "1.0.0",
  description: "깨진 한글 텍스트 복구 MCP 서버",
};

// Store active SSE connections
const sseConnections = new Map<string, Response>();

// Handle tool calls
function handleToolCall(toolName: string, args: Record<string, unknown>): unknown {
  switch (toolName) {
    case "restore_korean_text": {
      const text = args.text as string;
      if (!text) {
        throw new Error("text 파라미터가 필요합니다");
      }
      const result = restoreKoreanText(text);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              original: result.original,
              restored: result.restored,
              encoding: result.encoding,
              confidence: Math.round(result.confidence * 100) + "%",
            }, null, 2),
          },
        ],
      };
    }
    case "detect_encoding": {
      const text = args.text as string;
      if (!text) {
        throw new Error("text 파라미터가 필요합니다");
      }
      const result = detectEncoding(text);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              encoding: result.encoding,
              confidence: Math.round(result.confidence * 100) + "%",
            }, null, 2),
          },
        ],
      };
    }
    case "get_encoding_info": {
      const encodingName = args.encoding_name as string;
      if (!encodingName) {
        throw new Error("encoding_name 파라미터가 필요합니다");
      }
      const info = getEncodingInfo(encodingName);
      if (!info) {
        return {
          content: [
            {
              type: "text",
              text: `인코딩 "${encodingName}"에 대한 정보를 찾을 수 없습니다. 지원되는 인코딩: UTF-8, EUC-KR, CP949, ISO-8859-1`,
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(info, null, 2),
          },
        ],
      };
    }
    default:
      throw new Error(`Unknown tool: ${toolName}`);
  }
}

// Process MCP request
function processRequest(request: McpRequest, clientProtocolVersion?: string): McpResponse {
  const response: McpResponse = {
    jsonrpc: "2.0",
    id: request.id,
  };

  try {
    switch (request.method) {
      case "initialize": {
        const params = request.params as { protocolVersion?: string } | undefined;
        const requestedVersion = params?.protocolVersion || clientProtocolVersion;
        
        if (requestedVersion && !SUPPORTED_PROTOCOL_VERSIONS.includes(requestedVersion)) {
          throw new Error(`Unsupported protocol version: ${requestedVersion}. Supported: ${SUPPORTED_PROTOCOL_VERSIONS.join(", ")}`);
        }
        
        response.result = {
          protocolVersion: requestedVersion || SUPPORTED_PROTOCOL_VERSIONS[0],
          capabilities: {
            tools: {},
          },
          serverInfo,
        };
        break;
      }

      case "initialized":
        response.result = {};
        break;

      case "tools/list":
        response.result = {
          tools,
        };
        break;

      case "tools/call": {
        const params = request.params as { name: string; arguments?: Record<string, unknown> };
        if (!params?.name) {
          throw new Error("Tool name is required");
        }
        const tool = tools.find(t => t.name === params.name);
        if (!tool) {
          throw new Error(`Unknown tool: ${params.name}`);
        }
        response.result = handleToolCall(params.name, params.arguments || {});
        break;
      }

      case "ping":
        response.result = {};
        break;

      default:
        response.error = {
          code: -32601,
          message: `Method not found: ${request.method}`,
        };
    }
  } catch (error) {
    response.error = {
      code: -32000,
      message: error instanceof Error ? error.message : "Unknown error",
    };
  }

  return response;
}

// Send SSE message to a specific connection
function sendSseMessage(res: Response, event: string, data: unknown): void {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

// Handle SSE endpoint (GET /sse)
export function handleSseEndpoint(req: Request, res: Response): void {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept");

  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  // Set SSE headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  // Generate session ID
  const sessionId = randomUUID();
  sseConnections.set(sessionId, res);

  // Send endpoint event with message URL
  const messageEndpoint = `/messages?sessionId=${sessionId}`;
  sendSseMessage(res, "endpoint", messageEndpoint);

  // Keep-alive
  const keepAlive = setInterval(() => {
    res.write(`: keep-alive\n\n`);
  }, 15000);

  // Cleanup on close
  req.on("close", () => {
    clearInterval(keepAlive);
    sseConnections.delete(sessionId);
  });
}

// Handle messages endpoint (POST /messages)
export function handleMessagesEndpoint(req: Request, res: Response): void {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept");

  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  const sessionId = req.query.sessionId as string;
  const sseConnection = sessionId ? sseConnections.get(sessionId) : null;

  const body = req.body as McpRequest;

  if (!body || !body.jsonrpc || body.jsonrpc !== "2.0") {
    res.status(400).json({
      jsonrpc: "2.0",
      error: {
        code: -32600,
        message: "Invalid JSON-RPC request",
      },
    });
    return;
  }

  // Notification (no id) - return 202 Accepted
  if (body.id === undefined) {
    processRequest(body);
    res.status(202).end();
    return;
  }

  const response = processRequest(body);

  // If SSE connection exists, also send via SSE
  if (sseConnection) {
    sendSseMessage(sseConnection, "message", response);
  }

  res.json(response);
}

// Legacy MCP endpoint for backward compatibility
export function handleMcpRequest(req: Request, res: Response): void {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept, MCP-Protocol-Version");

  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  const accept = req.headers.accept || "";
  const wantsSSE = accept.includes("text/event-stream");

  // Handle GET requests - redirect to /sse or provide info
  if (req.method === "GET") {
    if (wantsSSE) {
      // Redirect to /sse endpoint
      res.redirect(307, "/sse");
      return;
    }
    
    // Return server info
    res.json({
      name: serverInfo.name,
      version: serverInfo.version,
      description: serverInfo.description,
      endpoints: {
        sse: "/sse",
        messages: "/messages",
      },
      supportedProtocolVersions: SUPPORTED_PROTOCOL_VERSIONS,
    });
    return;
  }

  // Handle POST requests (JSON-RPC)
  if (req.method === "POST") {
    const body = req.body as McpRequest;
    
    if (!body || !body.jsonrpc || body.jsonrpc !== "2.0") {
      res.status(400).json({
        jsonrpc: "2.0",
        error: {
          code: -32600,
          message: "Invalid JSON-RPC request",
        },
      });
      return;
    }

    if (body.id === undefined) {
      processRequest(body);
      res.status(202).end();
      return;
    }

    const response = processRequest(body);
    
    if (wantsSSE) {
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.write(`data: ${JSON.stringify(response)}\n\n`);
      res.end();
    } else {
      res.json(response);
    }
    return;
  }

  res.status(405).send("Method Not Allowed");
}
