# Sean MCP Servers

A Claude Code plugin marketplace with standalone [MCP](https://modelcontextprotocol.io) servers for Microsoft 365, Azure DevOps, Dataverse, and Qdrant. Each plugin includes MCP tools + skills that teach Claude how to use them effectively.

**99 tools across 6 plugins, 9 skills included.**

## Install as a Marketplace

Add this repo as a Claude Code plugin marketplace:

```bash
claude plugins marketplace add https://github.com/JoshuaCastanedaAH/sean-mcp-servers.git
```

Then install individual plugins:

```bash
claude plugins install microsoft-teams
claude plugins install azure-devops
# etc.
```

## Plugins

| Plugin | Tools | Skills | Description |
|--------|-------|--------|-------------|
| [**microsoft-teams**](plugins/microsoft-teams/) | 21 | 1 | Teams — chats, channels, meetings, polls, presence |
| [**microsoft-outlook**](plugins/microsoft-outlook/) | 15 | 1 | Outlook — send, read, search, drafts, folders |
| [**microsoft-sharepoint**](plugins/microsoft-sharepoint/) | 12 | 1 | SharePoint & OneDrive — files, sites, attachments |
| [**azure-devops**](plugins/azure-devops/) | 35 | 4 | DevOps — work items, repos, PRs, pipelines, wikis |
| [**microsoft-dataverse**](plugins/microsoft-dataverse/) | 14 | 1 | Dataverse — entities, agents, connectors |
| [**qdrant-memory**](plugins/qdrant-memory/) | 2 | 1 | Qdrant vector memory — semantic store and search |

## What's in Each Plugin

Each plugin is a self-contained Claude Code plugin with:

```
plugins/<name>/
  .claude-plugin/plugin.json    # Plugin metadata
  .mcp.json                     # MCP server configuration
  skills/<name>/SKILL.md        # Skills teaching Claude how to use the tools
  server/                       # MCP server source (TypeScript)
    src/index.ts                # Server entry point + tool definitions
    src/auth.ts                 # Authentication helpers
    package.json
    tsconfig.json
  README.md                     # Server documentation
```

**Skills** are what set these apart from raw MCP servers — they include best practices, workflows, common patterns, and domain knowledge so Claude knows *when* and *how* to use each tool effectively.

## Manual Setup (without marketplace)

If you prefer to use individual servers without the plugin system:

### 1. Build a server

```bash
cd plugins/microsoft-teams/server
npm install
npm run build
```

### 2. Add to `.mcp.json`

```json
{
  "mcpServers": {
    "teams": {
      "command": "node",
      "args": ["/path/to/plugins/microsoft-teams/server/dist/index.js"],
      "env": {
        "GRAPH_ACCESS_TOKEN": "your-token",
        "GRAPH_REFRESH_TOKEN": "your-refresh-token",
        "GRAPH_CLIENT_ID": "your-client-id",
        "GRAPH_TENANT_ID": "your-tenant-id"
      }
    }
  }
}
```

### 3. Or use Claude Code CLI

```bash
claude mcp add teams node /path/to/plugins/microsoft-teams/server/dist/index.js \
  -e GRAPH_ACCESS_TOKEN=your-token
```

## Authentication

Each server uses environment variables for auth. No interactive login flows.

### Microsoft Graph API (Teams, Outlook, SharePoint)

| Env Var | Required | Description |
|---------|----------|-------------|
| `GRAPH_ACCESS_TOKEN` | Yes | OAuth 2.0 access token with Graph API scopes |
| `GRAPH_REFRESH_TOKEN` | No | Refresh token for automatic token renewal |
| `GRAPH_CLIENT_ID` | No* | Azure AD app registration client ID |
| `GRAPH_TENANT_ID` | No* | Azure AD tenant ID |

\* Required if using `GRAPH_REFRESH_TOKEN`.

**Required Graph API permissions:**
- **Teams:** Chat.ReadWrite, Team.ReadBasic.All, Channel.ReadBasic.All, ChannelMessage.Send, Calendars.ReadWrite, User.Read.All, Presence.Read.All, Files.ReadWrite.All
- **Outlook:** Mail.ReadWrite, Mail.Send
- **SharePoint:** Sites.Read.All, Files.ReadWrite.All

### Azure DevOps

| Env Var | Required | Description |
|---------|----------|-------------|
| `DEVOPS_PAT` | Yes | Personal Access Token |
| `DEVOPS_ORG_URL` | Yes | Organization URL (e.g. `https://dev.azure.com/myorg`) |

### Dataverse

| Env Var | Required | Description |
|---------|----------|-------------|
| `DATAVERSE_CLIENT_ID` | Yes | Azure AD app client ID |
| `DATAVERSE_CLIENT_SECRET` | Yes | Client secret |
| `DATAVERSE_TENANT_ID` | Yes | Azure AD tenant ID |
| `DATAVERSE_ENVIRONMENT_URL` | Yes | Environment URL (e.g. `https://myorg.crm.dynamics.com`) |

### Qdrant Memory

| Env Var | Required | Description |
|---------|----------|-------------|
| `QDRANT_URL` | No | Qdrant instance URL (default: `http://localhost:6333`) |
| `QDRANT_API_KEY` | No | Qdrant API key (if using Qdrant Cloud) |
| `EMBEDDING_API_URL` | No | Embedding endpoint (default: `http://localhost:3000/api/embeddings`) |

## Development

```bash
cd plugins/<name>/server
npm install
npm run dev    # Hot-reload with tsx
npm run build  # Compile TypeScript
npm start      # Run compiled version
```

## License

MIT
