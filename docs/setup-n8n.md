# n8n Setup

Run after `docker compose up` in `docker/`.

## 1. Create Notion credential in n8n

1. Open `http://localhost:5678`
2. Sidebar → `Credentials` → `Create new`
3. Search `Notion API` → select it
4. Paste your Internal Integration Secret from `docs/setup-notion.md` step 2
5. Save

## 2. Build (first time) or Import the workflow

### First-time setup — build it in the n8n UI

`workflow/business-english-pipeline.json` does **not** exist yet. You build the
workflow once in the n8n UI, then export it to create that file.

Follow the **Task 6.1** node-by-node instructions in
`docs/superpowers/plans/2026-05-21-business-english-pipeline.md`. Each node
(Schedule Trigger, RSS Feed Read, Notion `Get Many`, two Code nodes, Notion
`Create Page`) has its full configuration listed in that section.

For the `Parse Post` Code node, paste the entire content of
`parser/parse-html.js` and replace its `module.exports = { ... }` block at the
bottom with:

```javascript
const result = parsePost({
  title: $input.item.json.title,
  link: $input.item.json.link,
  pubDate: $input.item.json.pubDate,
  contentEncoded: $input.item.json['content:encoded'] || $input.item.json.content,
});
return { json: result };
```

Once the workflow runs end-to-end:

1. n8n editor → top-right menu → `Download`
2. Save as `workflow/business-english-pipeline.json` in this repo
3. `git add workflow/ && git commit -m "feat(workflow): n8n RSS → Notion pipeline (v1)"`

### Subsequent setups (e.g. on a fresh machine)

Once the JSON exists in the repo, restoring n8n is just:

1. Sidebar → `Workflows` → `Import from File`
2. Pick `workflow/business-english-pipeline.json`
3. Open the imported workflow

## 3. Wire credentials & IDs

In the imported (or freshly built) workflow:
- Every Notion node → set Credential to the one created in step 1
- Notion `Get Many` and `Create Page` nodes → set Database ID to the value from `docs/setup-notion.md` step 4

## 4. Activate

Toggle `Active` (top right). Schedule Trigger fires every 6 hours.

For manual smoke test: `Execute Workflow` button.
