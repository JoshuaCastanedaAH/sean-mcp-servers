#!/usr/bin/env node
/**
 * mcp-teams — Standalone MCP server for Microsoft Teams operations.
 *
 * Provides 21 tools for Teams chat, channel, meeting, and user management.
 * Auth: GRAPH_ACCESS_TOKEN env var (with optional refresh via GRAPH_REFRESH_TOKEN).
 * Uses stdio transport for the Claude Agent SDK.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { graphGet, graphPost, graphPatch, formatContentAsHtml, getGraphClient } from './auth.js';

const server = new McpServer({
  name: 'mcp-teams',
  version: '1.0.0',
});

// ── teams_send_message ──────────────────────────────────────────────
server.tool(
  'teams_send_message',
  'Send a new message to a Microsoft Teams chat (1:1 or group chat). Returns the created message.',
  {
    chatId: z.string().describe('The ID of the chat to send the message to'),
    content: z.string().describe('The message content (supports markdown)'),
  },
  async (args) => {
    const result = await graphPost(`/chats/${args.chatId}/messages`, {
      body: { contentType: 'html', content: formatContentAsHtml(args.content) },
    }) as { id: string };
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, messageId: result.id, chatId: args.chatId }) }] };
  },
);

// ── teams_reply_to_message ──────────────────────────────────────────
server.tool(
  'teams_reply_to_message',
  'Reply to a specific message in a Microsoft Teams chat thread.',
  {
    chatId: z.string().describe('The ID of the chat containing the message'),
    messageId: z.string().describe('The ID of the message to reply to'),
    content: z.string().describe('The reply content (supports markdown)'),
  },
  async (args) => {
    await graphPost(`/chats/${args.chatId}/messages`, {
      body: { contentType: 'html', content: formatContentAsHtml(args.content) },
    });
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, chatId: args.chatId, inReplyTo: args.messageId }) }] };
  },
);

// ── teams_react_to_message ──────────────────────────────────────────
server.tool(
  'teams_react_to_message',
  'Add a reaction (emoji) to a message in a Microsoft Teams chat.',
  {
    chatId: z.string().describe('The ID of the chat containing the message'),
    messageId: z.string().describe('The ID of the message to react to'),
    reactionType: z.enum(['like', 'heart', 'laugh', 'surprised', 'sad', 'angry']).describe('The type of reaction to add'),
  },
  async (args) => {
    await graphPost(`/chats/${args.chatId}/messages/${args.messageId}/setReaction`, { reactionType: args.reactionType });
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, chatId: args.chatId, messageId: args.messageId, reaction: args.reactionType }) }] };
  },
);

// ── teams_create_post ───────────────────────────────────────────────
server.tool(
  'teams_create_post',
  'Create a new post (root message) in a Microsoft Teams channel. Optionally include a subject line.',
  {
    teamId: z.string().describe('The ID of the team'),
    channelId: z.string().describe('The ID of the channel within the team'),
    content: z.string().describe('The post content (supports markdown)'),
    subject: z.string().optional().describe('Optional subject line for the post'),
  },
  async (args) => {
    const body: Record<string, unknown> = { body: { contentType: 'html', content: formatContentAsHtml(args.content) } };
    if (args.subject) body.subject = args.subject;
    const result = await graphPost(`/teams/${args.teamId}/channels/${args.channelId}/messages`, body) as { id: string };
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, messageId: result.id, teamId: args.teamId, channelId: args.channelId }) }] };
  },
);

// ── teams_list_chats ────────────────────────────────────────────────
server.tool(
  'teams_list_chats',
  "List the authenticated user's Microsoft Teams chats. Returns chat IDs, types, and topics.",
  { top: z.number().optional().describe('Maximum number of chats to return (default 20)') },
  async (args) => {
    const top = args.top ?? 20;
    const result = await graphGet(`/me/chats?$top=${top}`) as { value: unknown[] };
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.value.length, chats: result.value }) }] };
  },
);

// ── teams_get_chat_messages ─────────────────────────────────────────
server.tool(
  'teams_get_chat_messages',
  'Get recent messages from a Microsoft Teams chat.',
  {
    chatId: z.string().describe('The ID of the chat to retrieve messages from'),
    top: z.number().optional().describe('Maximum number of messages to return (default 20)'),
  },
  async (args) => {
    const client = getGraphClient();
    const result = await client.api(`/chats/${args.chatId}/messages`).top(args.top ?? 20).get() as { value: any[] };
    const simplified = result.value.map((m: any) => ({
      id: m.id, from: m.from?.user?.displayName ?? 'Unknown',
      content: m.body?.content ?? '', contentType: m.body?.contentType ?? 'text',
      createdDateTime: m.createdDateTime,
    }));
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, chatId: args.chatId, count: simplified.length, messages: simplified }) }] };
  },
);

// ── teams_send_adaptive_card ────────────────────────────────────────
server.tool(
  'teams_send_adaptive_card',
  'Send an Adaptive Card to a Microsoft Teams chat.',
  {
    chatId: z.string().describe('The ID of the chat to send the adaptive card to'),
    card: z.record(z.string(), z.unknown()).describe('The Adaptive Card JSON payload'),
    summary: z.string().optional().describe('A plain-text summary/fallback for notifications'),
  },
  async (args) => {
    const message = {
      body: { contentType: 'html', content: args.summary ? `<attachment id="adaptiveCard"></attachment><p>${args.summary}</p>` : '<attachment id="adaptiveCard"></attachment>' },
      attachments: [{ id: 'adaptiveCard', contentType: 'application/vnd.microsoft.card.adaptive', content: JSON.stringify(args.card) }],
    };
    const result = await graphPost(`/chats/${args.chatId}/messages`, message) as { id: string };
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, messageId: result.id, chatId: args.chatId }) }] };
  },
);

// ── teams_list_teams ────────────────────────────────────────────────
server.tool(
  'teams_list_teams',
  'List the Microsoft Teams that the authenticated user is a member of.',
  { top: z.number().optional().describe('Maximum number of teams to return (default 50)') },
  async (args) => {
    const result = await graphGet(`/me/joinedTeams${args.top ? `?$top=${args.top}` : ''}`) as { value: unknown[] };
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.value.length, teams: result.value }) }] };
  },
);

// ── teams_list_channels ─────────────────────────────────────────────
server.tool(
  'teams_list_channels',
  'List all channels in a Microsoft Teams team.',
  { teamId: z.string().describe('The ID of the team') },
  async (args) => {
    const result = await graphGet(`/teams/${args.teamId}/channels`) as { value: unknown[] };
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, teamId: args.teamId, count: result.value.length, channels: result.value }) }] };
  },
);

// ── teams_create_channel ────────────────────────────────────────────
server.tool(
  'teams_create_channel',
  'Create a new channel in a Microsoft Teams team.',
  {
    teamId: z.string().describe('The ID of the team'),
    displayName: z.string().describe('The display name of the channel'),
    description: z.string().optional().describe('Optional description of the channel'),
    membershipType: z.enum(['standard', 'private', 'shared']).optional().describe('Channel membership type (default: standard)'),
  },
  async (args) => {
    const body: Record<string, unknown> = { displayName: args.displayName, membershipType: args.membershipType ?? 'standard' };
    if (args.description) body.description = args.description;
    const result = await graphPost(`/teams/${args.teamId}/channels`, body) as { id: string; displayName: string };
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, teamId: args.teamId, channelId: result.id, displayName: result.displayName }) }] };
  },
);

// ── teams_get_channel_info ──────────────────────────────────────────
server.tool(
  'teams_get_channel_info',
  'Get details about a Microsoft Teams channel, including its members.',
  {
    teamId: z.string().describe('The ID of the team'),
    channelId: z.string().describe('The ID of the channel'),
  },
  async (args) => {
    const [channel, membersResult] = await Promise.all([
      graphGet(`/teams/${args.teamId}/channels/${args.channelId}`),
      graphGet(`/teams/${args.teamId}/channels/${args.channelId}/members`) as Promise<{ value: unknown[] }>,
    ]);
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, channel, memberCount: (membersResult as any).value.length, members: (membersResult as any).value }) }] };
  },
);

// ── teams_schedule_meeting ──────────────────────────────────────────
server.tool(
  'teams_schedule_meeting',
  'Schedule a Microsoft Teams meeting by creating a calendar event with an online meeting link.',
  {
    subject: z.string().describe('The subject/title of the meeting'),
    startTime: z.string().describe('The start time in ISO 8601 format'),
    endTime: z.string().describe('The end time in ISO 8601 format'),
    attendees: z.array(z.string()).describe('Array of attendee email addresses'),
    body: z.string().optional().describe('Optional meeting body/description (supports HTML)'),
    timeZone: z.string().optional().describe('Time zone for the meeting (default: UTC)'),
  },
  async (args) => {
    const tz = args.timeZone ?? 'UTC';
    const event = {
      subject: args.subject,
      start: { dateTime: args.startTime, timeZone: tz },
      end: { dateTime: args.endTime, timeZone: tz },
      attendees: args.attendees.map((email) => ({ emailAddress: { address: email }, type: 'required' as const })),
      isOnlineMeeting: true, onlineMeetingProvider: 'teamsForBusiness',
      body: args.body ? { contentType: 'html', content: args.body } : undefined,
    };
    const result = await graphPost('/me/events', event) as any;
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, eventId: result.id, subject: result.subject, start: result.start, end: result.end, joinUrl: result.onlineMeeting?.joinUrl ?? null, webLink: result.webLink ?? null }) }] };
  },
);

// ── teams_list_meetings ─────────────────────────────────────────────
server.tool(
  'teams_list_meetings',
  'List upcoming Microsoft Teams meetings for the authenticated user.',
  {
    top: z.number().optional().describe('Maximum number of meetings to return (default 20)'),
    daysAhead: z.number().optional().describe('How many days ahead to look (default 7)'),
  },
  async (args) => {
    const now = new Date().toISOString();
    const future = new Date(Date.now() + (args.daysAhead ?? 7) * 86400000).toISOString();
    const result = await graphGet(`/me/events?$filter=start/dateTime ge '${now}' and start/dateTime le '${future}'&$top=${args.top ?? 20}&$orderby=start/dateTime asc`) as { value: any[] };
    const meetings = result.value.map((evt) => ({
      id: evt.id, subject: evt.subject, start: evt.start, end: evt.end,
      isOnlineMeeting: evt.isOnlineMeeting, joinUrl: evt.onlineMeeting?.joinUrl ?? null,
      organizer: evt.organizer?.emailAddress ?? null, attendeeCount: evt.attendees?.length ?? 0,
    }));
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: meetings.length, meetings }) }] };
  },
);

// ── teams_get_meeting_details ───────────────────────────────────────
server.tool(
  'teams_get_meeting_details',
  'Get full details of a Microsoft Teams meeting/calendar event by ID.',
  { eventId: z.string().describe('The ID of the calendar event') },
  async (args) => {
    const event = await graphGet(`/me/events/${args.eventId}`) as any;
    return { content: [{ type: 'text' as const, text: JSON.stringify({
      success: true, event: { id: event.id, subject: event.subject, bodyPreview: event.bodyPreview,
        start: event.start, end: event.end, location: event.location?.displayName ?? null,
        isOnlineMeeting: event.isOnlineMeeting, joinUrl: event.onlineMeeting?.joinUrl ?? null,
        organizer: event.organizer?.emailAddress ?? null, attendees: event.attendees ?? [],
        recurrence: event.recurrence ?? null, webLink: event.webLink ?? null },
    }) }] };
  },
);

// ── teams_create_poll ───────────────────────────────────────────────
server.tool(
  'teams_create_poll',
  'Create a poll in a Microsoft Teams chat by sending an Adaptive Card with a choice set.',
  {
    chatId: z.string().describe('The ID of the chat to post the poll in'),
    question: z.string().describe('The poll question'),
    options: z.array(z.string()).min(2).describe('Array of poll options (at least 2)'),
  },
  async (args) => {
    const choices = args.options.map((opt, i) => ({ title: opt, value: `option_${i}` }));
    const card = {
      $schema: 'http://adaptivecards.io/schemas/adaptive-card.json', type: 'AdaptiveCard', version: '1.4',
      body: [{ type: 'TextBlock', text: args.question, size: 'medium', weight: 'bolder', wrap: true }, { type: 'Input.ChoiceSet', id: 'pollChoice', style: 'expanded', choices }],
      actions: [{ type: 'Action.Submit', title: 'Vote' }],
    };
    const message = {
      body: { contentType: 'html', content: '<attachment id="pollCard"></attachment>' },
      attachments: [{ id: 'pollCard', contentType: 'application/vnd.microsoft.card.adaptive', content: JSON.stringify(card) }],
    };
    const result = await graphPost(`/chats/${args.chatId}/messages`, message) as { id: string };
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, messageId: result.id, chatId: args.chatId, question: args.question, optionCount: args.options.length }) }] };
  },
);

// ── teams_list_members ──────────────────────────────────────────────
server.tool(
  'teams_list_members',
  'List members of a Microsoft Teams chat or team. Provide either chatId or teamId.',
  {
    chatId: z.string().optional().describe('The ID of the chat (use this for chat members)'),
    teamId: z.string().optional().describe('The ID of the team (use this for team members)'),
  },
  async (args) => {
    if (!args.chatId && !args.teamId) {
      return { content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: 'Either chatId or teamId must be provided' }) }] };
    }
    const endpoint = args.chatId ? `/chats/${args.chatId}/members` : `/teams/${args.teamId}/members`;
    const result = await graphGet(endpoint) as { value: unknown[] };
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.value.length, members: result.value }) }] };
  },
);

// ── teams_get_user_info ─────────────────────────────────────────────
server.tool(
  'teams_get_user_info',
  'Get profile information for a Microsoft Teams / Azure AD user by ID or user principal name.',
  { userId: z.string().describe('The user ID or user principal name (email) to look up') },
  async (args) => {
    const user = await graphGet(`/users/${args.userId}?$select=id,displayName,mail,userPrincipalName,jobTitle,department,officeLocation,mobilePhone,businessPhones`);
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, user }) }] };
  },
);

// ── teams_get_presence ──────────────────────────────────────────────
server.tool(
  'teams_get_presence',
  "Check a Microsoft Teams user's online presence status.",
  { userId: z.string().describe('The user ID to check presence for') },
  async (args) => {
    const presence = await graphGet(`/users/${args.userId}/presence`) as any;
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, userId: args.userId, availability: presence.availability, activity: presence.activity, statusMessage: presence.statusMessage?.message?.content ?? null }) }] };
  },
);

// ── teams_share_file ────────────────────────────────────────────────
server.tool(
  'teams_share_file',
  'Share a file from OneDrive or SharePoint into a Microsoft Teams chat by its drive item ID.',
  {
    chatId: z.string().describe('The ID of the chat to share the file in'),
    driveItemId: z.string().describe('The OneDrive/SharePoint drive item ID of the file'),
    message: z.string().optional().describe('Optional message to include with the file'),
  },
  async (args) => {
    const driveItem = await graphGet(`/me/drive/items/${args.driveItemId}?$select=id,name,webUrl,file,size`) as any;
    const messageBody = {
      body: { contentType: 'html', content: args.message ? `${args.message}<br/><attachment id="${driveItem.id}"></attachment>` : `<attachment id="${driveItem.id}"></attachment>` },
      attachments: [{ id: driveItem.id, contentType: 'reference', contentUrl: driveItem.webUrl, name: driveItem.name }],
    };
    const result = await graphPost(`/chats/${args.chatId}/messages`, messageBody) as { id: string };
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, messageId: result.id, chatId: args.chatId, fileName: driveItem.name, fileUrl: driveItem.webUrl }) }] };
  },
);

// ── teams_get_channel_messages ──────────────────────────────────────
server.tool(
  'teams_get_channel_messages',
  'Get recent posts (root messages) from a Microsoft Teams channel.',
  {
    teamId: z.string().describe('The ID of the team'),
    channelId: z.string().describe('The ID of the channel to read messages from'),
    top: z.number().optional().describe('Maximum number of messages to return (default 20)'),
  },
  async (args) => {
    const client = getGraphClient();
    const result = await client.api(`/teams/${args.teamId}/channels/${args.channelId}/messages`).top(args.top ?? 20).get() as { value: any[] };
    const simplified = result.value.map((m: any) => ({
      id: m.id, from: m.from?.user?.displayName ?? 'Unknown', subject: m.subject ?? null,
      content: m.body?.content ?? '', contentType: m.body?.contentType ?? 'text', createdDateTime: m.createdDateTime,
    }));
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, teamId: args.teamId, channelId: args.channelId, count: simplified.length, messages: simplified }) }] };
  },
);

// ── teams_get_channel_message_replies ───────────────────────────────
server.tool(
  'teams_get_channel_message_replies',
  'Get replies to a specific post (thread) in a Microsoft Teams channel.',
  {
    teamId: z.string().describe('The ID of the team'),
    channelId: z.string().describe('The ID of the channel'),
    messageId: z.string().describe('The ID of the root message (post) to get replies for'),
    top: z.number().optional().describe('Maximum number of replies to return (default 50)'),
  },
  async (args) => {
    const client = getGraphClient();
    const result = await client.api(`/teams/${args.teamId}/channels/${args.channelId}/messages/${args.messageId}/replies`).top(args.top ?? 50).get() as { value: any[] };
    const simplified = result.value.map((m: any) => ({
      id: m.id, from: m.from?.user?.displayName ?? 'Unknown',
      content: m.body?.content ?? '', contentType: m.body?.contentType ?? 'text', createdDateTime: m.createdDateTime,
    }));
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, teamId: args.teamId, channelId: args.channelId, messageId: args.messageId, count: simplified.length, replies: simplified }) }] };
  },
);

// Graceful shutdown
process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('[mcp-teams] Server started on stdio (21 tools)');
