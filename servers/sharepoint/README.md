# MCP SharePoint Server

MCP server for SharePoint, OneDrive, and attachment operations via the Graph API. Provides 12 tools.

## Tools

### SharePoint & OneDrive

| Tool | Description |
|------|-------------|
| `sharepoint_list_sites` | List accessible SharePoint sites |
| `sharepoint_list_drives` | List document libraries in a site |
| `sharepoint_list_files` | List files and folders in a drive |
| `sharepoint_download_file` | Download file content |
| `sharepoint_upload_file` | Upload a file |
| `sharepoint_search_files` | Search files in a drive |
| `sharepoint_get_file_info` | Get file metadata |
| `sharepoint_create_folder` | Create a folder |
| `sharepoint_share_file` | Create a sharing link |

### Attachments

| Tool | Description |
|------|-------------|
| `download_attachment` | Download from any attachment URL |
| `list_conversation_attachments` | List files shared in Teams chats |
| `list_workitem_attachments` | List attachments on a DevOps work item |

## Authentication

| Env Var | Required | Description |
|---------|----------|-------------|
| `GRAPH_ACCESS_TOKEN` | Yes | Microsoft Graph API access token |
| `GRAPH_REFRESH_TOKEN` | No | Refresh token for auto-renewal |
| `GRAPH_CLIENT_ID` | No* | Azure AD app client ID |
| `GRAPH_TENANT_ID` | No* | Azure AD tenant ID |
| `DEVOPS_ORG_URL` | No** | Azure DevOps org URL |
| `DEVOPS_PAT` | No** | Azure DevOps PAT |

\* Required if using refresh token.
\** Required for `list_workitem_attachments` and DevOps attachment downloads.

**Required Graph permissions:** Sites.Read.All, Files.ReadWrite.All

## Setup

```bash
npm install && npm run build
```

### MCP config

```json
{
  "mcpServers": {
    "sharepoint": {
      "command": "node",
      "args": ["./servers/sharepoint/dist/index.js"],
      "env": {
        "GRAPH_ACCESS_TOKEN": "your-token",
        "DEVOPS_ORG_URL": "https://dev.azure.com/myorg",
        "DEVOPS_PAT": "your-pat"
      }
    }
  }
}
```
