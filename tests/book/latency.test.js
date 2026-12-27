// Non-functional requirement: p95 response under 2.5s, measured over HTTP.
// This runs against the mock client, so it covers our own overhead only. Real
// itinerary and fares APIs will need their own measurement.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../../src/book/server.js');

const P95_LIMIT_MS = 2500;
const CONVERSATIONS = 30;
const ANSWERS = ['SFO', 'JFK', '2027-01-10', '2027-01-17', '2', 'economy', '900'];

const p95 = (times) => [...times].sort((a, b) => a - b)[Math.ceil(times.length * 0.95) - 1];

test('p95 response time is under 2.5 seconds', async (t) => {
  const server = createApp({ today: () => '2026-12-27' });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const url = `http://127.0.0.1:${server.address().port}/book/chat`;

  const questionTimes = [];
  const searchTimes = [];
  for (let i = 0; i < CONVERSATIONS; i++) {
    const start = await fetch(url);
    await start.json();
    const headers = {
      'Content-Type': 'application/json',
      cookie: start.headers.get('set-cookie').split(';')[0],
    };
    for (const message of ANSWERS) {
      const began = performance.now();
      const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ message }) });
      const { options } = await response.json();
      const elapsed = performance.now() - began;
      (options.length > 0 ? searchTimes : questionTimes).push(elapsed);
    }
  }

  // The flight search is measured separately so quick questions cannot hide a slow search.
  assert.equal(searchTimes.length, CONVERSATIONS);
  t.diagnostic(`p95: questions ${p95(questionTimes).toFixed(1)}ms, search ${p95(searchTimes).toFixed(1)}ms`);
  assert.ok(p95(questionTimes) < P95_LIMIT_MS);
  assert.ok(p95(searchTimes) < P95_LIMIT_MS);
});
