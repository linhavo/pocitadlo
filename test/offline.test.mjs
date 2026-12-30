import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8');
const all = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1]);

test('the service worker caches every file the app loads', () => {
  const cached = all(read('sw.js').match(/FILES = \[(.*?)\]/s)[1], /'(.*?)'/g);
  const linked = all(read('index.html'), /(?:href|src)="(.*?)"/g);
  const imported = cached.filter((file) => file.endsWith('.js')).flatMap((file) => all(read(file), /from '\.\/(.*?)'/g));
  assert.deepEqual([...linked, ...imported].filter((file) => !cached.includes(file)), []);
  assert.deepEqual(cached.filter((file) => !existsSync(new URL(file, root))), []);
});
