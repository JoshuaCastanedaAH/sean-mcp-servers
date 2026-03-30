#!/usr/bin/env node
/**
 * mcp-memory — Standalone MCP server for long-term memory operations.
 *
 * Provides 2 tools: memory_store, memory_search.
 * Connects to Qdrant for vector storage.
 * Env vars: QDRANT_URL, QDRANT_API_KEY, EMBEDDING_API_URL.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { QdrantClient } from '@qdrant/js-client-rest';
import { randomUUID } from 'crypto';

const COLLECTION_NAME = 'memories';
const VECTOR_SIZE = 1536;
const QDRANT_URL = process.env.QDRANT_URL ?? 'http://localhost:6333';
const QDRANT_API_KEY = process.env.QDRANT_API_KEY;
const EMBEDDING_API_URL = process.env.EMBEDDING_API_URL ?? 'http://localhost:3000/api/embeddings';

const qdrant = new QdrantClient({ url: QDRANT_URL, apiKey: QDRANT_API_KEY || undefined });

// Ensure collection exists
try {
  await qdrant.getCollection(COLLECTION_NAME);
} catch {
  await qdrant.createCollection(COLLECTION_NAME, { vectors: { size: VECTOR_SIZE, distance: 'Cosine' } });
  console.error(`[mcp-memory] Created collection ${COLLECTION_NAME}`);
}

/**
 * Generate embeddings via the external embedding API, or fallback to
 * a simple hash-based pseudo-embedding for development.
 */
async function embed(text: string): Promise<number[]> {
  try {
    const response = await fetch(EMBEDDING_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    if (response.ok) {
      const data = await response.json() as { embedding: number[] };
      return data.embedding;
    }
  } catch {
    // Fallback: simple hash-based pseudo-embedding (for dev only)
  }

  // Pseudo-embedding fallback
  const hash = new Array(VECTOR_SIZE).fill(0);
  for (let i = 0; i < text.length; i++) {
    hash[i % VECTOR_SIZE] += text.charCodeAt(i) / 1000;
  }
  const mag = Math.sqrt(hash.reduce((s, v) => s + v * v, 0)) || 1;
  return hash.map(v => v / mag);
}

const server = new McpServer({ name: 'mcp-memory', version: '1.0.0' });

// ── memory_store ────────────────────────────────────────────────────
server.tool('memory_store', 'Save information to long-term memory for future conversations.', {
  content: z.string().describe('The content to store'),
  metadata: z.record(z.string(), z.unknown()).optional().describe('Optional metadata'),
}, async (args) => {
  const id = randomUUID();
  const embedding = await embed(args.content);
  await qdrant.upsert(COLLECTION_NAME, {
    points: [{
      id,
      vector: embedding,
      payload: { content: args.content, type: 'explicit_memory', ...(args.metadata ?? {}), createdAt: new Date().toISOString() },
    }],
  });
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, memoryId: id, message: 'Memory stored successfully.' }) }] };
});

// ── memory_search ───────────────────────────────────────────────────
server.tool('memory_search', 'Search long-term memory using semantic similarity.', {
  query: z.string().describe('Search query'),
  limit: z.number().optional().describe('Max results (default 5)'),
}, async (args) => {
  const embedding = await embed(args.query);
  const results = await qdrant.search(COLLECTION_NAME, {
    vector: embedding,
    limit: args.limit ?? 5,
    with_payload: true,
  });
  const formatted = results.map((r) => ({
    id: r.id,
    score: r.score,
    content: (r.payload as any)?.content,
    metadata: r.payload,
  }));
  return { content: [{ type: 'text' as const, text: JSON.stringify({ success: true, count: formatted.length, results: formatted }) }] };
});

process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('[mcp-memory] Server started on stdio (2 tools)');
