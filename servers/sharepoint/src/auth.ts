/**
 * Graph OAuth auth for the SharePoint MCP server.
 *
 * Reads credentials from environment variables.
 * Handles token refresh via the Microsoft identity platform.
 * Env vars: GRAPH_ACCESS_TOKEN, GRAPH_REFRESH_TOKEN, GRAPH_CLIENT_ID, GRAPH_TENANT_ID
 */

import { Client } from '@microsoft/microsoft-graph-client';

let graphClient: Client | null = null;
let cachedToken: string | null = null;
let tokenExpiresAt: number = 0;

function getInitialToken(): string {
  const token = process.env.GRAPH_ACCESS_TOKEN;
  if (!token) {
    throw new Error(
      'GRAPH_ACCESS_TOKEN not set. Set this env var with a valid Microsoft Graph API access token.'
    );
  }
  return token;
}

async function refreshToken(): Promise<string> {
  const refreshTok = process.env.GRAPH_REFRESH_TOKEN;
  const clientId = process.env.GRAPH_CLIENT_ID;
  const tenantId = process.env.GRAPH_TENANT_ID;
  if (!refreshTok || !clientId || !tenantId) {
    return getInitialToken();
  }

  try {
    const response = await fetch(
      `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          grant_type: 'refresh_token',
          refresh_token: refreshTok,
          scope: 'https://graph.microsoft.com/.default offline_access',
        }),
      }
    );

    if (!response.ok) {
      console.error(`[auth] Token refresh failed: ${response.status}`);
      return getInitialToken();
    }

    const data = (await response.json()) as { access_token: string; expires_in: number };
    cachedToken = data.access_token;
    tokenExpiresAt = Date.now() + (data.expires_in - 60) * 1000;
    return data.access_token;
  } catch (err) {
    console.error(`[auth] Token refresh error: ${err}`);
    return getInitialToken();
  }
}

async function getToken(): Promise<string> {
  if (cachedToken && Date.now() < tokenExpiresAt) {
    return cachedToken;
  }

  // Try refresh first if we have a refresh token
  if (process.env.GRAPH_REFRESH_TOKEN) {
    return refreshToken();
  }

  const token = getInitialToken();
  cachedToken = token;
  tokenExpiresAt = Date.now() + 45 * 60 * 1000;
  return token;
}

export function getGraphClient(): Client {
  if (!graphClient) {
    graphClient = Client.initWithMiddleware({
      authProvider: {
        getAccessToken: getToken,
      },
    });
  }
  return graphClient;
}

/**
 * Generic Graph API GET request.
 */
export async function graphGet(endpoint: string): Promise<unknown> {
  return getGraphClient().api(endpoint).get();
}

/**
 * Generic Graph API POST request.
 */
export async function graphPost(endpoint: string, body: unknown): Promise<unknown> {
  return getGraphClient().api(endpoint).post(body);
}

/**
 * Generic Graph API PATCH request.
 */
export async function graphPatch(endpoint: string, body: unknown): Promise<unknown> {
  return getGraphClient().api(endpoint).patch(body);
}

/**
 * Generic Graph API PUT request.
 */
export async function graphPut(endpoint: string, body: unknown): Promise<unknown> {
  return getGraphClient().api(endpoint).put(body);
}

/**
 * Download binary content from a Graph API endpoint.
 */
export async function graphGetBuffer(endpoint: string): Promise<{ buffer: Buffer; contentType: string }> {
  const token = await getToken();

  let url: string;
  if (endpoint.startsWith('http') && !endpoint.includes('graph.microsoft.com')) {
    const encodedUrl = 'u!' + Buffer.from(endpoint).toString('base64url');
    url = `https://graph.microsoft.com/v1.0/shares/${encodedUrl}/driveItem/content`;
  } else if (endpoint.startsWith('http')) {
    url = endpoint;
  } else {
    url = `https://graph.microsoft.com/v1.0${endpoint.startsWith('/') ? endpoint : '/' + endpoint}`;
  }

  const response = await fetch(url, {
    method: 'GET',
    headers: { 'Authorization': `Bearer ${token}` },
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Graph download failed (${response.status}): ${body.substring(0, 200)}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  const contentType = response.headers.get('content-type') ?? 'application/octet-stream';
  return { buffer: Buffer.from(arrayBuffer), contentType };
}

/**
 * Markdown-to-HTML conversion for Teams messages.
 */
export function formatContentAsHtml(content: string): string {
  return content
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/__(.+?)__/g, '<strong>$1</strong>')
    .replace(/(?<=\s|^)\*(?=\S)(.+?)(?<=\S)\*(?=\s|$)/g, '<em>$1</em>')
    .replace(/(?<=\s|^)_(?=\S)(.+?)(?<=\S)_(?=\s|$)/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code>$1</code>')
    .replace(/\n/g, '<br/>');
}
