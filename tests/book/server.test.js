// Integration tests over HTTP. The browser-level happy path is a separate test.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockClient } = require('../../src/book/api/client.js');
const { createApp } = require('../../src/book/server.js');

const ANSWERS = ['SFO', 'JFK', '2027-01-10', '2027-01-17', '2', 'economy', '900'];

async function startApp(t, options = {}) {
  const server = createApp({ today: () => '2026-12-27', ...options });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://127.0.0.1:${server.address().port}`;
}

// A minimal browser session: remembers the cookie between calls.
function createSession(base) {
  let cookie;
  return async (method, message) => {
    const response = await fetch(`${base}/book/chat`, {
      method,
      headers: { ...(cookie && { cookie }), ...(method === 'POST' && { 'Content-Type': 'application/json' }) },
      body: method === 'POST' ? JSON.stringify({ message }) : undefined,
    });
    cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    return { status: response.status, ...(await response.json()) };
  };
}

test('a full conversation ends with three ranked options and survives a reload', async (t) => {
  const chat = createSession(await startApp(t));
  assert.match((await chat('GET')).reply, /flying from/);
  let last;
  for (const message of ANSWERS) last = await chat('POST', message);
  assert.equal(last.status, 200);
  assert.deepStrictEqual(last.options.map(({ rank }) => rank), [1, 2, 3]);
  assert.ok(last.options.every(({ rationale }) => rationale));
  assert.deepStrictEqual((await chat('GET')).options, last.options);
});

test('the trip summary comes with the three options once every detail is in', async (t) => {
  const chat = createSession(await startApp(t));
  let last;
  for (const message of ANSWERS) last = await chat('POST', message);
  assert.equal(last.summary, 'SFO → JFK, 2027-01-10 to 2027-01-17, 2 passengers, Economy, budget 900 USD');
  assert.equal(last.options.length, 3);
  assert.equal((await chat('GET')).summary, last.summary);
});

test('a missing detail gives no summary and no error, and the chat keeps asking', async (t) => {
  const chat = createSession(await startApp(t));
  let last;
  for (const message of ANSWERS.slice(0, -1)) last = await chat('POST', message);
  assert.equal(last.status, 200);
  assert.equal(last.summary, null);
  assert.equal(last.options.length, 0);
  assert.match(last.reply, /total budget/);
});

test('invalid input gets a clarifying prompt and keeps earlier answers', async (t) => {
  const chat = createSession(await startApp(t));
  assert.match((await chat('POST', 'ZZZ')).reply, /don't recognize/);
  await chat('POST', 'SFO');
  await chat('POST', 'JFK');
  const rejected = await chat('POST', '2027-02-30');
  assert.equal(rejected.status, 200);
  assert.match(rejected.reply, /YYYY-MM-DD/);
  assert.deepStrictEqual(rejected.slots, { origin: 'SFO', destination: 'JFK' });
});

test('sessions are separate and can start over', async (t) => {
  const base = await startApp(t);
  const first = createSession(base);
  const second = createSession(base);
  await first('POST', 'SFO');
  assert.deepStrictEqual((await second('GET')).slots, {});
  assert.deepStrictEqual((await first('DELETE')).slots, {});
  assert.deepStrictEqual((await first('GET')).slots, {});
});

test('a failed flight search keeps the answers and can be retried', async (t) => {
  t.mock.method(console, 'error', () => {});
  const client = createMockClient();
  let down = true;
  const flaky = {
    ...client,
    searchItineraries: async (query) => {
      if (down) throw new Error('unavailable');
      return client.searchItineraries(query);
    },
  };
  const chat = createSession(await startApp(t, { client: flaky }));
  let last;
  for (const message of ANSWERS) last = await chat('POST', message);
  assert.equal(last.status, 502);
  assert.match(last.reply, /try again/);
  down = false;
  assert.equal((await chat('POST', 'retry')).options.length, 3);
});

test('malformed requests are refused', async (t) => {
  const base = await startApp(t);
  const post = (body, type = 'application/json') =>
    fetch(`${base}/book/chat`, { method: 'POST', headers: { 'Content-Type': type }, body });
  assert.equal((await post('{')).status, 400);
  assert.equal((await post('{}', 'text/plain')).status, 415);
  assert.equal((await post(JSON.stringify({ message: 'x'.repeat(5000) }))).status, 413);
  assert.equal((await post('null')).status, 200);
  assert.equal((await fetch(`${base}/book/chat`, { method: 'PUT' })).status, 405);
  assert.equal((await fetch(`${base}/book/../server.js`)).status, 404);
});

test('the page is served with security headers and a protected cookie', async (t) => {
  const base = await startApp(t);
  const page = await fetch(`${base}/book`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.match(page.headers.get('content-security-policy'), /default-src 'none'/);
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
  const chat = await fetch(`${base}/book/chat`);
  assert.match(chat.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
});
