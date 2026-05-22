# Notion Setup

## 1. Create the database

Create a new page in your workspace, then add a `Database — Full page` and name it `Business English Podcast`.

Add these properties exactly:

| Property name | Type | Notes |
|---|---|---|
| Title | Title (default) | Rename the default Name property to `Title` |
| Published Date | Date | |
| Source URL | URL | |
| Status | Select | Add options: `Processed`, `Failed` |
| Apple Podcast | URL | |
| Spotify | URL | |
| Imported At | Created time | |

## 2. Create the integration

1. Open `https://www.notion.so/profile/integrations`
2. Click `New integration`
3. Name: `Business English Pipeline`
4. Associated workspace: pick yours
5. Capabilities: Read content, Update content, Insert content
6. Save → copy the `Internal Integration Secret` (starts with `secret_` or `ntn_`)

## 3. Connect the integration to the database

1. Open the database page in Notion
2. Click `...` (top right) → `Connections` → `+ Add connection`
3. Select `Business English Pipeline`

> Skipping this step makes Notion API return 404. It's the most common trap.

## 4. Note the database ID

The URL of the database page looks like:
`https://www.notion.so/<workspace>/<32-hex-char-id>?v=<view-id>`

Copy the 32-hex part — that's the database ID you'll paste into n8n.
