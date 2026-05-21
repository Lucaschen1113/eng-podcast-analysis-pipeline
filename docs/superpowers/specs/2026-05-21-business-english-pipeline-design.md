# Business English Podcast Analysis Pipeline — Design Spec

- **Date**: 2026-05-21
- **Author**: Lucas Chen
- **Status**: Approved (design phase)

## 1. Goal

每天輪詢 [mjenglishclass.com Business English 類別](https://mjenglishclass.com/category/business-english) 是否有新的 podcast 解析文章。若有，將文章內的 4 個固定區塊（情境對話 Dialogue、三句必背 Takeaway、重點單字 Vocabulary Boost、重點句型 Sentence Patterns）整理寫入個人 Notion Database，作為複習與檢索使用。

## 2. Scope

### In-Scope（v1）

- 自動偵測 Business English 類別新發布的文章
- 抓取並解析 4 個 H2 區塊內容，忠實保留原網站結構（中英並陳）
- 抽取 Apple Podcast 與 Spotify 連結
- 寫入 Notion Database，每篇文章一筆紀錄
- 失敗的單篇仍寫入紀錄並標記 `Status=Failed`
- 本機 Docker 跑 n8n，每 6 小時輪詢一次

### Out-of-Scope（v1 不做）

- AI 加值（翻譯、摘要、flashcard 生成）
- Transcript 區塊抓取
- Email / Slack 失敗通知
- 其他類別（daily-english 等）
- Web UI 設定介面
- n8n credential 版控
- 多 workspace 支援

## 3. Architecture Overview

```
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│ Schedule     │───▶│ RSS Read     │───▶│ Notion Query │
│ Trigger      │    │ (full RSS)   │    │ (已處理URL)  │
│ 每 6 小時    │    │              │    │              │
└──────────────┘    └──────────────┘    └──────┬───────┘
                                                │
                    ┌──────────────┐            ▼
                    │ Notion Create│◀───┌──────────────┐
                    │ Page in DB   │    │ Filter +     │
                    │              │    │ Code 解析    │
                    └──────────────┘    │ HTML→Blocks  │
                                        └──────────────┘
```

- **執行環境**：本機 macOS + Docker Compose 啟動 n8n
- **資料來源**：WordPress RSS Feed（含全文 HTML）
- **儲存**：Notion Database
- **去重依據**：Notion 中已存在的 `Source URL` 屬性

## 4. Notion Database Schema

**Database 名稱**：`Business English Podcast`

| Property | 類型 | 用途 |
|---|---|---|
| Title | Title | 文章標題 |
| Published Date | Date | RSS pubDate |
| Source URL | URL | 原文連結（去重 key） |
| Status | Select (`Processed`, `Failed`) | 處理結果 |
| Apple Podcast | URL | 從文章 anchor 擷取 |
| Spotify | URL | 從文章 anchor 擷取 |
| Imported At | Created time | Notion 自動填 |

**頁面 Body Blocks（固定順序）：**

1. `heading_2` 情境對話 Dialogue + 解析後內容
2. `heading_2` 三句必背 Takeaway + 解析後內容
3. `heading_2` 重點單字 Vocabulary Boost + 解析後內容
4. `heading_2` 重點句型 Sentence Patterns + 解析後內容
5. `heading_2` 🎧 邊聽邊學 + Apple/Spotify bullet list

**設計決定的理由：**

- 4 個區塊放成 page body 而非 properties — 內容長，properties 的 rich text 顯示不適合長文。
- Apple / Spotify 同時做成 property 與 page block — property 方便篩選排序、page block 方便閱讀。
- 不加 Tags property — 全部都是 Business English 同一類，沒額外維度。

## 5. n8n Workflow Detail

### 5.1 節點順序

| # | 節點類型 | 作用 |
|---|---|---|
| 1 | Schedule Trigger | 每 6 小時觸發（時區 Asia/Taipei） |
| 2 | RSS Feed Read | 抓 `https://mjenglishclass.com/category/business-english/feed/` |
| 3 | Notion (Database Page → Get Many) | 撈出 DB 內所有 `Source URL` |
| 4 | Code | 把節點 3 結果整理成 URL Set |
| 5 | Filter | 留下 RSS item.link 不在 URL Set 內的 |
| 6 | Code | HTML → Notion Blocks 解析（核心） |
| 7 | Notion (Database Page → Create) | 建立新頁含 properties + children blocks |

### 5.2 去重策略

每次執行先 Notion API 撈全部已存在的 `Source URL`，本地比對。

**為什麼不用 Notion filter `Source URL = X`：**
- Notion filter 每次只能比對一個 URL → 10 篇 RSS items 要送 10 次 API call
- 撈全部 1 次 + 本地比對 = 更省 API quota
- 預期 DB 上限幾百筆，撈全部很快

### 5.3 錯誤處理

- 節點 6 內 try/catch：解析失敗時建頁面只填 properties + `Status=Failed` + callout block 帶錯誤訊息
- Workflow 設 `On Error: Continue using error output` — 單篇失敗不擋住其他篇
- v1 不接外部通知，靠 n8n UI 的 Executions 頁面看狀態

## 6. HTML → Notion Blocks 解析

### 6.1 H2 區塊識別（用文字匹配）

| H2 文字含 | 對應區塊 |
|---|---|
| 「情境對話」或「Dialogue」 | Dialogue |
| 「三句必背」或「Takeaway」 | Takeaway |
| 「重點單字」或「Vocabulary」 | Vocabulary |
| 「重點句型」或「Sentence Patterns」 | Patterns |

用文字而非 class，網站微調 class 命名仍能跑。

### 6.2 HTML 元素 → Notion Block 對應

| HTML | Notion |
|---|---|
| `<h2>` | `heading_2` |
| `<h3>` | `heading_3` |
| `<h4>` | `heading_3`（Notion 無 h4） |
| `<p>` | `paragraph` |
| `<ul><li>` | `bulleted_list_item` |
| `<ol><li>` | `numbered_list_item` |
| `<blockquote>` | `quote` |
| 折疊式對話 div | `toggle` block |
| `<strong>` / `<b>` | rich_text bold annotation |
| `<em>` / `<i>` | rich_text italic annotation |
| `<a href>` | rich_text with link |
| `<br>` | 換行或拆段 |
| `<img>` | `image` block |
| 不認得的 tag | 取 textContent 當 paragraph |

### 6.3 Apple / Spotify 擷取

掃描 content 內 `<a>`：
- href 含 `podcasts.apple.com` → Apple Podcast URL
- href 含 `open.spotify.com` 或 `spotify.com` → Spotify URL
- 取第一個匹配

### 6.4 Notion API 限制處理

- 單個 rich_text 上限 2000 字 → 超過要切段
- 單次 Create Page 上限 100 children blocks → Code 內檢查，超過先 truncate（未來改用 append blocks 補）
- 巢狀清單深度有限 → 扁平化處理

### 6.5 已知降級

- 自訂 CSS 顏色（紅綠色標）→ 用 ❌ / ✅ emoji 保留語意
- 嵌入式 podcast player → 變成純連結（Apple/Spotify 的 Notion embed 支援不一）
- 折疊式對話 → 用 Notion 原生 `toggle` block 模擬

## 7. Environment Setup

### 7.1 Notion 端

1. 建立 Internal Integration：`notion.so/profile/integrations` → New
   - 名稱：`Business English Pipeline`
2. 建立 Database `Business English Podcast`，加入第 4 段 7 個 properties
3. 在 Database 右上 `...` → `Connections` → 加入剛建的 integration
   - **常見踩雷**：沒做這步 API 會回 404

### 7.2 n8n 端

使用 Docker Compose 啟動，Compose 檔放在 repo `docker/docker-compose.yml`：

```yaml
services:
  n8n:
    image: docker.n8n.io/n8nio/n8n
    restart: unless-stopped
    ports:
      - "5678:5678"
    volumes:
      - ~/.n8n:/home/node/.n8n
    environment:
      - NODE_FUNCTION_ALLOW_EXTERNAL=cheerio
      - GENERIC_TIMEZONE=Asia/Taipei
      - TZ=Asia/Taipei
```

關鍵設定：
- `NODE_FUNCTION_ALLOW_EXTERNAL=cheerio` — 讓 Code 節點能 `require('cheerio')` 做 HTML 解析
- `GENERIC_TIMEZONE=Asia/Taipei` — Schedule Trigger 用台北時間
- volume `~/.n8n` — workflow 與憑證持久化在本機

開 `http://localhost:5678` 設 owner 帳號 → New Credential → Notion API → 貼上 Integration Secret → 匯入 workflow JSON。

### 7.3 Repo 結構

```
eng-podcast-analysis-pipeline/
├── README.md
├── docker/
│   └── docker-compose.yml
├── workflow/
│   └── business-english-pipeline.json   # 匯出版的 n8n workflow
├── docs/
│   ├── setup.md
│   ├── notion-schema.md
│   └── superpowers/
│       └── specs/
│           └── 2026-05-21-business-english-pipeline-design.md
```

### 7.4 敏感資料

- Notion Integration Secret 不進 git，存在 `~/.n8n/` 本機 credential store
- v1 不版控 `~/.n8n/`，純手動備份

## 8. Testing Strategy

| 階段 | 方法 |
|---|---|
| HTML 解析（節點 6） | n8n `Execute Node` 模式丟一篇已知 RSS item 跑，肉眼確認 4 區塊 |
| Workflow dry run | 手動跑完整 workflow，只跑最新 1-2 篇，檢查 Notion 渲染 |
| 去重邏輯 | 連跑兩次同 workflow，第二次應全數過濾 |
| 失敗處理 | 丟一篇缺 H2 的假 HTML，確認 `Status=Failed` 頁面建得出來 |

## 9. Operational Notes

### 9.1 首次執行（回填）

- RSS 通常給最近 10 篇 → 第一次跑會全部寫入
- 等於免費回填最近 10 篇歷史文章
- 若不要回填，第一次跑前手動加占位 row，或在 Code 內加 pubDate filter

### 9.2 日誌與監控

- 用 n8n UI 內建 `Executions` 頁面看每次執行紀錄
- 失敗執行會在 UI 標紅
- v1 無外部通知

### 9.3 已知運作風險

| 風險 | 影響 | 應對 |
|---|---|---|
| Mac 整天關機 | 排程錯過 | 下次開機後靠去重邏輯補抓未處理文章 |
| RSS 結構改變 | 節點 6 解析失敗 | `Status=Failed` 頁面出現 → 視為人工 alert |
| 網站關掉 RSS | Workflow 全失敗 | 切換到方案 B（HTML 爬蟲），需要重新設計節點 2-5 |

## 10. Data Source 選型紀錄

評估過兩個方案，最終選 RSS：

| | RSS Feed (選) | HTML Scrape |
|---|---|---|
| HTTP 次數 | 1 | 1 + N |
| 解析複雜度 | 一次解析 content:encoded | 解析類別頁 + N 篇詳細頁 |
| 穩定性 | WordPress 內建 RSS 結構穩定 | HTML 結構受網站改版影響大 |
| 全文支援 | `<content:encoded>` 含全文 | 各篇都要單獨抓 |

RSS 在所有面向都優於 HTML 爬蟲，唯一風險是網站關掉 RSS（機率低，WordPress 預設開啟）。

## 11. Open Decisions

無 — 所有設計問題已在 brainstorming 階段確認。
