# Workflow

`business-english-pipeline.json` is the pre-built n8n workflow.

## Importing

In n8n: Sidebar → Workflows → Import from File → pick this JSON.

## After import — required edits

1. **Notion credential** — both HTTP Request nodes (`HTTP Query Notion DB` and `HTTP Create Notion Page`):
   - Open the node, scroll to Credential for Notion API → select your `Notion API` credential
2. **Database ID** — search the workflow JSON for `REPLACE_WITH_DATABASE_ID` and replace both occurrences with your Notion database ID from `docs/setup-notion.md` step 4. You can edit in-node:
   - `HTTP Query Notion DB` → URL field → replace the placeholder in the path
   - `HTTP Create Notion Page` → JSON Body → replace the placeholder
3. Save the workflow

## First test

- Click `Execute Workflow` (top right)
- Expect 1-10 new pages in your Notion DB
- Run again → expect 0 new pages (de-dup works)

## Activate

Toggle `Active` (top right). Schedule fires every 6 hours.
