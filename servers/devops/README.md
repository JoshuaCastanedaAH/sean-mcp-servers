# MCP Azure DevOps Server

MCP server for Azure DevOps operations. Provides 35 tools for work items, repos, pull requests, pipelines, and wikis.

## Tools

### Work Items

| Tool | Description |
|------|-------------|
| `devops_get_work_item` | Get work item details |
| `devops_update_work_item` | Update work item fields |
| `devops_create_work_item` | Create a new work item |
| `devops_query_work_items` | Query with WIQL |
| `devops_add_comment` | Add a discussion comment (markdown) |
| `devops_assign_work_item` | Assign to a user |
| `devops_move_work_item` | Change state/column |
| `devops_link_work_items` | Link two work items |
| `devops_get_work_item_history` | Get revision history |
| `devops_list_boards` | List boards |
| `devops_get_iterations` | Get sprints/iterations |
| `devops_list_team_members` | List team members |

### Repos

| Tool | Description |
|------|-------------|
| `devops_list_repos` | List Git repositories |
| `devops_get_repo` | Get repo details |
| `devops_create_repo` | Create a repository |
| `devops_list_branches` | List branches |
| `devops_get_file_content` | Get file content from repo |

### Pull Requests

| Tool | Description |
|------|-------------|
| `devops_list_pull_requests` | List PRs |
| `devops_get_pull_request` | Get PR details |
| `devops_create_pull_request` | Create a PR |
| `devops_approve_pull_request` | Approve or vote on a PR |

### Pipelines

| Tool | Description |
|------|-------------|
| `devops_list_pipelines` | List pipelines |
| `devops_get_pipeline` | Get pipeline details |
| `devops_run_pipeline` | Trigger a pipeline run |
| `devops_get_pipeline_run` | Get run details |
| `devops_list_pipeline_runs` | List recent runs |
| `devops_get_build_log` | Get build logs |

### Wikis

| Tool | Description |
|------|-------------|
| `devops_list_wikis` | List wikis |
| `devops_get_wiki_page` | Get a wiki page |
| `devops_create_wiki_page` | Create a wiki page |
| `devops_update_wiki_page` | Update a wiki page |
| `devops_delete_wiki_page` | Delete a wiki page |
| `devops_list_wiki_pages` | List pages in a wiki |
| `devops_search_wiki` | Search wiki pages |

## Authentication

| Env Var | Required | Description |
|---------|----------|-------------|
| `DEVOPS_PAT` | Yes | Personal Access Token |
| `DEVOPS_ORG_URL` | Yes | Organization URL (e.g. `https://dev.azure.com/myorg`) |

**Getting a PAT:** Navigate to `https://dev.azure.com/{org}/_usersSettings/tokens` and create a token with appropriate scopes (Work Items: Read/Write, Code: Read/Write, Build: Read/Execute, Wiki: Read/Write).

## Setup

```bash
npm install && npm run build
```

### MCP config

```json
{
  "mcpServers": {
    "azure-devops": {
      "command": "node",
      "args": ["./servers/devops/dist/index.js"],
      "env": {
        "DEVOPS_PAT": "your-pat",
        "DEVOPS_ORG_URL": "https://dev.azure.com/myorg"
      }
    }
  }
}
```
