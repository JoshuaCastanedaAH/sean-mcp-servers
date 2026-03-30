# MCP Dataverse Server

MCP server for Microsoft Dataverse operations. Provides 14 tools for managing Power Platform entities, agent records, connectors, and configuration.

## Tools

### User Pools

| Tool | Description |
|------|-------------|
| `dataverse_get_analyzer_pool` | Get Analyzer Pool users |
| `dataverse_get_maker_pool` | Get Maker Pool users |
| `dataverse_get_tester_pool` | Get Tester Pool users |

### Configuration

| Tool | Description |
|------|-------------|
| `dataverse_get_user_story_scheduling_config` | Get user story scheduling config |
| `dataverse_get_build_scheduling_config` | Get build scheduling config |
| `dataverse_get_connection_references` | Get solution connection references |

### Custom Connectors

| Tool | Description |
|------|-------------|
| `dataverse_get_custom_connectors` | List all custom connectors |
| `dataverse_get_custom_connector` | Get connector details |

### Agent Records

| Tool | Description |
|------|-------------|
| `dataverse_get_agent_record` | Get agent by user story ID or search |
| `dataverse_create_agent_record` | Create an agent record |
| `dataverse_update_agent_record` | Update an agent record |
| `dataverse_delete_agent_record` | Delete an agent record |

### Document Locations

| Tool | Description |
|------|-------------|
| `dataverse_get_agent_document_location` | Get SharePoint document location |
| `dataverse_create_document_location` | Create document location for an agent |

## Authentication

Uses client credentials (application permissions) via MSAL.

| Env Var | Required | Description |
|---------|----------|-------------|
| `DATAVERSE_CLIENT_ID` | Yes | Azure AD app client ID |
| `DATAVERSE_CLIENT_SECRET` | Yes | Client secret |
| `DATAVERSE_TENANT_ID` | Yes | Azure AD tenant ID |
| `DATAVERSE_ENVIRONMENT_URL` | Yes | e.g. `https://myorg.crm.dynamics.com` |
| `AISTUDIO_CONFIGURATION_ID` | No | AI Studio config record ID |
| `AISTUDIO_CONNECTION_REFERENCES_SOLUTION_ID` | No | Solution ID for connection refs |

## Setup

```bash
npm install && npm run build
```

### MCP config

```json
{
  "mcpServers": {
    "dataverse": {
      "command": "node",
      "args": ["./servers/dataverse/dist/index.js"],
      "env": {
        "DATAVERSE_CLIENT_ID": "your-client-id",
        "DATAVERSE_CLIENT_SECRET": "your-secret",
        "DATAVERSE_TENANT_ID": "your-tenant-id",
        "DATAVERSE_ENVIRONMENT_URL": "https://myorg.crm.dynamics.com"
      }
    }
  }
}
```
