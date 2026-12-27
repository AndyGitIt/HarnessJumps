const test = require("node:test");
const assert = require("node:assert");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const script = path.resolve(__dirname, "../.github/hooks/scripts/loop_limits.py");

function project(limits = { max_ticks_per_issue: 2, max_active_loops: 1 }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "loop-"));
  fs.mkdirSync(path.join(dir, ".claude"));
  if (limits) fs.writeFileSync(path.join(dir, ".claude/loop_limits.json"), JSON.stringify(limits));
  return dir;
}

function hook(dir, payload) {
  return spawnSync("python3", [script], {
    input: JSON.stringify(payload),
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
  }).status;
}

const tick = (issue, session = "a") => ({
  hook_event_name: "UserPromptSubmit",
  session_id: session,
  prompt: `advance the delivery loop for issue #${issue} using @.claude/commands/deliver-feature.loop.md`,
});
const tool = (name, input) => ({ hook_event_name: "PreToolUse", tool_name: name, tool_input: input });

test("the run cap stops the loop", () => {
  const dir = project();
  assert.deepStrictEqual([1, 2, 3].map(() => hook(dir, tick(2))), [0, 0, 2]);
});

test("only one loop starts, and a job is not started twice", () => {
  const dir = project();
  assert.strictEqual(hook(dir, tick(2)), 0);
  assert.strictEqual(hook(dir, tick(3, "b")), 2);
  assert.strictEqual(hook(dir, tick(2, "b")), 2);
});

test("no limits file means no run", () => {
  assert.strictEqual(hook(project(null), tick(2)), 2);
});

test("a person's own prompt is not blocked", () => {
  assert.strictEqual(hook(project(null), { hook_event_name: "UserPromptSubmit", prompt: "hello" }), 0);
});

test("sensitive files, loop controls and the limits are off limits", () => {
  const dir = project();
  for (const file of ["src/auth/session.js", ".env", ".claude/loop_limits.json", ".github/workflows/verify.yml"]) {
    assert.strictEqual(hook(dir, tool("Write", { file_path: path.join(dir, file) })), 2, file);
  }
  assert.strictEqual(hook(dir, tool("Edit", { file_path: path.join(dir, "src/book/chat/rank.js") })), 0);
  assert.strictEqual(hook(dir, tool("Bash", { command: "rm .claude/loop_state.json" })), 2);
  assert.strictEqual(hook(dir, tool("Bash", { command: "npm test" })), 0);
});
