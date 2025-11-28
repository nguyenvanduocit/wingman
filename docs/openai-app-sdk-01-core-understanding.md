# OpenAI Apps SDK - Core Understanding

**Research Date**: 2025-10-08
**Status**: Completed
**Parent Index**: [[openai-app-sdk-research]]

---

## Executive Summary

OpenAI Apps SDK is a preview framework built on the open-source Model Context Protocol (MCP) that enables developers to create interactive applications within ChatGPT. The SDK leverages MCP's standardized approach to connect AI models with external tools, data sources, and custom user interfaces, reaching 800M+ ChatGPT users.

**Key Insight**: MCP serves as the backbone synchronizing server, model, and UI, allowing ChatGPT to reason about custom apps the same way it handles built-in tools.

---

## 1. SDK Architecture Overview

### High-Level Architecture

```
┌─────────────────────┐
│   ChatGPT Client    │
│  (800M+ Users)      │
└──────────┬──────────┘
           │ MCP Protocol (JSON-RPC 2.0)
           │
┌──────────▼──────────┐
│    MCP Server       │
│  (Your Backend)     │
│                     │
│  ┌───────────────┐  │
│  │ List Tools    │  │
│  ├───────────────┤  │
│  │ Call Tools    │  │
│  ├───────────────┤  │
│  │ Return Widgets│  │
│  └───────────────┘  │
└─────────────────────┘
           │
           ▼
┌─────────────────────┐
│  External Services  │
│  - Database         │
│  - APIs             │
│  - Business Logic   │
└─────────────────────┘
```

### Component Breakdown

**1. ChatGPT Client (Host)**
- User-facing interface where apps are discovered and used
- Handles user authentication and conversation context
- Renders widgets returned by MCP servers
- Currently in Developer Mode (preview)

**2. MCP Server (Your App)**
- Implements three core capabilities:
  - **List Tools**: Advertises available tools with JSON Schema contracts
  - **Call Tools**: Executes tool requests from the model
  - **Return Widgets**: Provides UI components for inline rendering
- Connects to backend services and business logic
- Handles authentication, state persistence, and data access

**3. Model Context Protocol (MCP)**
- Open standard introduced by Anthropic (Nov 2024)
- Adopted by OpenAI (March 2025) across products
- Uses JSON-RPC 2.0 for message communication
- Provides standardized wire format, authentication, and metadata

---

## 2. Model Context Protocol (MCP) Deep Dive

### Protocol Fundamentals

**Communication Protocol**: JSON-RPC 2.0
**Actor Model**: Hosts ↔ Clients ↔ Servers
**Connection Type**: Stateful with capability negotiation
**Inspiration**: Language Server Protocol (LSP)

### Three Main Feature Types

#### Resources
- Provide context and data to the model
- Can be static or dynamic content
- Examples: knowledge bases, data sources, file systems

#### Prompts
- Templated messages and workflows
- Reusable conversation patterns
- Guided interaction flows

#### Tools (Primary Focus for Apps SDK)
- Executable functions the model can invoke
- Defined with JSON Schema for inputs/outputs
- Can return structured data + widgets

### Core Protocol Features

```json
{
  "capabilities": {
    "resources": {
      "subscribe": true,
      "list": true
    },
    "tools": {
      "list": true,
      "call": true
    },
    "prompts": {
      "list": true,
      "get": true
    }
  }
}
```

**Additional Utilities**:
- Configuration management
- Progress tracking
- Request cancellation
- Error reporting & logging
- Session management

### Security Model

**User Consent & Control**:
- Explicit authorization required for data access
- User approval needed for tool execution
- Controlled LLM sampling
- OAuth 2.1 support with dynamic client registration

---

## 3. Transport Mechanisms

### Major Evolution: SSE → Streamable HTTP

**Timeline**: MCP Specification 2025-03-26 introduced Streamable HTTP as preferred transport

### Available Transports

#### 1. stdio (Local Development)

**Use Case**: Local testing, Claude Desktop integration

