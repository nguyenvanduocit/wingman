# ChatGPT Apps SDK

Build custom apps that integrate directly into ChatGPT's UI.

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                      ChatGPT                            │
│  ┌───────────────────────────────────────────────────┐  │
│  │  Sandboxed iframe (your widget)                   │  │
│  │  - Accesses window.openai                         │  │
│  │  - Renders your UI                                │  │
│  └───────────────────────────────────────────────────┘  │
│                          ↕                              │
│              window.openai bridge                       │
└────────────────────────────────────────────────────────┘
                           ↕
┌─────────────────────────────────────────────────────────┐
│                   Your MCP Server                       │
│  - Defines tools (functions model can call)             │
│  - Returns structured data                              │
│  - Serves widget HTML                                   │
└─────────────────────────────────────────────────────────┘
```

## Quick Start

### 1. Install Dependencies

```bash
bun add @modelcontextprotocol/sdk zod
```

### 2. Create Widget (HTML Component)

```html
<!-- public/widget.html -->
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: system-ui; padding: 16px; max-width: 360px; }
  </style>
</head>
<body>
  <div id="app"></div>
  <script type="module">
    // Access data from tool response
    const { toolOutput, theme, locale } = window.openai;

    // Render based on toolOutput
    document.getElementById('app').innerHTML = `
      <h2>${toolOutput.title}</h2>
      <p>${toolOutput.content}</p>
    `;

    // Call another tool from widget
    async function handleAction() {
      const result = await window.openai.callTool('my_tool', { arg: 'value' });
      console.log(result);
    }
  </script>
</body>
</html>
```

### 3. Create MCP Server

```typescript
// server.ts
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { z } from 'zod';

const server = new McpServer({ name: 'my-app', version: '1.0.0' });

// Register widget as a resource
server.resource(
  'widget',
  'widget://main',
  { mimeType: 'text/html+skybridge' },
  async () => ({
    contents: [{
      uri: 'widget://main',
      mimeType: 'text/html+skybridge',
      text: await Bun.file('./public/widget.html').text()
    }]
  })
);

// Define a tool
server.tool(
  'get_data',
  { query: z.string() },
  async ({ query }) => {
    const data = await fetchData(query);
    return {
      structuredContent: { items: data },  // Goes to model + widget
      content: [{ type: 'text', text: `Found ${data.length} items` }],
      _meta: {
        'openai/outputTemplate': 'widget://main'
      }
    };
  }
);

// Start server
Bun.serve({
  port: 8787,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/mcp') {
      const transport = new SSEServerTransport('/mcp', res);
      await server.connect(transport);
    }
    return new Response('Not found', { status: 404 });
  }
});
```

### 4. Test & Deploy

```bash
# Test locally with MCP Inspector
npx @modelcontextprotocol/inspector@latest http://localhost:8787/mcp

# Expose via ngrok for ChatGPT
ngrok http 8787
```

Add to ChatGPT:
1. Settings → Apps & Connectors → Enable developer mode
2. Create connector with your ngrok URL + `/mcp`
3. Add connector to conversation

---

## window.openai API

The bridge between your widget and ChatGPT.

### Properties (Read-only)

| Property | Type | Description |
|----------|------|-------------|
| `theme` | `'light' \| 'dark'` | Current ChatGPT theme |
| `locale` | `string` | User's locale (BCP 47) |
| `maxHeight` | `number` | Container height constraint |
| `displayMode` | `'inline' \| 'pip' \| 'fullscreen'` | Current display mode |
| `toolInput` | `object` | Arguments passed to the tool |
| `toolOutput` | `object` | `structuredContent` from tool response |
| `toolResponseMetadata` | `object` | `_meta` from tool response |
| `widgetState` | `object` | Persisted widget state |

### Methods

```typescript
// Call another MCP tool
const result = await window.openai.callTool('tool_name', { arg: 'value' });

// Send a follow-up message in conversation
window.openai.sendFollowUpMessage({ prompt: 'User wants to...' });

// Request display mode change
window.openai.requestDisplayMode({ mode: 'fullscreen' });

// Persist state across sessions (< 4k tokens)
window.openai.setWidgetState({ key: 'value' });

// Close the widget
window.openai.requestClose();

// Open external link
window.openai.openExternal({ href: 'https://example.com' });
```

### React Hook Pattern

```typescript
import { useState, useEffect } from 'react';

