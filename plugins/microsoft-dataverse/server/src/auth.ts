/**
 * Dataverse auth for the Dataverse MCP server.
 *
 * Uses client-credential OAuth via MSAL.
 * Reads credentials from env vars: DATAVERSE_CLIENT_ID, DATAVERSE_CLIENT_SECRET,
 * DATAVERSE_TENANT_ID, DATAVERSE_ENVIRONMENT_URL
 */

import { ConfidentialClientApplication } from '@azure/msal-node';

interface Credentials {
  clientId: string;
  clientSecret: string;
  tenantId: string;
  environmentUrl: string;
}

let cca: ConfidentialClientApplication | null = null;
let envUrl: string = '';

function loadCredentials(): Credentials {
  const clientId = process.env.DATAVERSE_CLIENT_ID;
  const clientSecret = process.env.DATAVERSE_CLIENT_SECRET;
  const tenantId = process.env.DATAVERSE_TENANT_ID;
  const environmentUrl = process.env.DATAVERSE_ENVIRONMENT_URL;
  if (!clientId || !clientSecret || !tenantId || !environmentUrl) {
    throw new Error('Dataverse credentials not configured. Set DATAVERSE_CLIENT_ID, DATAVERSE_CLIENT_SECRET, DATAVERSE_TENANT_ID, DATAVERSE_ENVIRONMENT_URL.');
  }
  return { clientId, clientSecret, tenantId, environmentUrl };
}

function initCca(): void {
  if (cca) return;
  const creds = loadCredentials();
  envUrl = creds.environmentUrl;
  cca = new ConfidentialClientApplication({
    auth: {
      clientId: creds.clientId,
      clientSecret: creds.clientSecret,
      authority: `https://login.microsoftonline.com/${creds.tenantId}`,
    },
  });
}

async function getToken(): Promise<string> {
  initCca();
  const response = await cca!.acquireTokenByClientCredential({ scopes: [`${envUrl}/.default`] });
  if (!response?.accessToken) throw new Error('Failed to acquire Dataverse access token');
  return response.accessToken;
}

export function getEnvironmentUrl(): string {
  initCca();
  return envUrl;
}

export async function dvRequest<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = await getToken();
  const { method = 'GET', body } = options;
  const res = await fetch(`${getEnvironmentUrl()}/api/data/v9.2${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      'OData-MaxVersion': '4.0',
      'OData-Version': '4.0',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Dataverse ${method} ${path} failed: ${res.status} - ${errorText.substring(0, 200)}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/**
 * Also export a Graph client getter for tools that need both Dataverse and Graph
 * (e.g., createDocumentLocation which creates SharePoint folders).
 */
export { getToken };
