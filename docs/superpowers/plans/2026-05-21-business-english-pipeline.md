# Business English Podcast Pipeline — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a scheduled n8n workflow that polls the MJ English Class business-english RSS feed every 6 hours, parses the four fixed H2 sections (Dialogue / Takeaway / Vocabulary / Patterns) from each new post, and writes them to a Notion database with one page per podcast.

**Architecture:** All parsing logic is written as a standalone Node.js module (`parser/parse-html.js`) developed via TDD. The module's content is then pasted into a single n8n Code node — the rest of the workflow is RSS Read + Notion API config. Tests run against the standalone module so we can iterate without firing the workflow each time. Spec: [docs/superpowers/specs/2026-05-21-business-english-pipeline-design.md](../specs/2026-05-21-business-english-pipeline-design.md).

**Tech Stack:** Node.js (CommonJS, Node 18+), cheerio (HTML parsing), `node:test` (zero-dep test runner), n8n (Docker Compose), Notion API.

---

## Phase 0 — Bootstrap

### Task 0.1: Project scaffold

**Files:**
- Create: `package.json`
- Create: `.gitignore`
- Create: `parser/parse-html.js` (empty stub)
- Create: `parser/parse-html.test.js` (empty stub)

- [ ] **Step 1: Write `package.json`**

```json
{
  "name": "eng-podcast-analysis-pipeline",
  "version": "0.1.0",
  "private": true,
  "description": "Daily Business English podcast → Notion pipeline",
  "scripts": {
    "test": "node --test parser/"
  },
  "dependencies": {
    "cheerio": "^1.0.0"
  },
  "engines": {
    "node": ">=18"
  }
}
```

- [ ] **Step 2: Write `.gitignore`**

```
node_modules/
.DS_Store
*.log
.n8n/
```

- [ ] **Step 3: Create empty parser stub** at `parser/parse-html.js`

```javascript
// parser/parse-html.js
// All exports here also get pasted (minus module.exports) into the n8n Code node.

const cheerio = require('cheerio');

module.exports = {};
```

- [ ] **Step 4: Create empty test stub** at `parser/parse-html.test.js`

```javascript
const test = require('node:test');
const assert = require('node:assert/strict');
const cheerio = require('cheerio');
```

- [ ] **Step 5: Install dependencies**

Run: `npm install`
Expected: `added N packages, found 0 vulnerabilities`, `node_modules/cheerio/` exists.

- [ ] **Step 6: Verify test runner works**

Run: `npm test`
Expected: `tests 0`, `pass 0`, `fail 0` (runner works, no tests yet). Exit code 0.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json .gitignore parser/
git commit -m "chore: scaffold parser module and node:test runner"
```

---

## Phase 1 — Section identification & podcast link extraction

### Task 1.1: `findSections` — locate the 4 H2 sections by text matching

**Files:**
- Modify: `parser/parse-html.js`
- Modify: `parser/parse-html.test.js`

- [ ] **Step 1: Write failing test**

Append to `parser/parse-html.test.js`:

```javascript
const { findSections } = require('./parse-html');

test('findSections identifies all 4 sections by Chinese names', () => {
  const html = `
    <h2>情境對話 Dialogue</h2><p>a</p>
    <h2>三句必背 Takeaway</h2><p>b</p>
    <h2>重點單字 Vocabulary Boost</h2><p>c</p>
    <h2>重點句型 Sentence Patterns</h2><p>d</p>
  `;
  const $ = cheerio.load(html);
  const s = findSections($);
  assert.ok(s.dialogue, 'dialogue');
  assert.ok(s.takeaway, 'takeaway');
  assert.ok(s.vocabulary, 'vocabulary');
  assert.ok(s.patterns, 'patterns');
});

test('findSections matches by English text alone', () => {
  const $ = cheerio.load(
    '<h2>Dialogue</h2><h2>Takeaway</h2><h2>Vocabulary</h2><h2>Sentence Patterns</h2>'
  );
  const s = findSections($);
  assert.ok(s.dialogue && s.takeaway && s.vocabulary && s.patterns);
});

test('findSections returns empty object for unrelated H2', () => {
  const $ = cheerio.load('<h2>Some unrelated heading</h2>');
  assert.deepEqual(findSections($), {});
});
```

- [ ] **Step 2: Run test — verify FAIL**

Run: `npm test`
Expected: tests fail with `findSections is not a function`.

- [ ] **Step 3: Implement minimal `findSections`**

Append to `parser/parse-html.js` (above the `module.exports`):

```javascript
function findSections($) {
  const out = {};
  $('h2').each((_, el) => {
    const text = $(el).text().trim();
    if (/情境對話|Dialogue/i.test(text)) out.dialogue = el;
    else if (/三句必背|Takeaway/i.test(text)) out.takeaway = el;
    else if (/重點單字|Vocabulary/i.test(text)) out.vocabulary = el;
    else if (/重點句型|Sentence Patterns/i.test(text)) out.patterns = el;
  });
  return out;
}
```

Update `module.exports`:

```javascript
module.exports = { findSections };
```

- [ ] **Step 4: Run test — verify PASS**

Run: `npm test`
Expected: 3 tests pass.

- [ ] **Step 5: Commit**

```bash
git add parser/
git commit -m "feat(parser): identify 4 H2 sections by text matching"
```

---

### Task 1.2: `extractApplePodcast` — find Apple Podcast URL

**Files:**
- Modify: `parser/parse-html.js`
- Modify: `parser/parse-html.test.js`

- [ ] **Step 1: Write failing test**

```javascript
const { extractApplePodcast } = require('./parse-html');

test('extractApplePodcast returns first podcasts.apple.com href', () => {
  const $ = cheerio.load(
    '<a href="https://podcasts.apple.com/show/episode-1">Listen</a>'
  );
  assert.equal(
    extractApplePodcast($),
    'https://podcasts.apple.com/show/episode-1'
  );
});

