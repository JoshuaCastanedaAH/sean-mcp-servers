# Sean MCP Servers

A collection of standalone [Model Context Protocol (MCP)](https://modelcontextprotocol.io) servers for Microsoft 365, Azure DevOps, Dataverse, and Qdrant. Built for use with [Claude Code](https://docs.anthropic.com/en/docs/claude-code), the [Claude Agent SDK](https://docs.anthropic.com/en/docs/agents), or any MCP-compatible client.

Each server runs as an independent stdio process — no shared database, no external dependencies beyond the target API.

## Servers

| Server | Tools | Description |
|--------|-------|-------------|
| [**teams**](servers/teams/) | 21 | Microsoft Teams — chats, channels, meetings, polls, presence |
| [**outlook**](servers/outlook/) | 15 | Outlook Mail — send, read, search, drafts, folders |
| [**sharepoint**](servers/sharepoint/) | 12 | SharePoint & OneDrive — files, sites, drives, attachments |
| [**devops**](servers/devops/) | 35 | Azure DevOps — work items, repos, PRs, pipelines, wikis |
| [**dataverse**](servers/dataverse/) | 14 | Dataverse — entities, agents, connectors, document locations |
| [**memory**](servers/memory/) | 2 | Qdrant vector memory — semantic store and search |

**Total: 99 tools**

## Quick Start

### 1. Install and build a server

```bash
cd servers/teams
npm install
npm run build
```

### 2. Add to your MCP config

Add to your `.mcp.json` (Claude Code), `claude_desktop_config.json` (Claude Desktop), or equivalent:

```json
{
  "mcpServers": {
    "teams": {
      "command": "node",
      "args": ["/path/to/sean-mcp-servers/servers/teams/dist/index.js"],
      "env": {
        "GRAPH_ACCESS_TOKEN": "your-token",
        "GRAPH_REFRESH_TOKEN": "your-refresh-token",
        "GRAPH_CLIENT_ID": "your-app-client-id",
        "GRAPH_TENANT_ID": "your-tenant-id"
      }
    }
  }
}
```

### 3. Use with Claude Code CLI

```bash
claude mcp add teams node /path/to/servers/teams/dist/index.js \
  -e GRAPH_ACCESS_TOKEN=your-token
```

## Authentication

Each server uses environment variables for auth. No interactive login flows — just set the env vars.

### Microsoft Graph API (Teams, Outlook, SharePoint)

These servers use delegated permissions via the Microsoft Graph API.

| Env Var | Required | Description |
|---------|----------|-------------|
| `GRAPH_ACCESS_TOKEN` | Yes | OAuth 2.0 access token with Graph API scopes |
| `GRAPH_REFRESH_TOKEN` | No | Refresh token for automatic token renewal |
| `GRAPH_CLIENT_ID` | No* | Azure AD app registration client ID |
| `GRAPH_TENANT_ID` | No* | Azure AD tenant ID |

\* Required if using `GRAPH_REFRESH_TOKEN`.

**Getting a token:** Register an app in [Azure AD](https://portal.azure.com/#blade/Microsoft_AAD_RegisteredApps/ApplicationsListBlade), grant the necessary Graph API delegated permissions, and use the OAuth 2.0 authorization code flow to obtain tokens. See [Microsoft's auth documentation](https://learn.microsoft.com/en-us/graph/auth/).

**Required Graph API permissions:**
- **Teams:** Chat.ReadWrite, Team.ReadBasic.All, Channel.ReadBasic.All, ChannelMessage.Send, Calendars.ReadWrite, User.Read.All, Presence.Read.All, Files.ReadWrite.All
- **Outlook:** Mail.ReadWrite, Mail.Send
- **SharePoint:** Sites.Read.All, Files.ReadWrite.All

### Azure DevOps

| Env Var | Required | Description |
|---------|----------|-------------|
| `DEVOPS_PAT` | Yes | Personal Access Token |
| `DEVOPS_ORG_URL` | Yes | Organization URL (e.g. `https://dev.azure.com/myorg`) |

**Getting a PAT:** Go to `https://dev.azure.com/{org}/_usersSettings/tokens` and create a token with the scopes you need (Work Items, Code, Build, Wiki, etc.).

### Dataverse

| Env Var | Required | Description |
|---------|----------|-------------|
| `DATAVERSE_CLIENT_ID` | Yes | Azure AD app client ID |
| `DATAVERSE_CLIENT_SECRET` | Yes | Client secret |
| `DATAVERSE_TENANT_ID` | Yes | Azure AD tenant ID |
| `DATAVERSE_ENVIRONMENT_URL` | Yes | Environment URL (e.g. `https://myorg.crm.dynamics.com`) |
| `AISTUDIO_CONFIGURATION_ID` | No | AI Studio configuration record ID |
| `AISTUDIO_CONNECTION_REFERENCES_SOLUTION_ID` | No | Solution ID for connection references |

Uses client credentials (application permissions) via MSAL.

### Qdrant Memory

| Env Var | Required | Description |
|---------|----------|-------------|
| `QDRANT_URL` | No | Qdrant instance URL (default: `http://localhost:6333`) |
| `QDRANT_API_KEY` | No | Qdrant API key (if using Qdrant Cloud) |
| `EMBEDDING_API_URL` | No | Embedding endpoint (default: `http://localhost:3000/api/embeddings`) |

The embedding endpoint should accept `POST { text: string }` and return `{ embedding: number[] }` (1536-dimensional). Falls back to a hash-based pseudo-embedding for development.

## Architecture

All servers follow the same pattern:

```
src/
  index.ts    — MCP server setup, tool definitions
  auth.ts     — Authentication and API client helpers
```

- **Transport:** stdio (compatible with any MCP client)
- **Framework:** `@modelcontextprotocol/sdk`
- **Validation:** Zod schemas for all tool inputs
- **TypeScript:** strict mode, ES2022, NodeNext modules

## Development

```bash
cd servers/<name>
npm install
npm run dev    # Hot-reload with tsx
npm run build  # Compile TypeScript
npm start      # Run compiled version
```

## License

MIT