**Characteristics**:
- Client launches server as subprocess
- Communication via stdin/stdout
- Messages delimited by newlines
- UTF-8 encoded JSON-RPC messages
- Server logs to stderr (doesn't interfere with communication)

**Message Flow**:
```
Client → Server: JSON-RPC request via stdin
Server → Client: JSON-RPC response via stdout
Server → stderr: Logs (optional)
```

#### 2. Streamable HTTP (Production - Recommended)

**Use Case**: Remote MCP servers, production deployments

**Evolution from HTTP+SSE**:
- **Old**: Separate endpoints (GET /mcp for SSE, POST /messages for requests)
- **New**: Single endpoint (/messages) for all communication

**How It Works**:

```http
POST /messages HTTP/1.1
Content-Type: application/json
Accept: application/json, text/event-stream

{
  "jsonrpc": "2.0",
  "method": "tools/call",
  "params": {...}
}
```

**Server Response Options**:

Option A - Single Response:
```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "jsonrpc": "2.0",
  "result": {...}
}
```

Option B - Streaming Response (SSE):
```http
HTTP/1.1 200 OK
Content-Type: text/event-stream

data: {"jsonrpc":"2.0","result":{...}}

data: {"jsonrpc":"2.0","method":"notifications/progress","params":{...}}
```

**Security Requirements**:
- Validate `Origin` header
- Bind to localhost for local servers
- Implement authentication (OAuth 2.1)
- Use HTTPS in production

**Session Management**:
- Optional session ID tracking
- Unique session identifiers
- Explicit termination support
- Connection resumability

### Comparison: Streamable HTTP vs HTTP+SSE

| Aspect | HTTP+SSE (Deprecated) | Streamable HTTP (Current) |
|--------|----------------------|---------------------------|
| Endpoints | 2 (GET /mcp + POST /messages) | 1 (POST /messages) |
| Complexity | Higher | Lower |
| Infrastructure | Requires SSE support | Plain HTTP compatible |
| Streaming | Always via SSE | Optional SSE |
| Implementation | More complex | Simplified |

**Benefits of Streamable HTTP**:
1. Single endpoint simplifies deployment
2. Works with standard HTTP infrastructure
3. Server decides streaming vs single response
4. Better middleware compatibility
5. Easier to implement basic MCP servers

---

## 4. Three Core Capabilities (Apps SDK Specific)

### 1. List Tools

**Purpose**: Advertise available tools to ChatGPT

**Implementation**:
```json
{
  "jsonrpc": "2.0",
  "method": "tools/list",
  "result": {
    "tools": [
      {
        "name": "get_order_analytics",
        "description": "Retrieve order analytics for a date range",
        "inputSchema": {
          "type": "object",
          "properties": {
            "shop_id": {"type": "string"},
            "start_date": {"type": "string", "format": "date"},
            "end_date": {"type": "string", "format": "date"}
          },
          "required": ["shop_id", "start_date", "end_date"]
        }
      }
    ]
  }
}
```

**Requirements**:
- JSON Schema for input contracts
- JSON Schema for output contracts (optional but recommended)
- Tool descriptions (used by model for reasoning)
- Optional metadata for UI rendering hints

### 2. Call Tools

**Purpose**: Execute tool requests from the model

**Flow**:
1. Model analyzes user intent
2. Selects appropriate tool
3. Generates arguments matching JSON Schema
4. Sends `call_tool` request to server
5. Server executes business logic
6. Returns structured results

**Example Request**:
```json
{
  "jsonrpc": "2.0",
  "method": "tools/call",
  "params": {
    "name": "get_order_analytics",
    "arguments": {
      "shop_id": "12345",
      "start_date": "2025-01-01",
      "end_date": "2025-01-31"
    }
  }
}
```

### 3. Return Widgets

**Purpose**: Provide rich UI components for inline rendering in ChatGPT

**Widget Architecture**:
- Components bundled as standalone HTML/JS/CSS
- Versioned asset bundles
- Automatic build system for widget discovery
- Rendered inline in ChatGPT conversation

**Example Response with Widget**:
```json
{
  "jsonrpc": "2.0",
  "result": {
    "content": [
      {
        "type": "text",
        "text": "Here are your analytics for January 2025"
      },
      {
        "type": "resource",
        "resource": {
          "uri": "widget://analytics-chart",
          "mimeType": "text/html",
          "text": "<html>...</html>"
        }
      }
    ]
  }
}
```

**Widget Technologies**:
- Frontend: TypeScript, React, Tailwind CSS
- Build: Vite
- Packaging: Standalone bundles (no external dependencies)

---

## 5. Development Workflow

### Development Stages (Plan → Build → Deploy)

#### Phase 1: Plan
- Research use cases
- Define tools and their capabilities
- Design component interfaces
- Map user flows

#### Phase 2: Build
1. **Set up MCP server**
   - Choose stack (Node.js/TypeScript or Python)
   - Install SDK (`@modelcontextprotocol/sdk` or `mcp` for Python)
   - Configure transport (stdio for local, Streamable HTTP for remote)

2. **Create custom UX**
   - Build widgets with React/TypeScript
   - Use Vite for bundling
   - Follow ChatGPT-native design patterns

3. **Authenticate users**
   - Implement OAuth 2.1 flows
   - Handle token management
   - Secure protected resources

4. **Persist state**
   - Session management
   - User preferences
   - Conversation context

#### Phase 3: Deploy
- Deploy MCP server to hosting platform
- Connect to ChatGPT (Developer Mode currently)
- Conduct testing with real users
- Monitor and iterate

### Tech Stack Options

**Node.js Stack**:
- TypeScript SDK: `@modelcontextprotocol/sdk`
- Runtime: Node.js 18+
- Package Manager: pnpm (recommended) or bun
- Framework: Express, Fastify, or standalone

**Python Stack**:
- SDK: `mcp` package
- Runtime: Python 3.10+
- Framework: FastAPI + Uvicorn (recommended)
- Async support via `asyncio`

### Local Development & Testing

**Tools**:
- **MCP Inspector**: Debug tool for local testing
- **ngrok**: Expose local server for ChatGPT testing
- **Developer Mode**: Test apps before submission

**Example Development Setup**:
```bash
# Node.js example
pnpm install
pnpm build
pnpm dev

# Python example
python -m venv venv
source venv/bin/activate
pip install mcp fastapi uvicorn
python server.py
```

---

## 6. Example Implementations Analysis

### Pizzaz Server (Node.js + Python)

**Description**: Pizza-inspired collection of tools and components

**Tech Stack**:
- Frontend: TypeScript, React, Tailwind CSS, Vite
- Backend: Dual implementations (Node.js SDK, Python SDK)
- Transport: Both stdio and Streamable HTTP

**Patterns Demonstrated**:
- Tool listing and calling
- Widget generation and bundling
- Versioned asset management
- Cross-language compatibility

### Solar System Server (Python)

**Description**: 3D solar system viewer widget

**Tech Stack**:
- Backend: Python MCP SDK
- Frontend: React with 3D visualization
- Widget: Standalone HTML bundle

**Patterns Demonstrated**:
- Complex widget rendering
- Data visualization in ChatGPT
- Resource embedding
- Interactive components

### Common Patterns Across Examples

1. **Build Scripts**:
   - Automatic widget discovery
   - Asset bundling with versioning
   - Generated metadata for widget registry

2. **Project Structure**:
   ```
   /src              # Widget sources
   /assets           # Generated bundles
   /server           # MCP server implementation
   /build            # Build scripts
   ```

3. **Widget Development**:
   - React components in TypeScript
   - Tailwind for styling
   - Vite for bundling
   - No external runtime dependencies

---

## 7. Authentication & Authorization

### OAuth 2.1 Support

**Flows Supported**:
- Authorization Code Flow with PKCE
- Dynamic Client Registration
- Token refresh

**Protected Resource Metadata**:
- Servers can advertise protected resources
- Clients handle OAuth flow automatically
- Tokens managed by ChatGPT infrastructure

**Implementation Considerations**:
- Secure token storage
- Refresh token rotation
- Scope management
- Multi-tenant architecture support

---

## 8. Key Takeaways for TrueProfit

### Technical Feasibility

✅ **Strong Fit**:
- MCP supports MongoDB integration via tools
- OAuth 2.1 enables existing customer SSO
- Widget system perfect for analytics visualization
- Multi-tenant ready with shop_id isolation
- TypeScript/Node.js aligns with current stack

⚠️ **Considerations**:
- Preview status - expect changes
- App submission not yet open (later 2025)
- EU availability unclear
- Need to handle sensitive merchant data securely

### Architecture Alignment

**TrueProfit Current Stack**:
- Backend: Go (primary), Node.js ✅
- Frontend: Vue.js/Quasar/TypeScript → React migration for widgets
- DB: MongoDB ✅ (perfect for MCP tools)
- Deploy: AWS Lambda ✅ (Serverless compatible)

**Integration Points**:
- MongoDB queries via MCP tools (orders_{shop_id} collections)
- Shopify/TikTok Shop data aggregation
- Customer.io integration for user context
- Facebook Ads metrics in conversational interface

### Development Effort Estimate

**Minimal Viable App (MVP)**:
- 2-3 weeks for basic analytics tool
- Tools: Get order summary, revenue trends, top products
- Widgets: Simple charts using existing data structures
- Authentication: OAuth with TrueProfit existing auth

**Production-Ready App**:
- 6-8 weeks for comprehensive analytics suite
- Full feature parity with key web app features
- Advanced widgets (interactive dashboards)
- Multi-shop support, state persistence
- Security audit, compliance review

---

## 9. Next Steps & Recommendations

### Immediate Actions

1. **Clone Examples Repository**:
   ```bash
   git clone git@github.com:openai/openai-apps-sdk-examples.git
   cd openai-apps-sdk-examples
   pnpm install
   pnpm build
   ```

2. **Set Up Local MCP Server**:
   - Start with Pizzaz example
   - Modify to query TrueProfit MongoDB (read-only)
   - Test with MCP Inspector

3. **Build Proof of Concept Widget**:
   - Revenue chart for last 30 days
   - Use existing orders data structure
   - Render in ChatGPT Developer Mode

### Research Continuation

**Next Research Phase** (Section 2: Technical Capabilities):
- Deep dive into JSON Schema patterns for complex queries
- Widget design system alignment with ChatGPT UI
- MongoDB query optimization for conversational flow
- Error handling and user feedback patterns

**Critical Questions to Answer**:
1. How to handle rate limiting for 800M potential users?
2. Can we stream real-time data updates to widgets?
3. What's the optimal caching strategy for shop data?
4. How to maintain conversation context across sessions?

---

## 10. References

### Official Documentation
- [OpenAI Apps SDK](https://developers.openai.com/apps-sdk/)
- [MCP Specification 2025-03-26](https://modelcontextprotocol.io/specification/2025-03-26)
- [OpenAI MCP Concepts](https://developers.openai.com/apps-sdk/concepts/mcp-server)

### Code Examples
- [openai-apps-sdk-examples](https://github.com/openai/openai-apps-sdk-examples)

### Related Standards
- [JSON-RPC 2.0](https://www.jsonrpc.org/specification)
- [OAuth 2.1](https://oauth.net/2.1/)
- [JSON Schema](https://json-schema.org/)

### Articles & Analysis
- "MCP Deprecated SSE and Went with Streamable HTTP" - fka.dev
- "MCP Server and Client with SSE & The New Streamable HTTP" - Level Up Coding
- VentureBeat: MCP March 2025 Update Analysis

---

**Document Status**: ✅ Complete
**Last Updated**: 2025-10-08
**Next Research**: [[openai-app-sdk-02-technical-capabilities]] (pending)