test('extractApplePodcast returns null when no match', () => {
  const $ = cheerio.load('<a href="https://example.com">Other</a>');
  assert.equal(extractApplePodcast($), null);
});

test('extractApplePodcast picks first if multiple', () => {
  const $ = cheerio.load(
    '<a href="https://podcasts.apple.com/a">A</a>' +
    '<a href="https://podcasts.apple.com/b">B</a>'
  );
  assert.equal(extractApplePodcast($), 'https://podcasts.apple.com/a');
});
```

- [ ] **Step 2: Run — verify FAIL** (`npm test`)

- [ ] **Step 3: Implement**

Append to `parse-html.js`:

```javascript
function extractApplePodcast($) {
  const link = $('a[href*="podcasts.apple.com"]').first();
  return link.length ? link.attr('href') : null;
}
```

Add to exports:

```javascript
module.exports = { findSections, extractApplePodcast };
```

- [ ] **Step 4: Run — verify PASS** (`npm test`)

- [ ] **Step 5: Commit**

```bash
git add parser/
git commit -m "feat(parser): extract Apple Podcast URL"
```

---

### Task 1.3: `extractSpotify` — find Spotify URL

**Files:**
- Modify: `parser/parse-html.js`
- Modify: `parser/parse-html.test.js`

- [ ] **Step 1: Write failing test**

```javascript
const { extractSpotify } = require('./parse-html');

test('extractSpotify returns first open.spotify.com href', () => {
  const $ = cheerio.load(
    '<a href="https://open.spotify.com/episode/xyz">Listen</a>'
  );
  assert.equal(
    extractSpotify($),
    'https://open.spotify.com/episode/xyz'
  );
});

test('extractSpotify also matches plain spotify.com', () => {
  const $ = cheerio.load('<a href="https://spotify.com/show/abc">Listen</a>');
  assert.equal(extractSpotify($), 'https://spotify.com/show/abc');
});

test('extractSpotify returns null when no match', () => {
  const $ = cheerio.load('<a href="https://example.com">Other</a>');
  assert.equal(extractSpotify($), null);
});
```

- [ ] **Step 2: Run — verify FAIL**

- [ ] **Step 3: Implement**

```javascript
function extractSpotify($) {
  const link = $('a[href*="spotify.com"]').first();
  return link.length ? link.attr('href') : null;
}
```

Add to exports.

- [ ] **Step 4: Run — verify PASS**

- [ ] **Step 5: Commit**

```bash
git add parser/
git commit -m "feat(parser): extract Spotify URL"
```

---

## Phase 2 — Rich text and paragraph blocks

### Task 2.1: `nodeToRichText` — convert plain text and `<br>`

**Files:**
- Modify: `parser/parse-html.js`
- Modify: `parser/parse-html.test.js`

- [ ] **Step 1: Write failing test**

```javascript
const { nodeToRichText } = require('./parse-html');

test('nodeToRichText converts plain text inside a tag', () => {
  const $ = cheerio.load('<p>hello world</p>');
  const rt = nodeToRichText($, $('p')[0]);
  assert.deepEqual(rt, [
    { type: 'text', text: { content: 'hello world' } },
  ]);
});

test('nodeToRichText converts <br> to newline', () => {
  const $ = cheerio.load('<p>line one<br>line two</p>');
  const rt = nodeToRichText($, $('p')[0]);
  assert.equal(rt.length, 3);
  assert.equal(rt[0].text.content, 'line one');
  assert.equal(rt[1].text.content, '\n');
  assert.equal(rt[2].text.content, 'line two');
});
```

- [ ] **Step 2: Run — verify FAIL**

- [ ] **Step 3: Implement**

```javascript
function nodeToRichText($, el) {
  const out = [];
  $(el).contents().each((_, node) => {
    if (node.type === 'text') {
      if (node.data) out.push({ type: 'text', text: { content: node.data } });
    } else if (node.type === 'tag') {
      const tag = node.tagName.toLowerCase();
      if (tag === 'br') {
        out.push({ type: 'text', text: { content: '\n' } });
      } else {
        out.push({ type: 'text', text: { content: $(node).text() } });
      }
    }
  });
  return out;
}
```

Add to exports.

- [ ] **Step 4: Run — verify PASS**

- [ ] **Step 5: Commit**

```bash
git add parser/
git commit -m "feat(parser): nodeToRichText handles plain text and <br>"
```

---

### Task 2.2: `nodeToRichText` — bold / italic / link annotations

**Files:**
- Modify: `parser/parse-html.js`
- Modify: `parser/parse-html.test.js`

- [ ] **Step 1: Write failing tests**

```javascript
test('nodeToRichText annotates <strong> as bold', () => {
  const $ = cheerio.load('<p>plain <strong>bold</strong> text</p>');
  const rt = nodeToRichText($, $('p')[0]);
  const bold = rt.find((s) => s.text.content === 'bold');
  assert.ok(bold);
  assert.deepEqual(bold.annotations, { bold: true });
});

test('nodeToRichText annotates <em> as italic', () => {
  const $ = cheerio.load('<p><em>slanted</em></p>');
  const rt = nodeToRichText($, $('p')[0]);
  assert.deepEqual(rt[0].annotations, { italic: true });
});

test('nodeToRichText converts <a href> to link rich_text', () => {
  const $ = cheerio.load('<p><a href="https://x.com">click</a></p>');
  const rt = nodeToRichText($, $('p')[0]);
  assert.equal(rt[0].text.content, 'click');
  assert.deepEqual(rt[0].text.link, { url: 'https://x.com' });
});

