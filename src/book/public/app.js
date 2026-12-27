const log = document.getElementById('log');
const form = document.getElementById('chat');
const input = document.getElementById('message');
const reset = document.getElementById('reset');

const UNREACHABLE = 'I could not reach the server. Please try again.';
let busy = false;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function addMessage(speaker, text, options = [], summary = null) {
  const message = element('div', '', `message ${speaker === 'You' ? 'passenger' : 'assistant'}`);
  const line = element('p');
  line.append(element('strong', `${speaker}: `), text);
  message.append(line);
  if (options.length > 0) {
    // The trip summary sits above the ranked options; null means none is shown.
    if (summary) message.append(element('p', summary, 'trip-summary'));
    const list = element('ol');
    for (const option of options) {
      const item = element('li');
      item.append(element('strong', option.id), ` ${option.rationale}`);
      list.append(item);
    }
    message.append(list);
  }
  log.append(message);
  log.scrollTop = log.scrollHeight;
}

async function callChat(method, message) {
  const request = { method };
  if (message !== undefined) {
    request.headers = { 'Content-Type': 'application/json' };
    request.body = JSON.stringify({ message });
  }
  const response = await fetch('/book/chat', request);
  const body = await response.json();
  if (!body.reply) throw new Error(body.error);
  return body;
}

// One request at a time. The input stays enabled so keyboard focus is not lost.
async function run(action) {
  if (busy) return;
  busy = true;
  try {
    await action();
  } catch {
    addMessage('Assistant', UNREACHABLE);
  } finally {
    busy = false;
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  run(async () => {
    const message = input.value;
    const { reply, options, summary } = await callChat('POST', message);
    addMessage('You', message);
    addMessage('Assistant', reply, options, summary);
    input.value = '';
  });
});

reset.addEventListener('click', () => {
  run(async () => {
    const { reply } = await callChat('DELETE');
    log.replaceChildren();
    addMessage('Assistant', reply);
    input.value = '';
    input.focus();
  });
});

run(async () => {
  const { reply, slots, options, summary } = await callChat('GET');
  const saved = Object.entries(slots).map(([name, value]) => `${name} ${value}`);
  if (saved.length > 0) addMessage('Assistant', `Welcome back. So far I have: ${saved.join(', ')}.`);
  addMessage('Assistant', reply, options, summary);
});
