"""Loop bounds (book pp. 148-149), enforced by Claude Code hooks, not by reminders.

Reads the hook payload on stdin. Exit 0 allows, exit 2 blocks.
`python loop_limits.py report` prints the measurements.
`python loop_limits.py reset <issue>` releases a loop (a person runs this in Terminal).
"""
import json
import os
import re
import sys
import time

ROOT = os.environ.get("CLAUDE_PROJECT_DIR") or os.getcwd()
LIMITS = os.path.join(ROOT, ".claude", "loop_limits.json")
STATE = os.path.join(ROOT, ".claude", "loop_state.json")
LOG = os.path.join(ROOT, ".claude", "loop_log.jsonl")
ENGINE = "deliver-feature.loop.md"

PROTECTED = re.compile(r"(^|/)(\.claude|\.github)/")
SENSITIVE = re.compile(
    r"(auth|login|password|payment|billing|secret|credential|migration|deploy|\.env)",
    re.IGNORECASE,
)
SELF_TAMPER = re.compile(r"(loop_limits|loop_state|loop_log)")


def load(path, default):
    try:
        with open(path) as handle:
            return json.load(handle)
    except FileNotFoundError:
        return default


def save(state):
    with open(STATE + ".tmp", "w") as handle:
        json.dump(state, handle, indent=2)
    os.replace(STATE + ".tmp", STATE)


def log(event, **fields):
    fields.update(time=int(time.time()), event=event)
    with open(LOG, "a") as handle:
        handle.write(json.dumps(fields) + "\n")


def block(reason):
    log("blocked", reason=reason)
    print("loop limit: BLOCKED. " + reason, file=sys.stderr)
    sys.exit(2)


def on_prompt(data):
    prompt = data.get("prompt", "")
    if ENGINE not in prompt:
        log("human_prompt", session=data.get("session_id"))
        return
    found = re.search(r"issue\s*#?(\d+)", prompt, re.IGNORECASE)
    if not found:
        block("No issue number in the loop prompt.")
    issue = found.group(1)
    session = data.get("session_id", "")
    limits = load(LIMITS, None)
    if not limits:
        block("No .claude/loop_limits.json, so there is no cap.")
    state = load(STATE, {})
    others = [key for key in state if key != issue]
    if issue not in state:
        if len(others) >= limits["max_active_loops"]:
            block("Another loop is active (issue #%s)." % ", #".join(others))
        state[issue] = {"session": session, "ticks": 0, "started": int(time.time())}
    entry = state[issue]
    if entry["session"] != session:
        block("Issue #%s was already started by another session." % issue)
    if entry["ticks"] >= limits["max_ticks_per_issue"]:
        block("Issue #%s reached its cap of %d runs. Cancel the loop."
              % (issue, limits["max_ticks_per_issue"]))
    entry["ticks"] += 1
    save(state)
    log("tick", issue=issue, number=entry["ticks"], session=session)


def on_pre_tool(data):
    tool = data.get("tool_name", "")
    args = data.get("tool_input", {})
    if tool == "Bash":
        if SELF_TAMPER.search(args.get("command", "")):
            block("Only a person may touch the loop limits.")
        return
    path = args.get("file_path") or args.get("notebook_path") or ""
    if not path:
        return
    relative = os.path.relpath(path, ROOT) if os.path.isabs(path) else path
    relative = relative.replace(os.sep, "/")
    if PROTECTED.search(relative):
        block("%s is part of the loop's own controls. A person changes it." % relative)
    if SENSITIVE.search(relative):
        block("%s looks like a sensitive area. A person decides." % relative)


def report():
    rows = []
    try:
        with open(LOG) as handle:
            rows = [json.loads(line) for line in handle if line.strip()]
    except FileNotFoundError:
        pass
    def count(name):
        return sum(1 for row in rows if row["event"] == name)
    ticks = [row for row in rows if row["event"] == "tick"]
    print("runs: %d" % count("tick"))
    print("tool calls: %d" % count("tool"))
    print("tool failures: %d" % count("tool_failure"))
    print("human prompts: %d" % count("human_prompt"))
    print("stops at limits: %d" % count("blocked"))
    print("minutes from first to last run: %d"
          % ((ticks[-1]["time"] - ticks[0]["time"]) // 60 if ticks else 0))


def main():
    if sys.argv[1:2] == ["report"]:
        return report()
    if sys.argv[1:2] == ["reset"] and len(sys.argv) == 3:
        state = load(STATE, {})
        state.pop(sys.argv[2], None)
        save(state)
        log("reset", issue=sys.argv[2])
        return
    data = {}
    try:
        data = json.load(sys.stdin)
        event = data.get("hook_event_name")
        if event == "UserPromptSubmit":
            on_prompt(data)
        elif event == "PreToolUse":
            on_pre_tool(data)
        elif event == "PostToolUse":
            log("tool", tool=data.get("tool_name"))
        elif event == "PostToolUseFailure":
            log("tool_failure", tool=data.get("tool_name"))
    except Exception as error:  # fail closed where a limit is at stake
        print("loop limit: error: %s" % error, file=sys.stderr)
        if data.get("hook_event_name") == "PreToolUse" or ENGINE in data.get("prompt", ""):
            sys.exit(2)


if __name__ == "__main__":
    main()