test('nodeToRichText also recognizes <b> as bold and <i> as italic', () => {
  const $ = cheerio.load('<p><b>B</b><i>I</i></p>');
  const rt = nodeToRichText($, $('p')[0]);
  assert.deepEqual(rt[0].annotations, { bold: true });
  assert.deepEqual(rt[1].annotations, { italic: true });
});
```

- [ ] **Step 2: Run — verify FAIL**

- [ ] **Step 3: Implement** — replace `nodeToRichText` body:

```javascript
function nodeToRichText($, el) {
  const out = [];
  $(el).contents().each((_, node) => {
    if (node.type === 'text') {
      if (node.data) out.push({ type: 'text', text: { content: node.data } });
      return;
    }
    if (node.type !== 'tag') return;
    const tag = node.tagName.toLowerCase();
    const $node = $(node);
    if (tag === 'br') {
      out.push({ type: 'text', text: { content: '\n' } });
    } else if (tag === 'strong' || tag === 'b') {
      out.push({
        type: 'text',
        text: { content: $node.text() },
        annotations: { bold: true },
      });
    } else if (tag === 'em' || tag === 'i') {
      out.push({
        type: 'text',
        text: { content: $node.text() },
        annotations: { italic: true },
      });
    } else if (tag === 'a') {
      out.push({
        type: 'text',
        text: { content: $node.text(), link: { url: $node.attr('href') } },
      });
    } else {
      out.push({ type: 'text', text: { content: $node.text() } });
    }
  });
  return out;
}
```

- [ ] **Step 4: Run — verify PASS**

- [ ] **Step 5: Commit**

```bash
git add parser/
git commit -m "feat(parser): bold/italic/link annotations in nodeToRichText"
```

---

### Task 2.3: `truncateRichText` — split segments > 2000 chars

Notion API rejects any single `text.content` longer than 2000 characters. We split into multiple segments preserving annotations.

**Files:**
- Modify: `parser/parse-html.js`
- Modify: `parser/parse-html.test.js`

- [ ] **Step 1: Write failing test**

```javascript
const { truncateRichText } = require('./parse-html');

test('truncateRichText passes short segments untouched', () => {
  const input = [{ type: 'text', text: { content: 'hi' } }];
  assert.deepEqual(truncateRichText(input), input);
});

test('truncateRichText splits a long segment into 2000-char chunks', () => {
  const long = 'a'.repeat(2500);
  const out = truncateRichText([{ type: 'text', text: { content: long } }]);
  assert.equal(out.length, 2);
  assert.equal(out[0].text.content.length, 2000);
  assert.equal(out[1].text.content.length, 500);
});

test('truncateRichText preserves annotations across splits', () => {
  const out = truncateRichText([
    {
      type: 'text',
      text: { content: 'x'.repeat(2200) },
      annotations: { bold: true },
    },
  ]);
  assert.equal(out.length, 2);
  assert.deepEqual(out[0].annotations, { bold: true });
  assert.deepEqual(out[1].annotations, { bold: true });
});
```

- [ ] **Step 2: Run — verify FAIL**

- [ ] **Step 3: Implement**

```javascript
function truncateRichText(richText) {
  const out = [];
  for (const seg of richText) {
    const content = seg.text.content || '';
    if (content.length <= 2000) {
      out.push(seg);
      continue;
    }
    for (let i = 0; i < content.length; i += 2000) {
      out.push({
        ...seg,
        text: { ...seg.text, content: content.slice(i, i + 2000) },
      });
    }
  }
  return out;
}
```

Add to exports.

- [ ] **Step 4: Run — verify PASS**

- [ ] **Step 5: Commit**

```bash
git add parser/
git commit -m "feat(parser): truncateRichText splits >2000-char segments"
```

---

## Phase 3 — Block builders for each HTML element

### Task 3.1: `htmlToBlocks` — top-level walker, paragraph & heading_3

**Files:**
- Modify: `parser/parse-html.js`
- Modify: `parser/parse-html.test.js`

- [ ] **Step 1: Write failing tests**

```javascript
const { htmlToBlocks } = require('./parse-html');

test('htmlToBlocks converts <p> to paragraph block', () => {
  const $ = cheerio.load('<div><p>hello</p></div>');
  const blocks = htmlToBlocks($, $('div')[0]);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, 'paragraph');
  assert.equal(blocks[0].paragraph.rich_text[0].text.content, 'hello');
});

test('htmlToBlocks converts <h3> to heading_3', () => {
  const $ = cheerio.load('<div><h3>sub</h3></div>');
  const blocks = htmlToBlocks($, $('div')[0]);
  assert.equal(blocks[0].type, 'heading_3');
  assert.equal(blocks[0].heading_3.rich_text[0].text.content, 'sub');
});

test('htmlToBlocks converts <h4> to heading_3 (Notion has no h4)', () => {
  const $ = cheerio.load('<div><h4>sub4</h4></div>');
  const blocks = htmlToBlocks($, $('div')[0]);
  assert.equal(blocks[0].type, 'heading_3');
});

test('htmlToBlocks skips empty text nodes between tags', () => {
  const $ = cheerio.load('<div>\n  <p>a</p>\n  <p>b</p>\n</div>');
  const blocks = htmlToBlocks($, $('div')[0]);
  assert.equal(blocks.length, 2);
});
```

- [ ] **Step 2: Run — verify FAIL**

- [ ] **Step 3: Implement**

```javascript
function htmlToBlocks($, parentEl) {
  const blocks = [];
  $(parentEl).children().each((_, node) => {
    const tag = node.tagName && node.tagName.toLowerCase();
    if (!tag) return;
    if (tag === 'p') {
      blocks.push({
        type: 'paragraph',
        paragraph: { rich_text: truncateRichText(nodeToRichText($, node)) },
      });
    } else if (tag === 'h3') {
      blocks.push({
        type: 'heading_3',
        heading_3: { rich_text: truncateRichText(nodeToRichText($, node)) },
      });
    } else if (tag === 'h4') {
      blocks.push({
        type: 'heading_3',
        heading_3: { rich_text: truncateRichText(nodeToRichText($, node)) },
      });
    }
    // other tags handled in later tasks
  });
  return blocks;
}
```

Add to exports.

- [ ] **Step 4: Run — verify PASS**

- [ ] **Step 5: Commit**

```bash
git add parser/
git commit -m "feat(parser): htmlToBlocks for paragraph and headings"
```

---

### Task 3.2: `htmlToBlocks` — `<ul>` and `<ol>` lists

**Files:**
- Modify: `parser/parse-html.js`
- Modify: `parser/parse-html.test.js`

- [ ] **Step 1: Write failing tests**

```javascript
test('htmlToBlocks converts <ul><li> to bulleted_list_item blocks', () => {
  const $ = cheerio.load('<div><ul><li>a</li><li>b</li></ul></div>');
  const blocks = htmlToBlocks($, $('div')[0]);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].type, 'bulleted_list_item');
  assert.equal(blocks[0].bulleted_list_item.rich_text[0].text.content, 'a');
  assert.equal(blocks[1].type, 'bulleted_list_item');
});

