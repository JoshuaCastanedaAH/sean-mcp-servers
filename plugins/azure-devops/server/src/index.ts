#!/usr/bin/env node
/**
 * mcp-azure-devops — Standalone MCP server for Azure DevOps operations.
 *
 * Provides 35 tools for work items, repos, pipelines, wikis, and team management.
 * Auth: DEVOPS_PAT and DEVOPS_ORG_URL env vars.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { marked } from 'marked';
import { getOrgUrl, devopsGet, devopsPost, devopsPatch, devopsDelete, devopsPut, getHeaders, getJsonHeaders } from './auth.js';

const server = new McpServer({ name: 'mcp-azure-devops', version: '1.0.0' });

function enc(s: string) { return encodeURIComponent(s); }
function base() { return getOrgUrl(); }

// ── Work Items ──────────────────────────────────────────────────────

server.tool('devops_get_work_item', 'Get full details of an Azure DevOps work item by ID.', {
  project: z.string().describe('Project name'), id: z.coerce.number().describe('Work item ID'),
}, async (args) => {
  const wi = await devopsGet(`${base()}/${enc(args.project)}/_apis/wit/workitems/${args.id}?$expand=all&api-version=7.1`) as any;
  const f = wi.fields ?? {};
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, id: wi.id, rev: wi.rev, title: f['System.Title'], state: f['System.State'], workItemType: f['System.WorkItemType'], assignedTo: f['System.AssignedTo'], areaPath: f['System.AreaPath'], iterationPath: f['System.IterationPath'], description: f['System.Description'], acceptanceCriteria: f['Microsoft.VSTS.Common.AcceptanceCriteria'], priority: f['Microsoft.VSTS.Common.Priority'], tags: f['System.Tags'], createdDate: f['System.CreatedDate'], changedDate: f['System.ChangedDate'], url: wi.url, relations: wi.relations }) }] };
});

server.tool('devops_update_work_item', 'Update fields on a work item.', {
  project: z.string(), id: z.coerce.number(), fields: z.record(z.string(), z.unknown()).describe('Field reference names to values'),
}, async (args) => {
  const ops = Object.entries(args.fields).map(([k, v]) => ({ op: 'replace', path: `/fields/${k}`, value: v }));
  const wi = await devopsPatch(`${base()}/${enc(args.project)}/_apis/wit/workitems/${args.id}?api-version=7.1`, ops) as any;
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, id: wi.id, title: wi.fields?.['System.Title'], state: wi.fields?.['System.State'] }) }] };
});

server.tool('devops_create_work_item', 'Create a new work item.', {
  project: z.string(), type: z.string().describe('Work item type (Bug, Task, User Story, etc.)'), fields: z.record(z.string(), z.unknown()),
}, async (args) => {
  const ops = Object.entries(args.fields).map(([k, v]) => ({ op: 'add', path: `/fields/${k}`, value: v }));
  const wi = await devopsPost(`${base()}/${enc(args.project)}/_apis/wit/workitems/$${enc(args.type)}?api-version=7.1`, ops, 'application/json-patch+json') as any;
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, id: wi.id, title: wi.fields?.['System.Title'], type: args.type }) }] };
});

server.tool('devops_query_work_items', 'Query work items using WIQL.', {
  project: z.string(), query: z.string().describe('WIQL query string'),
}, async (args) => {
  const result = await devopsPost(`${base()}/${enc(args.project)}/_apis/wit/wiql?api-version=7.1`, { query: args.query }, 'application/json') as any;
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.workItems?.length ?? 0, workItems: result.workItems?.slice(0, 50) }) }] };
});

server.tool('devops_add_comment', 'Add a discussion comment to a work item. The comment text supports markdown which is auto-converted to HTML for proper rendering in Azure DevOps.', {
  project: z.string(), id: z.coerce.number(), comment: z.string().describe('Comment text in markdown format'),
}, async (args) => {
  const html = await marked(args.comment);
  const result = await devopsPost(`${base()}/${enc(args.project)}/_apis/wit/workitems/${args.id}/comments?api-version=7.1-preview.4`, { text: html }, 'application/json') as any;
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, commentId: result.id, workItemId: args.id }) }] };
});

server.tool('devops_assign_work_item', 'Assign a work item to a user.', {
  project: z.string(), id: z.coerce.number(), assignTo: z.string().describe('User display name or email'),
}, async (args) => {
  const ops = [{ op: 'replace', path: '/fields/System.AssignedTo', value: args.assignTo }];
  await devopsPatch(`${base()}/${enc(args.project)}/_apis/wit/workitems/${args.id}?api-version=7.1`, ops);
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, id: args.id, assignedTo: args.assignTo }) }] };
});

server.tool('devops_move_work_item', 'Move a work item to a different state/column.', {
  project: z.string(), id: z.coerce.number(), state: z.string(),
}, async (args) => {
  const ops = [{ op: 'replace', path: '/fields/System.State', value: args.state }];
  await devopsPatch(`${base()}/${enc(args.project)}/_apis/wit/workitems/${args.id}?api-version=7.1`, ops);
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, id: args.id, state: args.state }) }] };
});

server.tool('devops_link_work_items', 'Create a link between two work items.', {
  project: z.string(), sourceId: z.coerce.number(), targetId: z.coerce.number(), linkType: z.string().describe('Link type (e.g. "System.LinkTypes.Hierarchy-Forward")'),
}, async (args) => {
  const ops = [{ op: 'add', path: '/relations/-', value: { rel: args.linkType, url: `${base()}/${enc(args.project)}/_apis/wit/workitems/${args.targetId}`, attributes: { comment: 'Linked via MCP' } } }];
  await devopsPatch(`${base()}/${enc(args.project)}/_apis/wit/workitems/${args.sourceId}?api-version=7.1`, ops);
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, sourceId: args.sourceId, targetId: args.targetId, linkType: args.linkType }) }] };
});

server.tool('devops_get_work_item_history', 'Get revision history of a work item.', {
  project: z.string(), id: z.coerce.number(),
}, async (args) => {
  const result = await devopsGet(`${base()}/${enc(args.project)}/_apis/wit/workitems/${args.id}/updates?api-version=7.1`) as any;
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.count, updates: result.value?.slice(0, 20) }) }] };
});

server.tool('devops_list_boards', 'List boards in a project.', {
  project: z.string(), team: z.string().optional(),
}, async (args) => {
  const teamSeg = args.team ? `/${enc(args.team)}` : '';
  const result = await devopsGet(`${base()}/${enc(args.project)}${teamSeg}/_apis/work/boards?api-version=7.1`) as any;
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.count, boards: result.value }) }] };
});

server.tool('devops_get_iterations', 'Get iterations (sprints) for a project.', {
  project: z.string(), team: z.string().optional(),
}, async (args) => {
  const teamSeg = args.team ? `/${enc(args.team)}` : '';
  const result = await devopsGet(`${base()}/${enc(args.project)}${teamSeg}/_apis/work/teamsettings/iterations?api-version=7.1`) as any;
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.count, iterations: result.value }) }] };
});

server.tool('devops_list_team_members', 'List members of a project team.', {
  project: z.string(), team: z.string().optional(),
}, async (args) => {
  const teamName = args.team ?? `${args.project} Team`;
  const result = await devopsGet(`${base()}/_apis/projects/${enc(args.project)}/teams/${enc(teamName)}/members?api-version=7.1`) as any;
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.count, members: result.value }) }] };
});

// ── Repos ───────────────────────────────────────────────────────────

server.tool('devops_list_repos', 'List Git repositories in a project.', {
  project: z.string(),
}, async (args) => {
  const result = await devopsGet(`${base()}/${enc(args.project)}/_apis/git/repositories?api-version=7.1`) as any;
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.count, repos: result.value?.map((r: any) => ({ id: r.id, name: r.name, defaultBranch: r.defaultBranch, webUrl: r.webUrl })) }) }] };
});

server.tool('devops_get_repo', 'Get details of a Git repository.', {
  project: z.string(), repoId: z.string(),
}, async (args) => {
  const repo = await devopsGet(`${base()}/${enc(args.project)}/_apis/git/repositories/${args.repoId}?api-version=7.1`);
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, repo }) }] };
});

server.tool('devops_create_repo', 'Create a new Git repository.', {
  project: z.string(), name: z.string(),
}, async (args) => {
  const projectInfo = await devopsGet(`${base()}/_apis/projects/${enc(args.project)}?api-version=7.1`) as any;
  const repo = await devopsPost(`${base()}/${enc(args.project)}/_apis/git/repositories?api-version=7.1`, { name: args.name, project: { id: projectInfo.id } }, 'application/json');
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, repo }) }] };
});

server.tool('devops_list_branches', 'List branches in a repository.', {
  project: z.string(), repoId: z.string(),
}, async (args) => {
  const result = await devopsGet(`${base()}/${enc(args.project)}/_apis/git/repositories/${args.repoId}/refs?filter=heads/&api-version=7.1`) as any;
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.count, branches: result.value }) }] };
});

server.tool('devops_get_file_content', 'Get file content from a repository.', {
  project: z.string(), repoId: z.string(), path: z.string(), branch: z.string().optional(),
}, async (args) => {
  const version = args.branch ? `&versionDescriptor.version=${enc(args.branch)}&versionDescriptor.versionType=branch` : '';
  const result = await devopsGet(`${base()}/${enc(args.project)}/_apis/git/repositories/${args.repoId}/items?path=${enc(args.path)}&includeContent=true&api-version=7.1${version}`);
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, file: result }) }] };
});

// ── Pull Requests ───────────────────────────────────────────────────

server.tool('devops_list_pull_requests', 'List pull requests in a repository.', {
  project: z.string(), repoId: z.string(), status: z.enum(['active', 'completed', 'abandoned', 'all']).optional(),
}, async (args) => {
  const statusParam = args.status && args.status !== 'all' ? `&searchCriteria.status=${args.status}` : '';
  const result = await devopsGet(`${base()}/${enc(args.project)}/_apis/git/repositories/${args.repoId}/pullrequests?api-version=7.1${statusParam}`) as any;
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.count, pullRequests: result.value }) }] };
});

server.tool('devops_get_pull_request', 'Get details of a pull request.', {
  project: z.string(), repoId: z.string(), pullRequestId: z.coerce.number(),
}, async (args) => {
  const pr = await devopsGet(`${base()}/${enc(args.project)}/_apis/git/repositories/${args.repoId}/pullrequests/${args.pullRequestId}?api-version=7.1`);
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, pullRequest: pr }) }] };
});

server.tool('devops_create_pull_request', 'Create a pull request.', {
  project: z.string(), repoId: z.string(), sourceRef: z.string(), targetRef: z.string(), title: z.string(), description: z.string().optional(),
}, async (args) => {
  const pr = await devopsPost(`${base()}/${enc(args.project)}/_apis/git/repositories/${args.repoId}/pullrequests?api-version=7.1`, {
    sourceRefName: args.sourceRef.startsWith('refs/') ? args.sourceRef : `refs/heads/${args.sourceRef}`,
    targetRefName: args.targetRef.startsWith('refs/') ? args.targetRef : `refs/heads/${args.targetRef}`,
    title: args.title, description: args.description ?? '',
  }, 'application/json');
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, pullRequest: pr }) }] };
});

server.tool('devops_approve_pull_request', 'Approve or vote on a pull request.', {
  project: z.string(), repoId: z.string(), pullRequestId: z.coerce.number(), vote: z.number().describe('10=approve, 5=approve with suggestions, 0=no vote, -5=wait, -10=reject'),
}, async (args) => {
  const me = await devopsGet(`${base()}/_apis/connectionData`) as any;
  const reviewerId = me.authenticatedUser?.id;
  await devopsPut(`${base()}/${enc(args.project)}/_apis/git/repositories/${args.repoId}/pullrequests/${args.pullRequestId}/reviewers/${reviewerId}?api-version=7.1`, { vote: args.vote }, { 'Content-Type': 'application/json' });
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, pullRequestId: args.pullRequestId, vote: args.vote }) }] };
});

// ── Pipelines ───────────────────────────────────────────────────────

server.tool('devops_list_pipelines', 'List pipelines in a project.', { project: z.string() }, async (args) => {
  const result = await devopsGet(`${base()}/${enc(args.project)}/_apis/pipelines?api-version=7.1`) as any;
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.count, pipelines: result.value }) }] };
});

server.tool('devops_get_pipeline', 'Get pipeline details.', { project: z.string(), pipelineId: z.coerce.number() }, async (args) => {
  const pipeline = await devopsGet(`${base()}/${enc(args.project)}/_apis/pipelines/${args.pipelineId}?api-version=7.1`);
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, pipeline }) }] };
});

server.tool('devops_run_pipeline', 'Trigger a pipeline run.', {
  project: z.string(), pipelineId: z.coerce.number(), branch: z.string().optional(), parameters: z.record(z.string(), z.unknown()).optional(),
}, async (args) => {
  const body: Record<string, unknown> = {};
  if (args.branch) body.resources = { repositories: { self: { refName: args.branch.startsWith('refs/') ? args.branch : `refs/heads/${args.branch}` } } };
  if (args.parameters) body.templateParameters = args.parameters;
  const run = await devopsPost(`${base()}/${enc(args.project)}/_apis/pipelines/${args.pipelineId}/runs?api-version=7.1`, body, 'application/json');
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, run }) }] };
});

server.tool('devops_get_pipeline_run', 'Get pipeline run details.', {
  project: z.string(), pipelineId: z.coerce.number(), runId: z.coerce.number(),
}, async (args) => {
  const run = await devopsGet(`${base()}/${enc(args.project)}/_apis/pipelines/${args.pipelineId}/runs/${args.runId}?api-version=7.1`);
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, run }) }] };
});

server.tool('devops_list_pipeline_runs', 'List recent pipeline runs.', {
  project: z.string(), pipelineId: z.coerce.number(), top: z.number().optional(),
}, async (args) => {
  const result = await devopsGet(`${base()}/${enc(args.project)}/_apis/pipelines/${args.pipelineId}/runs?api-version=7.1`) as any;
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.count, runs: result.value?.slice(0, args.top ?? 10) }) }] };
});

server.tool('devops_get_build_log', 'Get build log for a pipeline run.', {
  project: z.string(), buildId: z.coerce.number(), logId: z.coerce.number().optional(),
}, async (args) => {
  if (args.logId) {
    const log = await devopsGet(`${base()}/${enc(args.project)}/_apis/build/builds/${args.buildId}/logs/${args.logId}?api-version=7.1`);
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, log }) }] };
  }
  const logs = await devopsGet(`${base()}/${enc(args.project)}/_apis/build/builds/${args.buildId}/logs?api-version=7.1`);
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, logs }) }] };
});

// ── Wikis ───────────────────────────────────────────────────────────

server.tool('devops_list_wikis', 'List wikis in a project.', { project: z.string() }, async (args) => {
  const result = await devopsGet(`${base()}/${enc(args.project)}/_apis/wiki/wikis?api-version=7.1`) as any;
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.count ?? result.value?.length, wikis: result.value }) }] };
});

server.tool('devops_get_wiki_page', 'Get a wiki page by path.', {
  project: z.string(), wikiId: z.string(), path: z.string(),
}, async (args) => {
  const result = await devopsGet(`${base()}/${enc(args.project)}/_apis/wiki/wikis/${args.wikiId}/pages?path=${enc(args.path)}&includeContent=true&api-version=7.1`);
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, page: result }) }] };
});

server.tool('devops_create_wiki_page', 'Create a new wiki page.', {
  project: z.string(), wikiId: z.string(), path: z.string(), content: z.string(),
}, async (args) => {
  const result = await devopsPut(`${base()}/${enc(args.project)}/_apis/wiki/wikis/${args.wikiId}/pages?path=${enc(args.path)}&api-version=7.1`, { content: args.content }, { 'Content-Type': 'application/json' });
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, page: result }) }] };
});

server.tool('devops_update_wiki_page', 'Update an existing wiki page.', {
  project: z.string(), wikiId: z.string(), path: z.string(), content: z.string(), etag: z.string(),
}, async (args) => {
  const response = await fetch(`${base()}/${enc(args.project)}/_apis/wiki/wikis/${args.wikiId}/pages?path=${enc(args.path)}&api-version=7.1`, {
    method: 'PUT', headers: { ...getJsonHeaders(), 'If-Match': args.etag }, body: JSON.stringify({ content: args.content }),
  });
  if (!response.ok) throw new Error(`DevOps API error ${response.status}`);
  const result = await response.json();
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, page: result }) }] };
});

server.tool('devops_delete_wiki_page', 'Delete a wiki page.', {
  project: z.string(), wikiId: z.string(), path: z.string(),
}, async (args) => {
  await devopsDelete(`${base()}/${enc(args.project)}/_apis/wiki/wikis/${args.wikiId}/pages?path=${enc(args.path)}&api-version=7.1`);
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, path: args.path }) }] };
});

server.tool('devops_list_wiki_pages', 'List pages in a wiki.', {
  project: z.string(), wikiId: z.string(), path: z.string().optional(),
}, async (args) => {
  const pathParam = args.path ? `&path=${enc(args.path)}` : '';
  const result = await devopsGet(`${base()}/${enc(args.project)}/_apis/wiki/wikis/${args.wikiId}/pages?recursionLevel=oneLevel${pathParam}&api-version=7.1`) as any;
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, page: result }) }] };
});

server.tool('devops_search_wiki', 'Search wiki pages by text.', {
  project: z.string(), searchText: z.string(),
}, async (args) => {
  const result = await devopsPost(`${base().replace('dev.azure.com', 'almsearch.dev.azure.com')}/${enc(args.project)}/_apis/search/wikisearchresults?api-version=7.1-preview.1`, { searchText: args.searchText, $top: 25 }, 'application/json') as any;
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.count, results: result.results }) }] };
});

process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('[mcp-azure-devops] Server started on stdio (35 tools)');
