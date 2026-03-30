#!/usr/bin/env node
/**
 * mcp-sharepoint — Standalone MCP server for SharePoint/OneDrive and attachment operations.
 *
 * Provides 12 tools: 9 for file/site management + 3 for attachments (Teams & DevOps).
 * Auth: GRAPH_ACCESS_TOKEN env var (with optional refresh via GRAPH_REFRESH_TOKEN).
 *       DEVOPS_ORG_URL + DEVOPS_PAT for DevOps work item attachments.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { readFile } from 'fs/promises';
import { graphGet, graphGetBuffer, graphPost, graphPut } from './auth.js';

const server = new McpServer({ name: 'mcp-sharepoint', version: '1.0.0' });

// ── DevOps auth (for attachment tools) ────────────────────────────────
const DEVOPS_ORG_URL = process.env.DEVOPS_ORG_URL ?? '';
const DEVOPS_PAT = process.env.DEVOPS_PAT ?? '';
const devopsHeaders: Record<string, string> = DEVOPS_PAT ? {
  'Authorization': `Basic ${Buffer.from(`:${DEVOPS_PAT}`).toString('base64')}`,
  'Content-Type': 'application/json',
} : {};

function detectSource(url: string): 'graph' | 'devops' | 'generic' {
  if (url.includes('graph.microsoft.com') || url.includes('sharepoint.com') || url.includes('1drv.ms')) return 'graph';
  if (url.includes('dev.azure.com') || url.includes('visualstudio.com')) return 'devops';
  return 'generic';
}

function extractFilename(url: string, hint?: string): string {
  if (hint) return hint;
  try { const p = new URL(url).pathname; const s = p.split('/').pop(); if (s && s.includes('.')) return decodeURIComponent(s); } catch {}
  try { const fn = new URL(url).searchParams.get('fileName'); if (fn) return decodeURIComponent(fn); } catch {}
  return 'attachment';
}

// ── sharepoint_list_sites ───────────────────────────────────────────
server.tool('sharepoint_list_sites', 'List SharePoint sites accessible to the authenticated user.', {
  query: z.string().optional().describe('Search query (defaults to * for all)'),
}, async (args) => {
  const q = args.query ?? '*';
  const result = await graphGet(`/sites?search=${encodeURIComponent(q)}`) as { value: any[] };
  const sites = result.value.map((s) => ({ id: s.id, name: s.displayName || s.name, webUrl: s.webUrl }));
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: sites.length, sites }) }] };
});

// ── sharepoint_list_drives ──────────────────────────────────────────
server.tool('sharepoint_list_drives', 'List document libraries in a SharePoint site.', {
  siteId: z.string().describe('The SharePoint site ID'),
}, async (args) => {
  const result = await graphGet(`/sites/${args.siteId}/drives`) as { value: any[] };
  const drives = result.value.map((d) => ({ id: d.id, name: d.name, webUrl: d.webUrl, driveType: d.driveType }));
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: drives.length, drives }) }] };
});

// ── sharepoint_list_files ───────────────────────────────────────────
server.tool('sharepoint_list_files', 'List files and folders in a SharePoint document library.', {
  driveId: z.string().describe('The drive (document library) ID'),
  folderPath: z.string().optional().describe('Folder path relative to root (omit for root)'),
}, async (args) => {
  const endpoint = args.folderPath ? `/drives/${args.driveId}/root:/${args.folderPath}:/children` : `/drives/${args.driveId}/root/children`;
  const result = await graphGet(endpoint) as { value: any[] };
  const items = result.value.map((item) => ({
    id: item.id, name: item.name, size: item.size, lastModifiedDateTime: item.lastModifiedDateTime,
    type: item.folder ? 'folder' : 'file', childCount: item.folder?.childCount, mimeType: item.file?.mimeType,
  }));
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: items.length, items }) }] };
});

// ── sharepoint_download_file ────────────────────────────────────────
server.tool('sharepoint_download_file', 'Download file content from SharePoint.', {
  driveId: z.string().describe('The drive ID'),
  itemId: z.string().describe('The file item ID'),
}, async (args) => {
  const metadata = await graphGet(`/drives/${args.driveId}/items/${args.itemId}`) as any;
  const mimeType = metadata.file?.mimeType ?? 'application/octet-stream';
  const isText = mimeType.startsWith('text/') || mimeType.includes('json') || mimeType.includes('xml') || mimeType.includes('csv');
  const content = await graphGet(`/drives/${args.driveId}/items/${args.itemId}/content`) as any;
  let fileContent: string; let encoding: string;
  if (isText && typeof content === 'string') { fileContent = content; encoding = 'text'; }
  else if (content instanceof ArrayBuffer) { fileContent = Buffer.from(content).toString(isText ? 'utf-8' : 'base64'); encoding = isText ? 'text' : 'base64'; }
  else { fileContent = String(content); encoding = 'text'; }
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, fileName: metadata.name, mimeType, encoding, size: metadata.size, content: fileContent }) }] };
});

// ── sharepoint_upload_file ──────────────────────────────────────────
server.tool('sharepoint_upload_file', 'Upload a file to SharePoint or OneDrive.', {
  driveId: z.string().optional().describe('Drive ID (omit for personal OneDrive)'),
  folderPath: z.string().optional().describe('Folder path'),
  fileName: z.string().describe('File name to create'),
  content: z.string().optional().describe('File content string (for text files)'),
  filePath: z.string().optional().describe('Local file path (for binary files)'),
}, async (args) => {
  if (!args.content && !args.filePath) return { content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: 'Provide either content or filePath' }) }] };
  const usePersonalDrive = !args.driveId;
  const folderPath = args.folderPath ?? (usePersonalDrive ? 'Microsoft Teams Chat Files' : '');
  const uploadPath = folderPath ? `${folderPath}/${args.fileName}` : args.fileName;
  const body = args.filePath ? await readFile(args.filePath) : args.content!;
  const driveBase = usePersonalDrive ? '/me/drive' : `/drives/${args.driveId}`;
  const result = await graphPut(`${driveBase}/root:/${uploadPath}:/content`, body) as any;
  let shareUrl = result.webUrl;
  try { const sr = await graphPost(`${driveBase}/items/${result.id}/createLink`, { type: 'view', scope: 'organization' }) as any; shareUrl = sr.link.webUrl; } catch { /* fallback */ }
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, itemId: result.id, name: result.name, webUrl: shareUrl, size: result.size }) }] };
});

