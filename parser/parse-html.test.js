const test = require('node:test');
const assert = require('node:assert/strict');
const cheerio = require('cheerio');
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

test('parsePost sets Published Date to null when pubDate is missing', () => {
  const result = parsePost({
    title: 'No date',
    link: 'https://example.com/x',
    pubDate: null,
    contentEncoded: '<h2>情境對話 Dialogue</h2><p>test</p>',
  });
  assert.equal(result.properties['Published Date'].date, null);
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
