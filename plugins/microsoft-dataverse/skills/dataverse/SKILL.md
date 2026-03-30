---
name: dataverse
description: Microsoft Dataverse operations — manage entities, agent records, custom connectors, connection references, and document locations via the Dataverse Web API
---

# Dataverse

## When to Use

- User asks about Dataverse entities, tables, or records
- User wants to manage agent records (create, update, delete, search)
- User needs custom connector information
- User asks about connection references or configuration
- User mentions Power Platform, Dynamics, or Dataverse

## Instructions

### Agent Record Management

Agent records track AI agents through their lifecycle:

1. **Create** — `dataverse_create_agent_record` with name, description, type, build status, and user story link
2. **Search** — `dataverse_get_agent_record` by user story ID or keyword search
3. **Update** — `dataverse_update_agent_record` to change status, assignees, or links
4. **Delete** — `dataverse_delete_agent_record` by user story ID

### Document Locations

SharePoint document locations link agents to their file storage:
- `dataverse_get_agent_document_location` — find existing location
- `dataverse_create_document_location` — create new SharePoint folder link

### User Pools

Three pools manage team assignments:
- `dataverse_get_analyzer_pool` — users who analyze requirements
- `dataverse_get_maker_pool` — users who build agents
- `dataverse_get_tester_pool` — users who test agents

## Tools

### Configuration
- `dataverse_get_analyzer_pool` — Get Analyzer Pool users
- `dataverse_get_maker_pool` — Get Maker Pool users
- `dataverse_get_tester_pool` — Get Tester Pool users
- `dataverse_get_user_story_scheduling_config` — Get scheduling config
- `dataverse_get_build_scheduling_config` — Get build scheduling config
- `dataverse_get_connection_references` — Get solution connection references

### Connectors
- `dataverse_get_custom_connectors` — List all custom connectors
- `dataverse_get_custom_connector` — Get connector details by ID

### Agent Records
- `dataverse_get_agent_record` — Get agent by user story ID or search
- `dataverse_create_agent_record` — Create a new agent record
- `dataverse_update_agent_record` — Update an agent record
- `dataverse_delete_agent_record` — Delete an agent record

### Document Locations
- `dataverse_get_agent_document_location` — Get SharePoint document location
- `dataverse_create_document_location` — Create document location for an agent