// ── sharepoint_search_files ─────────────────────────────────────────
server.tool('sharepoint_search_files', 'Search for files in a SharePoint drive.', {
  driveId: z.string().describe('The drive ID'),
  query: z.string().describe('Search query'),
}, async (args) => {
  const result = await graphGet(`/drives/${args.driveId}/root/search(q='${encodeURIComponent(args.query)}')`) as { value: any[] };
  const items = result.value.map((item) => ({ id: item.id, name: item.name, path: item.parentReference?.path, lastModifiedDateTime: item.lastModifiedDateTime, webUrl: item.webUrl, size: item.size }));
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: items.length, items }) }] };
});

// ── sharepoint_get_file_info ────────────────────────────────────────
server.tool('sharepoint_get_file_info', 'Get file metadata from SharePoint.', {
  driveId: z.string().describe('The drive ID'),
  itemId: z.string().describe('The item ID'),
}, async (args) => {
  const item = await graphGet(`/drives/${args.driveId}/items/${args.itemId}`) as any;
  return { content: [{ type: 'text' as const, text: JSON.stringify({
    success: true, id: item.id, name: item.name, size: item.size, type: item.folder ? 'folder' : 'file',
    mimeType: item.file?.mimeType, childCount: item.folder?.childCount, createdDateTime: item.createdDateTime,
    lastModifiedDateTime: item.lastModifiedDateTime, createdBy: item.createdBy?.user?.displayName,
    lastModifiedBy: item.lastModifiedBy?.user?.displayName, webUrl: item.webUrl, path: item.parentReference?.path,
  }) }] };
});

// ── sharepoint_create_folder ────────────────────────────────────────
server.tool('sharepoint_create_folder', 'Create a folder in a SharePoint drive.', {
  driveId: z.string().describe('The drive ID'),
  parentPath: z.string().describe('Parent folder path (empty for root)'),
  folderName: z.string().describe('Folder name'),
}, async (args) => {
  const endpoint = args.parentPath ? `/drives/${args.driveId}/root:/${args.parentPath}:/children` : `/drives/${args.driveId}/root/children`;
  const result = await graphPost(endpoint, { name: args.folderName, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' }) as any;
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, folderId: result.id, name: result.name, webUrl: result.webUrl }) }] };
});

// ── sharepoint_share_file ───────────────────────────────────────────
server.tool('sharepoint_share_file', 'Create a sharing link for a SharePoint file.', {
  driveId: z.string().optional().describe('Drive ID (omit for personal OneDrive)'),
  itemId: z.string().describe('File/folder item ID'),
  type: z.enum(['view', 'edit']).describe('Sharing link type'),
  scope: z.enum(['anonymous', 'organization']).describe('Sharing scope'),
}, async (args) => {
  const driveBase = args.driveId ? `/drives/${args.driveId}` : '/me/drive';
  const result = await graphPost(`${driveBase}/items/${args.itemId}/createLink`, { type: args.type, scope: args.scope }) as any;
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, linkId: result.id, url: result.link.webUrl, type: result.link.type, scope: result.link.scope }) }] };
});

