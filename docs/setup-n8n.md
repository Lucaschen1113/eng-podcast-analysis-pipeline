# n8n Setup

Run after `docker compose up` in `docker/`.

## 1. Create Notion credential in n8n

1. Open `http://localhost:5678`
2. Sidebar → `Credentials` → `Create new`
3. Search `Notion API` → select it
4. Paste your Internal Integration Secret from `docs/setup-notion.md` step 2
5. Save

## 2. Import the workflow

1. Sidebar → `Workflows` → `Import from File`
2. Pick `workflow/business-english-pipeline.json`
3. Open the imported workflow

## 3. Wire credentials & IDs

In the imported workflow:
- Every Notion node → set Credential to the one created in step 1
- Notion `Get Many` and `Create Page` nodes → set Database ID to the value from `docs/setup-notion.md` step 4

## 4. Activate

Toggle `Active` (top right). Schedule Trigger fires every 6 hours.

For manual smoke test: `Execute Workflow` button.
