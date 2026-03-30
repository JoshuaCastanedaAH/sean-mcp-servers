#!/usr/bin/env node
/**
 * mcp-outlook — Standalone MCP server for Outlook email operations.
 *
 * Provides 15 tools for email management.
 * Auth: GRAPH_ACCESS_TOKEN env var (with optional refresh via GRAPH_REFRESH_TOKEN).
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { graphGet, graphPost, graphPatch } from './auth.js';

const server = new McpServer({ name: 'mcp-outlook', version: '1.0.0' });

// ── outlook_list_messages ───────────────────────────────────────────
server.tool('outlook_list_messages', 'List email messages from the authenticated user\'s mailbox.', {
  folderId: z.string().optional().describe('Mail folder ID (e.g. "Inbox", "SentItems", "Drafts")'),
  filter: z.string().optional().describe('OData $filter expression'),
  search: z.string().optional().describe('Search query'),
  top: z.number().optional().describe('Maximum number of messages (default 10, max 50)'),
  select: z.string().optional().describe('Comma-separated fields'),
}, async (args) => {
  const top = Math.min(args.top ?? 10, 50);
  const select = args.select ?? 'id,subject,from,receivedDateTime,isRead,bodyPreview,conversationId';
  const endpoint = args.folderId ? `/me/mailFolders/${args.folderId}/messages` : '/me/messages';
  const params: string[] = [`$top=${top}`, `$select=${select}`, `$orderby=receivedDateTime desc`];
  if (args.filter) params.push(`$filter=${args.filter}`);
  if (args.search) params.push(`$search="${args.search}"`);
  const result = await graphGet(`${endpoint}?${params.join('&')}`) as { value: unknown[] };
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.value.length, messages: result.value }) }] };
});

// ── outlook_get_message ─────────────────────────────────────────────
server.tool('outlook_get_message', 'Get a specific email message by ID with attachments.', {
  messageId: z.string().describe('The ID of the email message'),
}, async (args) => {
  const result = await graphGet(`/me/messages/${args.messageId}?$expand=attachments`);
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, message: result }) }] };
});

// ── outlook_send_email ──────────────────────────────────────────────
server.tool('outlook_send_email', 'Send a new email message.', {
  to: z.array(z.string()).describe('List of recipient email addresses'),
  subject: z.string().describe('Email subject line'),
  body: z.string().describe('Email body content (supports HTML)'),
  cc: z.array(z.string()).optional().describe('CC recipients'),
  bcc: z.array(z.string()).optional().describe('BCC recipients'),
  importance: z.enum(['low', 'normal', 'high']).optional().describe('Email importance'),
  saveToSentItems: z.boolean().optional().describe('Save to Sent Items (default: true)'),
}, async (args) => {
  const toRecipients = args.to.map((a) => ({ emailAddress: { address: a } }));
  const ccRecipients = args.cc?.map((a) => ({ emailAddress: { address: a } }));
  const bccRecipients = args.bcc?.map((a) => ({ emailAddress: { address: a } }));
  await graphPost('/me/sendMail', {
    message: { subject: args.subject, body: { contentType: 'HTML', content: args.body }, toRecipients, ...(ccRecipients && { ccRecipients }), ...(bccRecipients && { bccRecipients }), ...(args.importance && { importance: args.importance }) },
    saveToSentItems: args.saveToSentItems ?? true,
  });
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, to: args.to, subject: args.subject }) }] };
});

// ── outlook_reply ───────────────────────────────────────────────────
server.tool('outlook_reply', 'Reply to an email message (sender only).', {
  messageId: z.string().describe('The message ID to reply to'),
  comment: z.string().describe('The reply content (supports HTML)'),
}, async (args) => {
  await graphPost(`/me/messages/${args.messageId}/reply`, { comment: args.comment });
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, messageId: args.messageId, action: 'reply' }) }] };
});

// ── outlook_reply_all ───────────────────────────────────────────────
server.tool('outlook_reply_all', 'Reply to all recipients of an email.', {
  messageId: z.string().describe('The message ID to reply to'),
  comment: z.string().describe('The reply content (supports HTML)'),
}, async (args) => {
  await graphPost(`/me/messages/${args.messageId}/replyAll`, { comment: args.comment });
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, messageId: args.messageId, action: 'replyAll' }) }] };
});

// ── outlook_forward ─────────────────────────────────────────────────
server.tool('outlook_forward', 'Forward an email to other recipients.', {
  messageId: z.string().describe('The message ID to forward'),
  to: z.array(z.string()).describe('Recipient email addresses'),
  comment: z.string().optional().describe('Optional comment'),
}, async (args) => {
  await graphPost(`/me/messages/${args.messageId}/forward`, { comment: args.comment ?? '', toRecipients: args.to.map((a) => ({ emailAddress: { address: a } })) });
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, messageId: args.messageId, action: 'forward', to: args.to }) }] };
});

// ── outlook_create_draft ────────────────────────────────────────────
server.tool('outlook_create_draft', 'Create a draft email message.', {
  subject: z.string().describe('Email subject'),
  body: z.string().describe('Email body (HTML)'),
  to: z.array(z.string()).optional().describe('Recipient addresses'),
  cc: z.array(z.string()).optional().describe('CC addresses'),
}, async (args) => {
  const payload: Record<string, unknown> = { subject: args.subject, body: { contentType: 'HTML', content: args.body } };
  if (args.to) payload.toRecipients = args.to.map((a) => ({ emailAddress: { address: a } }));
  if (args.cc) payload.ccRecipients = args.cc.map((a) => ({ emailAddress: { address: a } }));
  const result = await graphPost('/me/messages', payload) as { id: string };
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, draftId: result.id, subject: args.subject }) }] };
});

// ── outlook_update_draft ────────────────────────────────────────────
server.tool('outlook_update_draft', 'Update an existing draft email.', {
  messageId: z.string().describe('The draft message ID'),
  subject: z.string().optional().describe('Updated subject'),
  body: z.string().optional().describe('Updated body (HTML)'),
  to: z.array(z.string()).optional().describe('Updated recipient list'),
}, async (args) => {
  const updates: Record<string, unknown> = {};
  if (args.subject !== undefined) updates.subject = args.subject;
  if (args.body !== undefined) updates.body = { contentType: 'HTML', content: args.body };
  if (args.to !== undefined) updates.toRecipients = args.to.map((a) => ({ emailAddress: { address: a } }));
  await graphPatch(`/me/messages/${args.messageId}`, updates);
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, messageId: args.messageId, updatedFields: Object.keys(updates) }) }] };
});

// ── outlook_send_draft ──────────────────────────────────────────────
server.tool('outlook_send_draft', 'Send an existing draft email.', {
  messageId: z.string().describe('The draft message ID'),
}, async (args) => {
  await graphPost(`/me/messages/${args.messageId}/send`, {});
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, messageId: args.messageId, action: 'sent' }) }] };
});

// ── outlook_delete_message ──────────────────────────────────────────
server.tool('outlook_delete_message', 'Move an email to Deleted Items (soft delete).', {
  messageId: z.string().describe('The message ID to delete'),
}, async (args) => {
  await graphPost(`/me/messages/${args.messageId}/move`, { destinationId: 'deleteditems' });
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, messageId: args.messageId, action: 'moved to Deleted Items' }) }] };
});

// ── outlook_move_message ────────────────────────────────────────────
server.tool('outlook_move_message', 'Move an email to a specified folder.', {
  messageId: z.string().describe('The message ID'),
  destinationFolderId: z.string().describe('Destination folder ID'),
}, async (args) => {
  const result = await graphPost(`/me/messages/${args.messageId}/move`, { destinationId: args.destinationFolderId }) as { id: string };
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, messageId: result.id, destinationFolderId: args.destinationFolderId }) }] };
});

// ── outlook_mark_read ───────────────────────────────────────────────
server.tool('outlook_mark_read', 'Mark an email as read or unread.', {
  messageId: z.string().describe('The message ID'),
  isRead: z.boolean().describe('true = read, false = unread'),
}, async (args) => {
  await graphPatch(`/me/messages/${args.messageId}`, { isRead: args.isRead });
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, messageId: args.messageId, isRead: args.isRead }) }] };
});

// ── outlook_list_folders ────────────────────────────────────────────
server.tool('outlook_list_folders', 'List mail folders in the mailbox.', {
  includeChildren: z.boolean().optional().describe('Include child folders (default: false)'),
}, async (args) => {
  const expand = args.includeChildren ? '?$expand=childFolders' : '';
  const result = await graphGet(`/me/mailFolders${expand}`) as { value: unknown[] };
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.value.length, folders: result.value }) }] };
});

// ── outlook_search_emails ───────────────────────────────────────────
server.tool('outlook_search_emails', 'Search email messages by keyword.', {
  query: z.string().describe('Search query string'),
  top: z.number().optional().describe('Max results (default 10, max 25)'),
}, async (args) => {
  const top = Math.min(args.top ?? 10, 25);
  const result = await graphGet(`/me/messages?$search="${args.query}"&$top=${top}&$select=id,subject,from,receivedDateTime,isRead,bodyPreview,conversationId`) as { value: unknown[] };
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.value.length, messages: result.value }) }] };
});

// ── outlook_get_attachment ──────────────────────────────────────────
server.tool('outlook_get_attachment', 'Get attachments from an email message.', {
  messageId: z.string().describe('The message ID'),
  attachmentId: z.string().optional().describe('Specific attachment ID (omit to list all)'),
}, async (args) => {
  const endpoint = args.attachmentId ? `/me/messages/${args.messageId}/attachments/${args.attachmentId}` : `/me/messages/${args.messageId}/attachments`;
  const result = await graphGet(endpoint) as any;
  if (args.attachmentId) return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, attachment: result }) }] };
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.value?.length ?? 0, attachments: result.value }) }] };
});

process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('[mcp-outlook] Server started on stdio (15 tools)');
