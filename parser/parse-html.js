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

module.exports = { findSections, extractApplePodcast, extractSpotify, nodeToRichText };
