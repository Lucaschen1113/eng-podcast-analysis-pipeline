// parser/parse-html.js
// All exports here also get pasted (minus module.exports) into the n8n Code node.

const cheerio = require('cheerio');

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

function extractApplePodcast($) {
  const link = $('a[href*="podcasts.apple.com"]').first();
  return link.length ? link.attr('href') : null;
}

function extractSpotify($) {
  const link = $('a[href*="spotify.com"]').first();
  return link.length ? link.attr('href') : null;
}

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
    } else if (tag === 'img') {
      const src = $(node).attr('src');
      if (src && /^https?:\/\//.test(src)) {
        blocks.push({
          type: 'image',
          image: { type: 'external', external: { url: src } },
        });
      }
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
  });
  return blocks;
}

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

const SECTION_HEADINGS = [
  { key: 'dialogue', label: '情境對話 Dialogue' },
  { key: 'takeaway', label: '三句必背 Takeaway' },
  { key: 'vocabulary', label: '重點單字 Vocabulary Boost' },
  { key: 'patterns', label: '重點句型 Sentence Patterns' },
];

function isoDate(pubDate) {
  if (pubDate == null) return null;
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
