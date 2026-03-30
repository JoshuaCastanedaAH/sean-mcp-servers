# MCP Teams Server

MCP server for Microsoft Teams operations via the Graph API. Provides 21 tools for chat, channel, meeting, and user management.

## Tools

| Tool | Description |
|------|-------------|
| `teams_send_message` | Send a message to a Teams chat |
| `teams_reply_to_message` | Reply to a message in a chat thread |
| `teams_react_to_message` | Add a reaction (emoji) to a message |
| `teams_create_post` | Create a post in a Teams channel |
| `teams_list_chats` | List the user's Teams chats |
| `teams_get_chat_messages` | Get recent messages from a chat |
| `teams_send_adaptive_card` | Send an Adaptive Card to a chat |
| `teams_list_teams` | List teams the user is a member of |
| `teams_list_channels` | List channels in a team |
| `teams_create_channel` | Create a new channel |
| `teams_get_channel_info` | Get channel details and members |
| `teams_schedule_meeting` | Schedule a Teams meeting |
| `teams_list_meetings` | List upcoming meetings |
| `teams_get_meeting_details` | Get full meeting details |
| `teams_create_poll` | Create a poll via Adaptive Card |
| `teams_list_members` | List members of a chat or team |
| `teams_get_user_info` | Get user profile information |
| `teams_get_presence` | Check a user's presence status |
| `teams_share_file` | Share a OneDrive/SharePoint file in a chat |
| `teams_get_channel_messages` | Get posts from a channel |
| `teams_get_channel_message_replies` | Get replies to a channel post |

## Authentication

| Env Var | Required | Description |
|---------|----------|-------------|
| `GRAPH_ACCESS_TOKEN` | Yes | Microsoft Graph API access token |
| `GRAPH_REFRESH_TOKEN` | No | Refresh token for auto-renewal |
| `GRAPH_CLIENT_ID` | No* | Azure AD app client ID |
| `GRAPH_TENANT_ID` | No* | Azure AD tenant ID |

\* Required if using refresh token.

**Required Graph permissions:** Chat.ReadWrite, Team.ReadBasic.All, Channel.ReadBasic.All, ChannelMessage.Send, Calendars.ReadWrite, User.Read.All, Presence.Read.All, Files.ReadWrite.All

## Setup

```bash
npm install && npm run build
```

### Claude Code

```bash
claude mcp add teams node /path/to/servers/teams/dist/index.js \
  -e GRAPH_ACCESS_TOKEN=your-token
```

### MCP config (`.mcp.json`)

```json
{
  "mcpServers": {
    "teams": {
      "command": "node",
      "args": ["./servers/teams/dist/index.js"],
      "env": {
        "GRAPH_ACCESS_TOKEN": "your-token"
      }
    }
  }
}
```