test('htmlToBlocks converts <ol><li> to numbered_list_item blocks', () => {
  const $ = cheerio.load('<div><ol><li>1st</li><li>2nd</li></ol></div>');
  const blocks = htmlToBlocks($, $('div')[0]);
  assert.equal(blocks[0].type, 'numbered_list_item');
  assert.equal(blocks[0].numbered_list_item.rich_text[0].text.content, '1st');
});
```

- [ ] **Step 2: Run — verify FAIL**

- [ ] **Step 3: Extend `htmlToBlocks`** — add `else if` branches:

```javascript
    } else if (tag === 'ul') {
      $(node).children('li').each((_, li) => {
        blocks.push({
          type: 'bulleted_list_item',
          bulleted_list_item: {
            rich_text: truncateRichText(nodeToRichText($, li)),
          },
        });
      });
    } else if (tag === 'ol') {
      $(node).children('li').each((_, li) => {
        blocks.push({
          type: 'numbered_list_item',
          numbered_list_item: {
            rich_text: truncateRichText(nodeToRichText($, li)),
          },
        });
      });
    }
```

- [ ] **Step 4: Run — verify PASS**

- [ ] **Step 5: Commit**

```bash
git add parser/
git commit -m "feat(parser): handle <ul> and <ol> in htmlToBlocks"
```

---

### Task 3.3: `htmlToBlocks` — `<blockquote>` and toggle for collapsibles

The website uses collapsible divs for the bilingual dialogue (English line + Chinese translation behind a toggle). We render those as Notion `toggle` blocks. Selector: any `<div>` whose `class` contains `toggle` or `collap` or any `<details>` element.

**Files:**
- Modify: `parser/parse-html.js`
- Modify: `parser/parse-html.test.js`

- [ ] **Step 1: Write failing tests**

```javascript
test('htmlToBlocks converts <blockquote> to quote block', () => {
  const $ = cheerio.load('<div><blockquote>cite me</blockquote></div>');
  const blocks = htmlToBlocks($, $('div')[0]);
  assert.equal(blocks[0].type, 'quote');
  assert.equal(blocks[0].quote.rich_text[0].text.content, 'cite me');
});

test('htmlToBlocks converts <details><summary> to toggle block', () => {
  const $ = cheerio.load(
    '<div><details><summary>EN line</summary><p>中文翻譯</p></details></div>'
  );
  const blocks = htmlToBlocks($, $('div')[0]);
  assert.equal(blocks[0].type, 'toggle');
  assert.equal(blocks[0].toggle.rich_text[0].text.content, 'EN line');
  // children rendered inside the toggle
  assert.equal(blocks[0].toggle.children[0].type, 'paragraph');
  assert.equal(
    blocks[0].toggle.children[0].paragraph.rich_text[0].text.content,
    '中文翻譯'
  );
});
```

- [ ] **Step 2: Run — verify FAIL**

- [ ] **Step 3: Extend `htmlToBlocks`**

```javascript
    } else if (tag === 'blockquote') {
      blocks.push({
        type: 'quote',
        quote: { rich_text: truncateRichText(nodeToRichText($, node)) },
      });
    } else if (tag === 'details') {
      const $node = $(node);
      const summary = $node.children('summary').first();
      const summaryText = summary.length
        ? truncateRichText(nodeToRichText($, summary[0]))
        : [{ type: 'text', text: { content: '...' } }];
      // build children from everything except <summary>
      const wrapper = $('<div></div>');
      $node.children().each((_, child) => {
        if (child.tagName && child.tagName.toLowerCase() !== 'summary') {
          wrapper.append($(child).clone());
        }
      });
      blocks.push({
        type: 'toggle',
        toggle: {
          rich_text: summaryText,
          children: htmlToBlocks($, wrapper[0]),
        },
      });
    }
```

- [ ] **Step 4: Run — verify PASS**

- [ ] **Step 5: Commit**

```bash
git add parser/
git commit -m "feat(parser): blockquote and details/toggle blocks"
```

---

### Task 3.4: `htmlToBlocks` — fallback for unknown tags

Unknown wrapper `<div>`s: recurse into their children so nested content isn't lost. Unknown inline-ish tags become a paragraph with their text. Keeps the parser resilient to WordPress theme markup.

**Files:**
- Modify: `parser/parse-html.js`
- Modify: `parser/parse-html.test.js`

- [ ] **Step 1: Write failing tests**

```javascript
test('htmlToBlocks recurses into unknown wrapper <div>', () => {
  const $ = cheerio.load('<div><div class="wp-block"><p>inside</p></div></div>');
  const blocks = htmlToBlocks($, $('div').first()[0]);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, 'paragraph');
  assert.equal(blocks[0].paragraph.rich_text[0].text.content, 'inside');
});

