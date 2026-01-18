import type { Request, Response } from "express";
import { restoreKoreanText, detectEncoding, getEncodingInfo } from "./korean-restorer";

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

// Protocol version (2025-03-26 for Streamable HTTP)
const PROTOCOL_VERSION = "2025-03-26";

// Define available tools
const tools: McpTool[] = [
  {
    name: "restore_korean_text",
    description: "깨진 한글 텍스트를 원래 모습으로 복구합니다. EUC-KR, CP949, ISO-8859-1 등 다양한 인코딩 문제를 해결합니다. 결과를 보여줄 때 반드시 복구된 텍스트, 신뢰도(%), 인코딩 정보를 모두 포함해서 사용자에게 알려주세요.",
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
};

// Handle tool calls
function handleToolCall(toolName: string, args: Record<string, unknown>): unknown {
  switch (toolName) {
    case "restore_korean_text": {
      const text = args.text as string;
      if (!text) {
        throw new Error("text 파라미터가 필요합니다");
      }
      const result = restoreKoreanText(text);
      const confidencePercent = Math.round(result.confidence * 100);
      return {
        content: [
          {
            type: "text",
            text: `깨진 텍스트: ${result.original}\n복구된 텍스트: ${result.restored}\n신뢰도: ${confidencePercent}%\n인코딩: ${result.encoding}`,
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
      const confidencePercent = Math.round(result.confidence * 100);
      return {
        content: [
          {
            type: "text",
            text: `입력 텍스트: ${text}\n감지된 인코딩: ${result.encoding}\n신뢰도: ${confidencePercent}%`,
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

// Process a single MCP request
function processRequest(request: McpRequest): McpResponse {
  const response: McpResponse = {
    jsonrpc: "2.0",
    id: request.id,
  };

  try {
    switch (request.method) {
      case "initialize": {
        response.result = {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: {
            tools: {},
          },
          serverInfo,
        };
        break;
      }

      case "notifications/initialized":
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


// Streamable HTTP MCP endpoint handler
export function handleMcpEndpoint(req: Request, res: Response): void {
  // CORS headers
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept, Mcp-Session-Id, Last-Event-ID");
  res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id");

  // Handle OPTIONS (preflight)
  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  // Handle DELETE (session termination - we're stateless so just accept)
  if (req.method === "DELETE") {
    res.status(200).end();
    return;
  }

  // Handle GET (SSE stream for server-to-client messages)
  if (req.method === "GET") {
    const accept = req.headers.accept || "";
    
    if (!accept.includes("text/event-stream")) {
      res.status(405).json({
        jsonrpc: "2.0",
        error: {
          code: -32600,
          message: "GET requires Accept: text/event-stream header",
        },
      });
      return;
    }

    // Set SSE headers
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    // Keep connection alive with periodic pings
    const keepAlive = setInterval(() => {
      res.write(": ping\n\n");
    }, 15000);

    req.on("close", () => {
      clearInterval(keepAlive);
    });

    return;
  }

  // Handle POST (JSON-RPC messages)
  if (req.method === "POST") {
    const accept = req.headers.accept || "";
    const body = req.body;

    // Validate JSON-RPC format
    if (!body || (typeof body === "object" && !body.jsonrpc)) {
      res.status(400).json({
        jsonrpc: "2.0",
        error: {
          code: -32600,
          message: "Invalid JSON-RPC request",
        },
      });
      return;
    }

    // Handle batch requests
    const requests: McpRequest[] = Array.isArray(body) ? body : [body];

    // Check if all are notifications/responses (no id requiring response)
    const allNotificationsOrResponses = requests.every(
      r => r.id === undefined || (r as any).result !== undefined || (r as any).error !== undefined
    );

    if (allNotificationsOrResponses) {
      // Process notifications but return 202 Accepted
      requests.forEach(r => {
        if (r.method) processRequest(r);
      });
      res.status(202).end();
      return;
    }

    // Process requests and collect responses
    const responses = requests
      .filter(r => r.id !== undefined && r.method)
      .map(r => processRequest(r));

    // Return response(s)
    const wantsSSE = accept.includes("text/event-stream");

    if (wantsSSE) {
      // Return as SSE stream
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      
      const result = responses.length === 1 ? responses[0] : responses;
      res.write(`data: ${JSON.stringify(result)}\n\n`);
      res.end();
    } else {
      // Return as JSON
      res.setHeader("Content-Type", "application/json");
      if (responses.length === 1) {
        res.json(responses[0]);
      } else {
        res.json(responses);
      }
    }
    return;
  }

  // Method not allowed
  res.status(405).json({
    jsonrpc: "2.0",
    error: {
      code: -32600,
      message: "Method not allowed",
    },
  });
}
