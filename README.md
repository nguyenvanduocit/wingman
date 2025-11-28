# Love Companion

> MCP server for relationship tracking widget

## Quick Start

```bash
bun install
bun start
```

Server runs on `http://localhost:4000`

## Endpoints

- **MCP SSE**: `GET /mcp`
- **MCP Messages**: `POST /mcp/messages?sessionId=...`
- **Demo UI**: `http://localhost:4000/`

## Widget

### Relationship (`relationship`)

Shows relationship status with partner info, activity timeline, and suggestions.

**Schema:**
```json
{
  "partnerId": "string (optional)"
}
```

**Response Data:**
```json
{
  "partner": {
    "name": "string",
    "avatar": "string",
    "mood": "happy|loving|neutral|sad|excited",
    "lastInteraction": "string"
  },
  "status": {
    "level": "string",
    "score": "number (0-100)",
    "trend": "improving|stable|declining"
  },
  "recentActivities": [
    { "type": "message|call|gift|date|photo", "content": "string", "time": "string" }
  ],
  "suggestions": ["string"]
}
```

## Project Structure

```
├── src/server.ts           # MCP server
├── widget/
│   ├── index.html          # Demo page
│   └── assets/
│       ├── styles.css
│       ├── app.js
│       └── widgets/
│           └── relationship.js
└── package.json
```

## Expose to Internet

```bash
ngrok http 4000
# or
cloudflared tunnel --url http://localhost:4000
```
