/**
 * Azure DevOps PAT auth for the DevOps MCP server.
 *
 * Reads credentials from env vars: DEVOPS_PAT, DEVOPS_ORG_URL
 */

let cached: { pat: string; orgUrl: string } | null = null;

function loadCredentials(): { pat: string; orgUrl: string } {
  if (cached) return cached;
  const pat = process.env.DEVOPS_PAT;
  if (!pat) throw new Error('DEVOPS_PAT not set. Set this env var with a valid Azure DevOps Personal Access Token.');
  const orgUrl = process.env.DEVOPS_ORG_URL;
  if (!orgUrl) throw new Error('DEVOPS_ORG_URL not set. Set this env var to your Azure DevOps org URL (e.g. https://dev.azure.com/myorg).');
  cached = { pat, orgUrl };
  return cached;
}

export function getOrgUrl(): string {
  const creds = loadCredentials();
  return creds.orgUrl.replace(/\/+$/, '');
}

export function getHeaders(): Record<string, string> {
  const creds = loadCredentials();
  return {
    'Authorization': `Basic ${Buffer.from(`:${creds.pat}`).toString('base64')}`,
    'Content-Type': 'application/json-patch+json',
  };
}

export function getJsonHeaders(): Record<string, string> {
  const h = getHeaders();
  return { ...h, 'Content-Type': 'application/json' };
}

export async function devopsGet(url: string): Promise<unknown> {
  const response = await fetch(url, { headers: getHeaders() });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`DevOps API error ${response.status}: ${body.substring(0, 200)}`);
  }
  return response.json();
}

export async function devopsPost(url: string, body: unknown, contentType?: string): Promise<unknown> {
  const headers = contentType ? { ...getHeaders(), 'Content-Type': contentType } : getJsonHeaders();
  const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`DevOps API error ${response.status}: ${text.substring(0, 200)}`);
  }
  return response.json();
}

export async function devopsPatch(url: string, body: unknown): Promise<unknown> {
  const response = await fetch(url, { method: 'PATCH', headers: getHeaders(), body: JSON.stringify(body) });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`DevOps API error ${response.status}: ${text.substring(0, 200)}`);
  }
  return response.json();
}

export async function devopsDelete(url: string): Promise<void> {
  const response = await fetch(url, { method: 'DELETE', headers: getHeaders() });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`DevOps API error ${response.status}: ${text.substring(0, 200)}`);
  }
}

export async function devopsPut(url: string, body: unknown, headers?: Record<string, string>): Promise<unknown> {
  const response = await fetch(url, { method: 'PUT', headers: { ...getHeaders(), ...headers }, body: JSON.stringify(body) });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`DevOps API error ${response.status}: ${text.substring(0, 200)}`);
  }
  if (response.status === 204) return {};
  return response.json();
}
