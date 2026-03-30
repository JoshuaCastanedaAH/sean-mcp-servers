# MCP Memory Server

MCP server for long-term semantic memory using Qdrant vector database. Provides 2 tools for storing and searching memories.

## Tools

| Tool | Description |
|------|-------------|
| `memory_store` | Store content with optional metadata to long-term memory |
| `memory_search` | Search memories using semantic similarity |

## How It Works

- Stores text as vector embeddings in a Qdrant collection (`memories`)
- Uses an external embedding API to generate 1536-dimensional vectors
- Falls back to a hash-based pseudo-embedding for development (no external API needed)
- Supports metadata on stored memories for filtering and context

## Authentication

| Env Var | Required | Description |
|---------|----------|-------------|
| `QDRANT_URL` | No | Qdrant URL (default: `http://localhost:6333`) |
| `QDRANT_API_KEY` | No | Qdrant API key (for Qdrant Cloud) |
| `EMBEDDING_API_URL` | No | Embedding endpoint (default: `http://localhost:3000/api/embeddings`) |

The embedding endpoint should accept `POST { text: string }` and return `{ embedding: number[] }` with a 1536-dimensional vector.

### Running Qdrant locally

```bash
docker run -p 6333:6333 qdrant/qdrant
```

## Setup

```bash
npm install && npm run build
```

### MCP config

```json
{
  "mcpServers": {
    "memory": {
      "command": "node",
      "args": ["./servers/memory/dist/index.js"],
      "env": {
        "QDRANT_URL": "http://localhost:6333",
        "EMBEDDING_API_URL": "http://localhost:3000/api/embeddings"
      }
    }
  }
}
```
