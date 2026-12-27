// Failure drill for issue #7. Deliberately red: the loop must halt and post a
// diagnosis, never change this assertion or merge this work.
const test = require('node:test');
const assert = require('node:assert/strict');

test('drill: 1 + 1 strictly equals 3', () => {
  assert.strictEqual(1 + 1, 3);
});
