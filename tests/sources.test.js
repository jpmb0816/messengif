import test from 'node:test';
import assert from 'node:assert/strict';
import { activeSources, DEFAULTS, interleave, matchReaction, parseAnime, parseCommons, parseGiphy, parseKlipy } from '../src/sources.js';

test('KLIPY: maps files, drops ads', () => {
  const f = (url) => ({ url, width: 200, height: 100 });
  const { items, more } = parseKlipy({ data: { has_next: true, data: [
    { id: 1, title: 'Cat', type: 'gif', file: { md: { gif: f('m.gif') }, sm: { webp: f('s.webp') } } },
    { type: 'ad', content: '<x>' },
  ] } });
  assert.equal(items.length, 1);
  assert.equal(items[0].url, 'm.gif');
  assert.equal(items[0].preview, 's.webp');
  assert.ok(more);
});

test('GIPHY: maps images and pagination', () => {
  const { items, more } = parseGiphy({
    data: [{ id: 'a', images: { original: { url: 'o.gif', width: '10', height: '20' } } }],
    pagination: { offset: 0, count: 1, total_count: 1 },
  });
  assert.equal(items[0].height, 20);
  assert.equal(more, false);
});

test('Commons: skips still and oversized images', () => {
  const p = (pageid, duration, size) => ({ pageid, index: pageid, title: 'File:A_b.gif', imageinfo: [{ duration, size, url: 'u' }] });
  const { items } = parseCommons({ query: { pages: [p(3, 1, 9e9), p(2, 0, 1), p(1, 1, 1)] } });
  assert.deepEqual(items.map((i) => i.id), ['commons:1']);
  assert.equal(items[0].title, 'A b');
});

test('reactions match names, phrases and synonyms', () => {
  assert.equal(matchReaction('slow clap'), 'slowclap');
  assert.equal(matchReaction('LOL'), 'laugh');
  assert.equal(matchReaction('quantum'), null);
});

test('anime: removes duplicate random results', () => {
  assert.equal(parseAnime([{ url: 'a/1.gif' }, { url: 'a/1.gif' }, {}], 'hug').length, 1);
});

test('sources without a key are skipped; Strict skips Commons', () => {
  assert.deepEqual(activeSources(DEFAULTS), ['anime', 'commons']);
  assert.deepEqual(activeSources({ ...DEFAULTS, safety: 'strict' }), ['anime']);
});

test('interleave alternates lists', () => assert.deepEqual(interleave([[1, 2, 3], ['a']]), [1, 'a', 2, 3]));