test('htmlToBlocks converts <span> at top level to paragraph fallback', () => {
  const $ = cheerio.load('<div><span>leftover</span></div>');
  const blocks = htmlToBlocks($, $('div')[0]);
  assert.equal(blocks[0].type, 'paragraph');
  assert.equal(blocks[0].paragraph.rich_text[0].text.content, 'leftover');
});
```

- [ ] **Step 2: Run — verify FAIL**

- [ ] **Step 3: Extend `htmlToBlocks`** — add a final `else` branch:

```javascript
    } else if (tag === 'div' || tag === 'section' || tag === 'article') {
      // recurse into wrapper
      blocks.push(...htmlToBlocks($, node));
    } else {
      // unknown tag → paragraph with raw text
      const text = $(node).text().trim();
      if (text) {
        blocks.push({
          type: 'paragraph',
          paragraph: {
            rich_text: truncateRichText([
              { type: 'text', text: { content: text } },
            ]),
          },
        });
      }
    }
```

- [ ] **Step 4: Run — verify PASS**

- [ ] **Step 5: Commit**

```bash
git add parser/
git commit -m "feat(parser): recurse into wrapper divs, fallback paragraph"
```

---

### Task 3.5: `htmlToBlocks` — `<img>` to image block

If a post embeds an image we render it as a Notion external-image block. Data URLs are skipped (Notion external blocks need a public URL).

**Files:**
- Modify: `parser/parse-html.js`
- Modify: `parser/parse-html.test.js`

- [ ] **Step 1: Write failing tests**

```javascript
test('htmlToBlocks converts <img src="http..."> to image block', () => {
  const $ = cheerio.load(
    '<div><img src="https://cdn.example.com/a.jpg" /></div>'
  );
  const blocks = htmlToBlocks($, $('div')[0]);
  assert.equal(blocks[0].type, 'image');
  assert.deepEqual(blocks[0].image, {
    type: 'external',
    external: { url: 'https://cdn.example.com/a.jpg' },
  });
});

test('htmlToBlocks skips <img> with data: URL', () => {
  const $ = cheerio.load(
    '<div><img src="data:image/png;base64,iVBOR..." /></div>'
  );
  const blocks = htmlToBlocks($, $('div')[0]);
  assert.equal(blocks.length, 0);
});

