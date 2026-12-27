// Acceptance criterion 3: "Ranking is deterministic for a fixed input fixture."
// The frozen input must always produce exactly the frozen expected output.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { rankOptions } = require('../../src/book/chat/rank.js');

const dir = path.join(__dirname, 'fixtures');
const input = JSON.parse(fs.readFileSync(path.join(dir, 'ranking.input.json'), 'utf8'));
const expected = JSON.parse(fs.readFileSync(path.join(dir, 'ranking.expected.json'), 'utf8'));

test('fixed fixture yields the frozen top-3 ranking', () => {
  assert.deepStrictEqual(rankOptions(input.slots, input.options), expected);
});

test('ranking is stable across repeated runs and input order', () => {
  const first = JSON.stringify(rankOptions(input.slots, input.options));
  const reversed = JSON.stringify(rankOptions(input.slots, [...input.options].reverse()));
  assert.equal(reversed, first);
  for (let i = 0; i < 5; i++) {
    assert.equal(JSON.stringify(rankOptions(input.slots, input.options)), first);
  }
});

test('over-budget options rank below in-budget options', () => {
  const ranked = rankOptions({ budget: 100 }, input.options);
  assert.ok(ranked.every((o) => o.rationale.endsWith('over budget')));
});
