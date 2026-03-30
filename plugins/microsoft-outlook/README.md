# MCP Outlook Server

MCP server for Outlook email operations via the Graph API. Provides 15 tools for email management.

## Tools

| Tool | Description |
|------|-------------|
| `outlook_list_messages` | List emails from a mailbox folder |
| `outlook_get_message` | Get a specific email with attachments |
| `outlook_send_email` | Send a new email |
| `outlook_reply` | Reply to an email (sender only) |
| `outlook_reply_all` | Reply to all recipients |
| `outlook_forward` | Forward an email |
| `outlook_create_draft` | Create a draft email |
| `outlook_update_draft` | Update an existing draft |
| `outlook_send_draft` | Send a draft email |
| `outlook_delete_message` | Move email to Deleted Items |
| `outlook_move_message` | Move email to a folder |
| `outlook_mark_read` | Mark email as read/unread |
| `outlook_list_folders` | List mail folders |
| `outlook_search_emails` | Search emails by keyword |
| `outlook_get_attachment` | Get email attachments |

## Authentication

| Env Var | Required | Description |
|---------|----------|-------------|
| `GRAPH_ACCESS_TOKEN` | Yes | Microsoft Graph API access token |
| `GRAPH_REFRESH_TOKEN` | No | Refresh token for auto-renewal |
| `GRAPH_CLIENT_ID` | No* | Azure AD app client ID |
| `GRAPH_TENANT_ID` | No* | Azure AD tenant ID |

\* Required if using refresh token.

**Required Graph permissions:** Mail.ReadWrite, Mail.Send

## Setup

```bash
npm install && npm run build
```

### MCP config

```json
{
  "mcpServers": {
    "outlook": {
      "command": "node",
      "args": ["./servers/outlook/dist/index.js"],
      "env": {
        "GRAPH_ACCESS_TOKEN": "your-token"
      }
    }
  }
}
```