function useOpenAiGlobal<T>(key: keyof typeof window.openai): T {
  const [value, setValue] = useState<T>(window.openai[key] as T);

  useEffect(() => {
    const handler = (e: CustomEvent) => {
      if (e.detail.key === key) setValue(e.detail.value);
    };
    window.addEventListener('openai:set_globals', handler as EventListener);
    return () => window.removeEventListener('openai:set_globals', handler as EventListener);
  }, [key]);

  return value;
}

// Usage
function MyComponent() {
  const theme = useOpenAiGlobal<'light' | 'dark'>('theme');
  const output = useOpenAiGlobal<MyDataType>('toolOutput');
  // ...
}
```

---

## Tool Definition

### Tool _meta Fields

```typescript
server.tool('my_tool', schema, async (args) => {
  return {
    structuredContent: { /* data for model + widget */ },
    content: [{ type: 'text', text: 'Response text' }],
    _meta: {
      // Required: Link to widget template
      'openai/outputTemplate': 'widget://main',

      // Optional: Allow widget to call this tool
      'openai/widgetAccessible': true,

      // Optional: Hide from model (widget-only)
      'openai/visibility': 'private',

      // Optional: Loading states
      'openai/toolInvocation/invoking': 'Loading...', // max 64 chars
      'openai/toolInvocation/invoked': 'Done',        // max 64 chars
    }
  };
});
```

### Tool Annotations (Hints)

```typescript
{
  // Skip confirmation for read-only operations
  readOnlyHint: true,

  // Prompt explicit approval for destructive actions
  destructiveHint: true,

  // Alert user when accessing external data
  openWorldHint: true,
}
```

---

## Resource Definition

### Resource _meta Fields

```typescript
server.resource('widget', 'widget://main', {
  mimeType: 'text/html+skybridge',
  _meta: {
    // Description for model
    'openai/widgetDescription': 'Interactive data viewer',

    // Render with border
    'openai/widgetPrefersBorder': true,

    // CSP rules
    'openai/widgetCSP': {
      connect_domains: ['api.example.com'],
      resource_domains: ['cdn.example.com']
    },

    // Custom domain (defaults to sandbox)
    'openai/widgetDomain': 'https://my-app.example.com'
  }
}, handler);
```

---

## Tool Response Structure

```typescript
{
  // Visible to model AND widget (keep concise)
  structuredContent: {
    items: [...],
    total: 42
  },

  // Text response for model
  content: [
    { type: 'text', text: 'Found 42 items matching your query.' }
  ],

  // Widget-only data (hidden from model)
  // Use for large payloads, sensitive data
  _meta: {
    rawData: [...],  // Large dataset
    apiKey: '...',   // NEVER do this - security risk
  }
}
```

---

## Client Hints (from ChatGPT)

Available in tool calls via `_meta`:

| Field | Type | Description |
|-------|------|-------------|
| `openai/locale` | `string` | BCP 47 locale |
| `openai/userAgent` | `string` | User agent hint |
| `openai/userLocation` | `object` | Coarse location (advisory only) |
| `openai/subject` | `string` | Anonymized user ID for rate limiting |

**Warning:** Never use these for authorization - they're advisory only.

---

## Display Modes

| Mode | Description |
|------|-------------|
| `inline` | Default embedded view |
| `pip` | Picture-in-picture (floating) |
| `fullscreen` | Full viewport |

```typescript
// Request fullscreen for maps/editors
window.openai.requestDisplayMode({ mode: 'fullscreen' });
```

Note: On mobile, `pip` may be coerced to `fullscreen`.

---

## Security Best Practices

1. **Never embed secrets** in `structuredContent`, `content`, or client-visible `_meta`
2. **Enforce auth server-side** - don't trust client hints
3. **Design idempotent handlers** - model may retry calls
4. **Define CSP rules** - allowlist only necessary domains
5. **Use destructiveHint** for data-modifying operations

---

## Project Structure

```
my-chatgpt-app/
├── public/
│   └── widget.html        # Or React build output
├── src/
│   ├── server.ts          # MCP server
│   └── components/        # Widget React components
├── package.json
└── tsconfig.json
```

### Build with esbuild (React)

```json
{
  "scripts": {
    "build:widget": "esbuild src/widget.tsx --bundle --format=esm --outfile=public/widget.js",
    "start": "bun run src/server.ts"
  }
}
```

---

## Deployment

1. **Development**: Local server + ngrok tunnel
2. **Production**: Deploy to HTTPS host (Cloudflare Workers, Fly.io, Vercel, etc.)

ChatGPT requires HTTPS for production connections.
