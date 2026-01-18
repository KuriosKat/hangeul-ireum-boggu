# 깨진 한글 복구기 - Korean Text Restorer

## Overview

A web application and MCP (Model Context Protocol) server that restores corrupted Korean text caused by encoding issues. The tool handles various encoding problems including EUC-KR, CP949, ISO-8859-1, and UTF-8 misinterpretations. Users can input garbled Korean text and receive the correctly decoded original text.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Routing**: Wouter (lightweight React router)
- **State Management**: TanStack React Query for server state and data fetching
- **UI Components**: shadcn/ui component library built on Radix UI primitives
- **Styling**: Tailwind CSS with custom theme configuration and CSS variables for theming
- **Build Tool**: Vite for development and production builds

### Backend Architecture
- **Runtime**: Node.js with Express 5
- **Language**: TypeScript with ES modules
- **API Design**: RESTful endpoints with JSON responses
- **Validation**: Zod schemas for request/response validation (shared between client and server)

### Core Features
1. **Text Restoration API** (`POST /api/restore`): Accepts corrupted Korean text and returns restored text with encoding detection and confidence score
2. **MCP Server** (`/mcp`): Implements Model Context Protocol (2025-03-26 Streamable HTTP) for AI tool integration with PlayMCP/KakaoMCP compatibility

### MCP Tools (3 tools)
1. `restore_korean_text` - Restores broken Korean text to original
2. `detect_encoding` - Detects the encoding of garbled text
3. `get_encoding_info` - Returns information about specific encodings (UTF-8, EUC-KR, CP949, etc.)

### MCP Protocol
- **Version**: 2025-03-26 (Streamable HTTP)
- **Endpoint**: `/mcp` (single endpoint supporting GET, POST, DELETE)
- **Transport**: Streamable HTTP (stateless, no session required)
- **Response Formats**: JSON or SSE (based on Accept header)

### Project Structure
```
├── client/          # React frontend application
│   └── src/
│       ├── components/ui/  # shadcn/ui components
│       ├── pages/          # Route components
│       ├── hooks/          # Custom React hooks
│       └── lib/            # Utilities and query client
├── server/          # Express backend
│   ├── index.ts            # Server entry point
│   ├── routes.ts           # API route definitions
│   ├── korean-restorer.ts  # Encoding restoration logic
│   ├── mcp-server.ts       # MCP protocol handler
│   └── storage.ts          # In-memory storage (unused currently)
├── shared/          # Shared code between client and server
│   └── schema.ts           # Zod schemas for API types
└── migrations/      # Drizzle database migrations (if needed)
```

### Build System
- Development: Vite dev server with HMR for frontend, tsx for backend
- Production: Vite builds frontend to `dist/public`, esbuild bundles server to `dist/index.cjs`
- Optimized cold start by bundling common server dependencies

## External Dependencies

### Database
- **Drizzle ORM**: Configured for PostgreSQL via `DATABASE_URL` environment variable
- **connect-pg-simple**: Session storage support (available but not actively used)
- Currently uses in-memory storage; database can be provisioned when needed

### UI Framework
- **Radix UI**: Comprehensive primitive components for accessibility
- **shadcn/ui**: Pre-built component library using Radix primitives
- **Tailwind CSS**: Utility-first CSS framework with custom design tokens

### Development Tools
- **Replit plugins**: Runtime error overlay, cartographer, and dev banner for Replit environment
- **TypeScript**: Strict mode enabled with path aliases (`@/` for client, `@shared/` for shared)