// ── download_attachment ─────────────────────────────────────────────
server.tool('download_attachment', 'Download and extract content from an attachment URL.', {
  url: z.string().describe('The attachment URL'),
  filename: z.string().optional().describe('Filename hint for MIME detection'),
}, async (args) => {
  const source = detectSource(args.url);
  const filename = extractFilename(args.url, args.filename);
  try {
    let buffer: Buffer; let contentType: string;
    if (source === 'graph') {
      let endpoint = args.url;
      if (args.url.startsWith('http') && args.url.includes('graph.microsoft.com')) {
        endpoint = new URL(args.url).pathname;
      }
      const result = await graphGetBuffer(endpoint);
      buffer = result.buffer; contentType = result.contentType;
    } else if (source === 'devops') {
      const response = await fetch(args.url, { headers: devopsHeaders });
      if (!response.ok) throw new Error(`DevOps download failed: ${response.status}`);
      buffer = Buffer.from(await response.arrayBuffer());
      contentType = response.headers.get('content-type') ?? 'application/octet-stream';
    } else {
      const response = await fetch(args.url);
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      buffer = Buffer.from(await response.arrayBuffer());
      contentType = response.headers.get('content-type') ?? 'application/octet-stream';
    }
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, filename, mimeType: contentType, size: buffer.length, text: buffer.toString('utf-8').substring(0, 10000) }) }] };
  } catch (err) {
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: err instanceof Error ? err.message : String(err), url: args.url }) }] };
  }
});

// ── list_conversation_attachments ───────────────────────────────────
server.tool('list_conversation_attachments', 'List files shared in Teams conversations.', {
  scope: z.enum(['current', 'all']).default('current').describe('"current" or "all" chats'),
  nameFilter: z.string().optional().describe('Filename filter'),
  conversationId: z.string().optional().describe('Chat ID for current scope'),
  teamId: z.string().optional().describe('Team ID for channel search'),
  channelId: z.string().optional().describe('Channel ID for channel search'),
  top: z.number().optional().default(20).describe('Max results'),
}, async (args) => {
  try {
    interface AttResult { name: string; url: string; contentType: string; sharedBy: string; sharedAt: string; conversationName?: string }
    let results: AttResult[] = [];

    function extract(messages: any[], conversationName?: string): AttResult[] {
      const r: AttResult[] = [];
      for (const msg of messages) {
        const sender = msg.from?.user?.displayName ?? 'Unknown';
        if (msg.attachments) {
          for (const att of msg.attachments) {
            if (!att.contentUrl || att.contentType === 'application/vnd.microsoft.card.adaptive') continue;
            r.push({ name: att.name ?? 'unnamed', url: att.contentUrl, contentType: att.contentType, sharedBy: sender, sharedAt: msg.createdDateTime, conversationName });
          }
        }
      }
      return r;
    }

    if (args.scope === 'current') {
      if (args.teamId && args.channelId) {
        const msgs = await graphGet(`/teams/${args.teamId}/channels/${args.channelId}/messages?$top=50`) as { value: any[] };
        results = extract(msgs.value);
      } else if (args.conversationId) {
        const msgs = await graphGet(`/chats/${args.conversationId}/messages?$top=50`) as { value: any[] };
        results = extract(msgs.value);
      } else {
        return { content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: 'scope "current" requires conversationId or teamId+channelId' }) }] };
      }
    } else {
      const chats = await graphGet('/me/chats?$top=25') as { value: any[] };
      for (const chat of chats.value) {
        try {
          const msgs = await graphGet(`/chats/${chat.id}/messages?$top=20`) as { value: any[] };
          results.push(...extract(msgs.value, chat.topic ?? chat.chatType));
        } catch {}
      }
    }

    if (args.nameFilter) {
      const lower = args.nameFilter.toLowerCase();
      results = results.filter(r => r.name.toLowerCase().includes(lower));
    }
    results = results.slice(0, args.top ?? 20);
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: results.length, scope: args.scope, attachments: results }) }] };
  } catch (err) {
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: err instanceof Error ? err.message : String(err) }) }] };
  }
});

// ── list_workitem_attachments ───────────────────────────────────────
server.tool('list_workitem_attachments', 'List file attachments on an Azure DevOps work item.', {
  project: z.string().describe('Azure DevOps project name'),
  workItemId: z.number().describe('Work item ID'),
}, async (args) => {
  if (!DEVOPS_ORG_URL || !DEVOPS_PAT) {
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: 'DevOps credentials not configured' }) }] };
  }
  try {
    const wiUrl = `${DEVOPS_ORG_URL}/${encodeURIComponent(args.project)}/_apis/wit/workitems/${args.workItemId}?$expand=all&api-version=7.1`;
    const wiResp = await fetch(wiUrl, { headers: devopsHeaders });
    if (!wiResp.ok) throw new Error(`DevOps API error ${wiResp.status}`);
    const wi = await wiResp.json() as any;

    const results: any[] = [];
    for (const rel of (wi.relations ?? [])) {
      if (rel.rel === 'AttachedFile') {
        results.push({
          name: rel.attributes?.name ?? 'attachment', url: rel.url, source: 'attachment',
          contentType: rel.attributes?.resourceMimetype, size: rel.attributes?.resourceSize,
        });
      }
    }
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, workItemId: args.workItemId, project: args.project, count: results.length, attachments: results }) }] };
  } catch (err) {
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: err instanceof Error ? err.message : String(err) }) }] };
  }
});

process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('[mcp-sharepoint] Server started on stdio (12 tools)');
