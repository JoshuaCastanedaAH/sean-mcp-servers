#!/usr/bin/env node
/**
 * mcp-dataverse — Standalone MCP server for Dataverse operations.
 *
 * Provides 14 tools for AI Studio configuration, user pools, agent records, connectors.
 * Auth: Client credentials OAuth via MSAL.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { dvRequest, getEnvironmentUrl } from './auth.js';

const server = new McpServer({ name: 'mcp-dataverse', version: '1.0.0' });

const AISTUDIO_CONFIG_ID = process.env.AISTUDIO_CONFIGURATION_ID ?? '';
const CONNECTION_REFS_SOLUTION_ID = process.env.AISTUDIO_CONNECTION_REFERENCES_SOLUTION_ID ?? '';

// Helper to get pool users
async function getPoolUsers(field: string) {
  const cfg = await dvRequest<any>(`/smb_aistudioconfigurations(${AISTUDIO_CONFIG_ID})?$select=${field}`);
  const userIds = (cfg[field] ?? '').split(',').map((s: string) => s.trim()).filter(Boolean);
  const users = [];
  for (const id of userIds) {
    try {
      const user = await dvRequest<any>(`/systemusers(${id})?$select=systemuserid,fullname,internalemailaddress`);
      users.push(user);
    } catch {}
  }
  return users;
}

// ── Pool Users ──────────────────────────────────────────────────────
server.tool('dataverse_get_analyzer_pool', 'Get users in the Analyzer Pool.', {}, async () => {
  const users = await getPoolUsers('smb_analyzerpool');
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, poolType: 'Analyzer Pool', count: users.length, users: users.map((u: any) => ({ id: u.systemuserid, name: u.fullname, email: u.internalemailaddress })) }) }] };
});

server.tool('dataverse_get_maker_pool', 'Get users in the Maker Pool.', {}, async () => {
  const users = await getPoolUsers('smb_makerpool');
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, poolType: 'Maker Pool', count: users.length, users: users.map((u: any) => ({ id: u.systemuserid, name: u.fullname, email: u.internalemailaddress })) }) }] };
});

server.tool('dataverse_get_tester_pool', 'Get users in the Tester Pool.', {}, async () => {
  const users = await getPoolUsers('smb_testerpool');
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, poolType: 'Tester Pool', count: users.length, users: users.map((u: any) => ({ id: u.systemuserid, name: u.fullname, email: u.internalemailaddress })) }) }] };
});

// ── Scheduling Config ───────────────────────────────────────────────
server.tool('dataverse_get_user_story_scheduling_config', 'Get user story creation scheduling config.', {}, async () => {
  const cfg = await dvRequest<any>(`/smb_aistudioconfigurations(${AISTUDIO_CONFIG_ID})`);
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, immediateUserStoryCreation: cfg.smb_immediateuserstorycreation ?? false, userStoryCreationSchedule: cfg.smb_userstorycreationschedule ?? null }) }] };
});

server.tool('dataverse_get_build_scheduling_config', 'Get agent build scheduling config.', {}, async () => {
  const cfg = await dvRequest<any>(`/smb_aistudioconfigurations(${AISTUDIO_CONFIG_ID})`);
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, immediateBuild: cfg.smb_immediatebuild ?? false, buildSchedule: cfg.smb_buildschedule ?? null }) }] };
});

// ── Connection References ───────────────────────────────────────────
server.tool('dataverse_get_connection_references', 'Get connection references from the template solution.', {}, async () => {
  const refs = await dvRequest<any>(`/connectionreferences?$filter=solutionid eq '${CONNECTION_REFS_SOLUTION_ID}'`);
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: refs.value?.length ?? 0, connectionReferences: refs.value }) }] };
});

// ── Custom Connectors ───────────────────────────────────────────────
server.tool('dataverse_get_custom_connectors', 'List all custom connectors.', {}, async () => {
  const result = await dvRequest<any>('/connectors?$select=connectorid,name,displayname,description,connectorinternalid');
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.value?.length ?? 0, customConnectors: result.value }) }] };
});

server.tool('dataverse_get_custom_connector', 'Get details of a specific custom connector.', {
  connectorId: z.string().describe('Connector ID (GUID)'),
}, async (args) => {
  try {
    const connector = await dvRequest<any>(`/connectors(${args.connectorId})`);
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, connector }) }] };
  } catch { return { content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: `Connector ${args.connectorId} not found` }) }] }; }
});

// ── Agent Records ───────────────────────────────────────────────────
server.tool('dataverse_get_agent_record', 'Get an agent record by user story ID or search.', {
  userStoryId: z.string().optional().describe('ADO user story ID'),
  search: z.string().optional().describe('Search by name or link'),
}, async (args) => {
  if (!args.userStoryId && !args.search) return { content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: 'Provide userStoryId or search' }) }] };
  if (args.userStoryId) {
    try {
      const agent = await dvRequest<any>(`/smb_agents(smb_userstoryid='${args.userStoryId}')`);
      return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, agent }) }] };
    } catch { return { content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: `Agent not found for user story ${args.userStoryId}` }) }] }; }
  }
  const result = await dvRequest<any>(`/smb_agents?$filter=contains(smb_name,'${args.search}') or contains(smb_userstorylink,'${args.search}')&$top=10`);
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: result.value?.length ?? 0, agents: result.value }) }] };
});

server.tool('dataverse_create_agent_record', 'Create a new agent record.', {
  name: z.string(), description: z.string(), agentType: z.number(), buildStatus: z.number(),
  userStoryId: z.string(), userStoryLink: z.string(), tags: z.string().optional(),
  makerId: z.string().optional(), analyzerId: z.string().optional(),
  copilotName: z.string().optional(), copilotSchemaName: z.string().optional(),
}, async (args) => {
  const body: Record<string, unknown> = {
    smb_name: args.name, smb_description: args.description.substring(0, 4000),
    smb_agenttype: args.agentType, statuscode: args.buildStatus,
    smb_userstoryid: args.userStoryId, smb_userstorylink: args.userStoryLink,
  };
  if (args.tags) body.smb_tags = args.tags;
  if (args.copilotName) body.smb_copilotname = args.copilotName;
  if (args.copilotSchemaName) body.smb_copilotschemaname = args.copilotSchemaName;
  if (args.makerId) body['smb_Maker@odata.bind'] = `/systemusers(${args.makerId})`;
  if (args.analyzerId) body['smb_Analyzer@odata.bind'] = `/systemusers(${args.analyzerId})`;
  const agent = await dvRequest<any>('/smb_agents', { method: 'POST', body });
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, agent }) }] };
});

server.tool('dataverse_update_agent_record', 'Update an agent record.', {
  userStoryId: z.string(), name: z.string().optional(), description: z.string().optional(),
  tags: z.string().optional(), buildStatus: z.number().optional(),
  makerId: z.string().optional(), analyzerId: z.string().optional(),
  copilotName: z.string().optional(), copilotSchemaName: z.string().optional(),
  copilotStudioLink: z.string().optional(), microsoft365Link: z.string().optional(), microsoftTeamsLink: z.string().optional(),
}, async (args) => {
  const body: Record<string, unknown> = {};
  if (args.name !== undefined) body.smb_name = args.name;
  if (args.description !== undefined) body.smb_description = args.description.substring(0, 4000);
  if (args.tags !== undefined) body.smb_tags = args.tags;
  if (args.buildStatus !== undefined) body.statuscode = args.buildStatus;
  if (args.copilotName !== undefined) body.smb_copilotname = args.copilotName;
  if (args.copilotSchemaName !== undefined) body.smb_copilotschemaname = args.copilotSchemaName;
  if (args.copilotStudioLink !== undefined) body.smb_copilotstudiolink = args.copilotStudioLink;
  if (args.microsoft365Link !== undefined) body.smb_microsoft365link = args.microsoft365Link;
  if (args.microsoftTeamsLink !== undefined) body.smb_microsoftteamslink = args.microsoftTeamsLink;
  if (args.makerId !== undefined) body['smb_Maker@odata.bind'] = `/systemusers(${args.makerId})`;
  if (args.analyzerId !== undefined) body['smb_Analyzer@odata.bind'] = `/systemusers(${args.analyzerId})`;
  await dvRequest(`/smb_agents(smb_userstoryid='${args.userStoryId}')`, { method: 'PATCH', body });
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, userStoryId: args.userStoryId }) }] };
});

server.tool('dataverse_delete_agent_record', 'Delete an agent record by user story ID.', {
  userStoryId: z.string(),
}, async (args) => {
  try {
    await dvRequest(`/smb_agents(smb_userstoryid='${args.userStoryId}')`, { method: 'DELETE' });
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, userStoryId: args.userStoryId }) }] };
  } catch { return { content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: `Agent not found for user story ${args.userStoryId}` }) }] }; }
});

// ── Document Locations ──────────────────────────────────────────────
server.tool('dataverse_get_agent_document_location', 'Get SharePoint document location for an agent.', {
  userStoryId: z.string(),
}, async (args) => {
  try {
    const agent = await dvRequest<any>(`/smb_agents(smb_userstoryid='${args.userStoryId}')?$select=smb_agentid`);
    const locations = await dvRequest<any>(`/sharepointdocumentlocations?$filter=regardingobjectid_smb_agent/smb_agentid eq '${agent.smb_agentid}'`);
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: locations.value?.length ?? 0, locations: locations.value }) }] };
  } catch (err) {
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: err instanceof Error ? err.message : String(err) }) }] };
  }
});

server.tool('dataverse_create_document_location', 'Create SharePoint document location for an agent.', {
  userStoryId: z.string(), agentName: z.string(),
}, async (args) => {
  try {
    const agent = await dvRequest<any>(`/smb_agents(smb_userstoryid='${args.userStoryId}')?$select=smb_agentid`);
    const folderName = args.agentName.replace(/[~#%&*:<>?/\\{|}."\[\]]/g, '-').replace(/-+/g, '-');
    const location = await dvRequest<any>('/sharepointdocumentlocations', {
      method: 'POST',
      body: {
        name: folderName,
        relativeurl: folderName,
        'regardingobjectid_smb_agent@odata.bind': `/smb_agents(${agent.smb_agentid})`,
      },
    });
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, location }) }] };
  } catch (err) {
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: err instanceof Error ? err.message : String(err) }) }] };
  }
});

process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('[mcp-dataverse] Server started on stdio (14 tools)');