test('htmlToBlocks skips <img> with no src', () => {
  const $ = cheerio.load('<div><img /></div>');
  const blocks = htmlToBlocks($, $('div')[0]);
  assert.equal(blocks.length, 0);
});
```

- [ ] **Step 2: Run — verify FAIL**

- [ ] **Step 3: Extend `htmlToBlocks`** — add this branch BEFORE the `div/section/article` recurse branch:

```javascript
    } else if (tag === 'img') {
      const src = $(node).attr('src');
      if (src && /^https?:\/\//.test(src)) {
        blocks.push({
          type: 'image',
          image: { type: 'external', external: { url: src } },
        });
      }
```

- [ ] **Step 4: Run — verify PASS**

- [ ] **Step 5: Commit**

```bash
git add parser/
git commit -m "feat(parser): convert <img> to external image block"
```

---

### Task 3.6: `capBlocks` — enforce Notion's 100-children limit

Notion API rejects a single `children` array over 100. We cap and add a notice block.

**Files:**
- Modify: `parser/parse-html.js`
- Modify: `parser/parse-html.test.js`

- [ ] **Step 1: Write failing tests**

```javascript
const { capBlocks } = require('./parse-html');

test('capBlocks passes short arrays untouched', () => {
  const blocks = new Array(50).fill({
    type: 'paragraph',
    paragraph: { rich_text: [{ type: 'text', text: { content: 'x' } }] },
  });
  assert.equal(capBlocks(blocks).length, 50);
});

test('capBlocks truncates to 100 and appends a notice', () => {
  const blocks = new Array(120).fill({
    type: 'paragraph',
    paragraph: { rich_text: [{ type: 'text', text: { content: 'x' } }] },
  });
  const out = capBlocks(blocks);
  assert.equal(out.length, 100);
  assert.equal(out[99].type, 'paragraph');
  assert.match(
    out[99].paragraph.rich_text[0].text.content,
    /truncated/i
  );
});
```

- [ ] **Step 2: Run — verify FAIL**

- [ ] **Step 3: Implement**

```javascript
function capBlocks(blocks) {
  if (blocks.length <= 100) return blocks;
  const kept = blocks.slice(0, 99);
  kept.push({
    type: 'paragraph',
    paragraph: {
      rich_text: [
        {
          type: 'text',
          text: {
            content: `[truncated: ${blocks.length - 99} more blocks omitted to fit Notion's 100-block limit]`,
          },
          annotations: { italic: true },
        },
      ],
    },
  });
  return kept;
}
```

Add to exports.

- [ ] **Step 4: Run — verify PASS**

- [ ] **Step 5: Commit**

```bash
git add parser/
git commit -m "feat(parser): cap children at Notion's 100-block limit"
```

---

## Phase 4 — Top-level orchestrator and fixture test

### Task 4.1: `parsePost` — top-level entry point

Takes RSS item fields, returns `{ properties, children }` ready for Notion API.

**Files:**
- Modify: `parser/parse-html.js`
- Modify: `parser/parse-html.test.js`

- [ ] **Step 1: Write failing test**

```javascript
const { parsePost } = require('./parse-html');

test('parsePost produces properties and children from a minimal post', () => {
  const item = {
    title: '被 layoff 怎麼用英文反應？',
    link: 'https://mjenglishclass.com/business-english/reacting-to-tech-layoffs-english',
    pubDate: 'Wed, 20 May 2026 12:00:00 +0000',
    contentEncoded: `
      <h2>情境對話 Dialogue</h2>
      <p>Brian: I got laid off.</p>
      <h2>三句必背 Takeaway</h2>
      <p>Phrase one</p>
      <h2>重點單字 Vocabulary Boost</h2>
      <p>layoff (n.) 資遣</p>
      <h2>重點句型 Sentence Patterns</h2>
      <p>Pattern 1: I got + past participle</p>
      <p><a href="https://podcasts.apple.com/show/ep1">Apple</a></p>
      <p><a href="https://open.spotify.com/episode/ep1">Spotify</a></p>
    `,
  };
  const result = parsePost(item);

  // properties
  assert.equal(result.properties.Title.title[0].text.content, item.title);
  assert.equal(result.properties['Source URL'].url, item.link);
  assert.equal(result.properties['Published Date'].date.start, '2026-05-20');
  assert.equal(result.properties.Status.select.name, 'Processed');
  assert.equal(
    result.properties['Apple Podcast'].url,
    'https://podcasts.apple.com/show/ep1'
  );
  assert.equal(
    result.properties.Spotify.url,
    'https://open.spotify.com/episode/ep1'
  );

  // children: 4 H2 blocks + content + listen H2 + 2 bullets
  const h2s = result.children.filter((b) => b.type === 'heading_2');
  assert.equal(h2s.length, 5); // Dialogue, Takeaway, Vocab, Patterns, Listen
});

test('parsePost marks Status=Failed and includes error callout on parse error', () => {
  const item = {
    title: 'bad',
    link: 'https://example.com/bad',
    pubDate: 'Wed, 20 May 2026 12:00:00 +0000',
    contentEncoded: null,
  };
  const result = parsePost(item);
  assert.equal(result.properties.Status.select.name, 'Failed');
  const callout = result.children.find((b) => b.type === 'callout');
  assert.ok(callout, 'has an error callout block');
});
```

- [ ] **Step 2: Run — verify FAIL**

- [ ] **Step 3: Implement**

Append to `parse-html.js`:

```javascript
const SECTION_HEADINGS = [
  { key: 'dialogue', label: '情境對話 Dialogue' },
  { key: 'takeaway', label: '三句必背 Takeaway' },
  { key: 'vocabulary', label: '重點單字 Vocabulary Boost' },
  { key: 'patterns', label: '重點句型 Sentence Patterns' },
];

function isoDate(pubDate) {
  const d = new Date(pubDate);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function headingBlock(text) {
  return {
    type: 'heading_2',
    heading_2: { rich_text: [{ type: 'text', text: { content: text } }] },
  };
}

function sectionBetweenHeadings($, startEl) {
  // collect siblings after startEl until next <h2>
  const wrapper = $('<div></div>');
  let cur = startEl.next;
  while (cur) {
    if (cur.type === 'tag' && cur.tagName && cur.tagName.toLowerCase() === 'h2') break;
    wrapper.append($(cur).clone());
    cur = cur.next;
  }
  return htmlToBlocks($, wrapper[0]);
}

function parsePost(item) {
  const baseProps = {
    Title: { title: [{ type: 'text', text: { content: item.title || '' } }] },
    'Source URL': { url: item.link || null },
    'Published Date': isoDate(item.pubDate)
      ? { date: { start: isoDate(item.pubDate) } }
      : { date: null },
  };

  if (!item.contentEncoded) {
    return {
      properties: {
        ...baseProps,
        Status: { select: { name: 'Failed' } },
        'Apple Podcast': { url: null },
        Spotify: { url: null },
      },
      children: [
        {
          type: 'callout',
          callout: {
            icon: { type: 'emoji', emoji: '⚠️' },
            rich_text: [
              {
                type: 'text',
                text: { content: 'Parse failed: missing contentEncoded' },
              },
            ],
          },
        },
      ],
    };
  }

  try {
    const $ = cheerio.load(item.contentEncoded);
    const sections = findSections($);
    const apple = extractApplePodcast($);
    const spotify = extractSpotify($);

    const children = [];
    for (const { key, label } of SECTION_HEADINGS) {
      if (!sections[key]) continue;
      children.push(headingBlock(label));
      children.push(...sectionBetweenHeadings($, sections[key]));
    }
    if (apple || spotify) {
      children.push(headingBlock('🎧 邊聽邊學'));
      if (apple) {
        children.push({
          type: 'bulleted_list_item',
          bulleted_list_item: {
            rich_text: [
              {
                type: 'text',
                text: { content: 'Apple Podcast', link: { url: apple } },
              },
            ],
          },
        });
      }
      if (spotify) {
        children.push({
          type: 'bulleted_list_item',
          bulleted_list_item: {
            rich_text: [
              {
                type: 'text',
                text: { content: 'Spotify', link: { url: spotify } },
              },
            ],
          },
        });
      }
    }

    return {
      properties: {
        ...baseProps,
        Status: { select: { name: 'Processed' } },
        'Apple Podcast': { url: apple },
        Spotify: { url: spotify },
      },
      children: capBlocks(children),
    };
  } catch (err) {
    return {
      properties: {
        ...baseProps,
        Status: { select: { name: 'Failed' } },
        'Apple Podcast': { url: null },
        Spotify: { url: null },
      },
      children: [
        {
          type: 'callout',
          callout: {
            icon: { type: 'emoji', emoji: '⚠️' },
            rich_text: [
              {
                type: 'text',
                text: { content: `Parse failed: ${err.message}` },
              },
            ],
          },
        },
      ],
    };
  }
}
```

Update `module.exports` to expose everything:

```javascript
module.exports = {
  findSections,
  extractApplePodcast,
  extractSpotify,
  nodeToRichText,
  truncateRichText,
  htmlToBlocks,
  capBlocks,
  parsePost,
};
```

- [ ] **Step 4: Run — verify PASS**

- [ ] **Step 5: Commit**

```bash
git add parser/
git commit -m "feat(parser): parsePost orchestrator with Failed fallback"
```

---

### Task 4.2: End-to-end fixture test

Use a real RSS item to confirm the parser handles actual website markup.

**Files:**
- Create: `parser/__fixtures__/sample-post.html`
- Modify: `parser/parse-html.test.js`

- [ ] **Step 1: Save a real RSS item's `<content:encoded>` HTML**

Fetch the latest post body from the RSS feed and save it as `parser/__fixtures__/sample-post.html`. The 4 H2 sections must all be present.

**Method A (Mac, has `xmllint`):**

```bash
mkdir -p parser/__fixtures__
curl -s 'https://mjenglishclass.com/category/business-english/feed/' \
  | xmllint --xpath "string((//item/*[local-name()='encoded'])[1])" - \
  > parser/__fixtures__/sample-post.html
```

**Method B (Node one-liner, no extra deps):**

```bash
mkdir -p parser/__fixtures__
node -e "const https=require('https');https.get('https://mjenglishclass.com/category/business-english/feed/',r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>{const m=d.match(/<content:encoded><!\[CDATA\[([\s\S]*?)\]\]><\/content:encoded>/);require('fs').writeFileSync('parser/__fixtures__/sample-post.html',m[1]);console.log('wrote',m[1].length,'bytes')})})"
```

**Verify:** open the file. The first non-whitespace characters must be article HTML such as `<h2>` or `<p>`, not XML or CDATA markers. Search the file for `情境對話` to confirm all 4 sections are present.

- [ ] **Step 2: Write fixture-driven test**

```javascript
const fs = require('node:fs');
const path = require('node:path');

test('parsePost handles a real RSS post end-to-end', () => {
  const html = fs.readFileSync(
    path.join(__dirname, '__fixtures__/sample-post.html'),
    'utf8'
  );
  const result = parsePost({
    title: 'Fixture post',
    link: 'https://mjenglishclass.com/business-english/fixture',
    pubDate: 'Wed, 20 May 2026 12:00:00 +0000',
    contentEncoded: html,
  });
  assert.equal(result.properties.Status.select.name, 'Processed');
  // at least 4 H2 section headings
  const h2s = result.children.filter((b) => b.type === 'heading_2');
  assert.ok(h2s.length >= 4, `expected ≥4 heading_2, got ${h2s.length}`);
  // children fit Notion's limit
  assert.ok(result.children.length <= 100);
});
```

- [ ] **Step 3: Run**

Run: `npm test`
Expected: All tests pass, including the fixture one.
If it fails because the real HTML has structures we didn't anticipate, treat that as a real bug — extend the parser (open a separate Task) before moving on.

- [ ] **Step 4: Commit**

```bash
git add parser/
git commit -m "test(parser): end-to-end fixture test with real RSS post"
```

---

## Phase 5 — Docker + Notion + n8n setup

### Task 5.1: `docker-compose.yml`

**Files:**
- Create: `docker/docker-compose.yml`

- [ ] **Step 1: Write the compose file**

```yaml
services:
  n8n:
    image: docker.n8n.io/n8nio/n8n:latest
    restart: unless-stopped
    ports:
      - "5678:5678"
    volumes:
      - ~/.n8n:/home/node/.n8n
    environment:
      - NODE_FUNCTION_ALLOW_EXTERNAL=cheerio
      - GENERIC_TIMEZONE=Asia/Taipei
      - TZ=Asia/Taipei
      - N8N_SECURE_COOKIE=false
```

(`N8N_SECURE_COOKIE=false` is needed because we serve on `http://localhost` not HTTPS.)

- [ ] **Step 2: Start n8n**

Run: `cd docker && docker compose up -d`
Expected: container starts, `docker ps` shows `n8n` listening on `0.0.0.0:5678`.

- [ ] **Step 3: Verify n8n is reachable**

Open `http://localhost:5678` in browser.
Expected: n8n owner-setup screen appears. Complete owner setup (email + password — stored locally only).

- [ ] **Step 4: Commit**

```bash
git add docker/
git commit -m "chore(docker): add n8n compose with cheerio enabled"
```

---

### Task 5.2: Write Notion setup doc

**Files:**
- Create: `docs/setup-notion.md`

- [ ] **Step 1: Write the doc**

```markdown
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
```

- [ ] **Step 2: Commit**

```bash
git add docs/setup-notion.md
git commit -m "docs: Notion database & integration setup steps"
```

---

### Task 5.3: Write n8n setup doc

**Files:**
- Create: `docs/setup-n8n.md`

- [ ] **Step 1: Write the doc**

```markdown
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
```

- [ ] **Step 2: Commit**

```bash
git add docs/setup-n8n.md
git commit -m "docs: n8n credential and workflow import steps"
```

---

## Phase 6 — Build the n8n workflow

### Task 6.1: Build the workflow in the n8n UI

This is GUI work — the deliverable is an exported JSON at the end. Follow the node-by-node spec below in n8n's editor.

**Files:**
- Will create (by export): `workflow/business-english-pipeline.json`

- [ ] **Step 1: Schedule Trigger node**

- Add node: `Schedule Trigger`
- Mode: `Custom (Cron)`
- Expression: `0 */6 * * *`
- Save

- [ ] **Step 2: RSS Feed Read node**

- Add node: `RSS Feed Read`
- URL: `https://mjenglishclass.com/category/business-english/feed/`
- Connect to Schedule Trigger output

- [ ] **Step 3: Notion `Get Many` node (existing URLs)**

- Add node: `Notion` → Resource: `Database Page`, Operation: `Get Many`
- Credential: your Notion API credential
- Database: pick `Business English Podcast`
- Return All: ON
- Connect to RSS Feed Read output (the second branch — see step 4)

The shape of n8n's branching: we want both the RSS items and the Notion existing pages to feed into a Merge → Filter. To do that, the trigger fan-out has two arms:
- Arm A: Schedule → RSS → into Merge input 2 (items branch)
- Arm B: Schedule → Notion Get Many → Code (URL set) → into Merge input 1 (data branch)

- [ ] **Step 4: Code node — build URL set**

- Add node: `Code`
- Mode: `Run Once for All Items`
- Language: JavaScript
- Code:

```javascript
const urls = $input.all()
  .map((item) => item.json['Source URL']?.url || item.json.properties?.['Source URL']?.url)
  .filter(Boolean);
return [{ json: { existingUrls: urls } }];
```

Connect: Notion `Get Many` → this Code node.

- [ ] **Step 5: Merge node**

- Add node: `Merge`
- Mode: `Combine`
- Combine By: `Merge By Position`
- Input 1: Code node from Step 4 (single item with `existingUrls`)
- Input 2: RSS Feed Read (multiple items)

Hmm: position-merge with mismatched lengths is awkward. Replace with this alternative — use a Code node that receives BOTH inputs in `Run Once for All Items` mode reading from the two preceding nodes via `$('node-name').all()`. Simpler:

Skip the Merge. Instead:

- Add node: `Code` (name it `Filter new items`)
- Mode: `Run Once for All Items`
- Wire RSS Feed Read → this Code node as the main input
- Wire Notion Get Many → URL Set Code (Step 4) — KEEP that branch but route its output ALSO into `Filter new items` as a separate input (in n8n, drag two arrows into the same node — it gets two inputs)

Code:

```javascript
const existing = new Set(
  ($('URL Set Code').first().json.existingUrls) || []
);
const items = $input.all();
return items
  .filter((it) => !existing.has(it.json.link))
  .map((it) => ({ json: it.json }));
```

Naming: rename Step 4's code node to `URL Set Code` so the reference works.

- [ ] **Step 6: Code node — parse HTML to Notion blocks**

- Add node: `Code` (name it `Parse Post`)
- Mode: `Run Once for Each Item`
- Connect from `Filter new items`

Paste the **entire body** of `parser/parse-html.js` here, BUT:
- Remove the `const cheerio = require('cheerio');` line at the top (the Code node already has cheerio via `NODE_FUNCTION_ALLOW_EXTERNAL`; you DO need to `require` it though — keep that line)
- Remove the final `module.exports = { ... };` block
- After all function definitions, append:

```javascript
const result = parsePost({
  title: $input.item.json.title,
  link: $input.item.json.link,
  pubDate: $input.item.json.pubDate,
  contentEncoded: $input.item.json['content:encoded'] || $input.item.json.content,
});

return { json: result };
```

Validation: `$input.item.json` keys match what RSS Feed Read produces — verify by running the node alone once.

- [ ] **Step 7: Notion `Create Page` node**

- Add node: `Notion` → Resource: `Database Page`, Operation: `Create`
- Credential: same
- Database: `Business English Podcast`
- Properties: in n8n's expression-mode, set each from `{{$json.properties.Title}}`, etc. — easier path: switch the node's `Property` UI to JSON expression and bind the whole `properties` object via expression `={{ $json.properties }}`
- Body: enable `Block UI for content` → bind to `={{ $json.children }}`

Notion node specifics vary slightly by n8n version. If JSON-binding properties isn't supported in your version, use the per-property UI and map each one with an expression like:
- `Title` (title): `={{ $json.properties.Title.title[0].text.content }}`
- `Source URL`: `={{ $json.properties['Source URL'].url }}`
- `Published Date`: `={{ $json.properties['Published Date'].date.start }}`
- `Status`: `={{ $json.properties.Status.select.name }}`
- `Apple Podcast`: `={{ $json.properties['Apple Podcast'].url }}`
- `Spotify`: `={{ $json.properties.Spotify.url }}`

- [ ] **Step 8: Set workflow-level error handling**

- Workflow settings → `Error workflow`: leave empty for v1
- Each Code & Notion node → Settings tab → `On Error`: `Continue (using error output)`

- [ ] **Step 9: Export the workflow**

n8n editor → top-right menu → `Download`
Save the file as `workflow/business-english-pipeline.json` in the repo.

- [ ] **Step 10: Commit**

```bash
git add workflow/business-english-pipeline.json
git commit -m "feat(workflow): n8n RSS → Notion pipeline (v1)"
```

---

## Phase 7 — Verification

### Task 7.1: First-run smoke test (backfill)

- [ ] **Step 1: Manually execute the workflow once**

In n8n editor → `Execute Workflow`.
Expected: ~10 new pages appear in Notion (one per recent RSS item).

- [ ] **Step 2: Open one page in Notion and verify rendering**

Check:
- 4 section H2s present and ordered
- Dialogue, Takeaway, Vocab, Patterns content shown
- `🎧 邊聽邊學` section with Apple/Spotify bullets
- Properties populated: Title, Published Date, Source URL, Status=Processed, Apple Podcast URL, Spotify URL

If any block looks wrong → file an issue in your head, fix the parser, re-run tests, re-paste into the Code node, re-export workflow JSON, commit.

### Task 7.2: De-dup test

- [ ] **Step 1: Execute the workflow a second time immediately**

Expected: workflow runs but creates 0 new Notion pages. The `Filter new items` Code node should output an empty array.

- [ ] **Step 2: If duplicates appear** — check the `URL Set Code` output for any null/undefined URLs and adjust the property-access path.

### Task 7.3: Failure-path test

- [ ] **Step 1: Inject a known-bad payload**

In the n8n editor, override the Parse Post node's input with a fixed RSS item where `content:encoded` is `null`. Execute that single node.

Expected: the node returns `properties.Status.select.name === 'Failed'` and a single callout block. The downstream Notion Create still runs and creates a page with `Status = Failed`.

- [ ] **Step 2: Clean up**

Delete the test page from Notion. Remove any manual input override.

### Task 7.4: Activate scheduling

- [ ] **Step 1: Activate the workflow**

Toggle `Active` in the n8n editor.

- [ ] **Step 2: Sanity-check executions over the next 24h**

n8n → `Executions` page → confirm the cron fired every 6 hours and either creates new pages or no-ops. No red rows.

- [ ] **Step 3: Commit any final docs/parser tweaks** discovered during smoke test.

```bash
git add -A
git commit -m "chore: smoke-test fixes from first activation"
```

---

## Done criteria

- [ ] All parser unit tests pass (`npm test`).
- [ ] `docker compose up -d` brings n8n up cleanly on `localhost:5678`.
- [ ] First manual workflow run creates Notion pages with the 4 H2 sections rendered.
- [ ] Second manual run creates 0 new pages.
- [ ] Forced-failure run creates a `Status = Failed` page with an error callout.
- [ ] Workflow toggled Active; at least one auto-scheduled execution observed.
