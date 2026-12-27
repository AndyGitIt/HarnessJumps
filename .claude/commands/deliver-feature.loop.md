---
name: deliver-feature-loop
description: >
  The schedulable prompt that drives the delivery loop from Claude Code.
  Pair it with `/loop` to advance a feature through the loop's five capabilities —
  Discover, Plan, Execute, Verify & Recover, Complete. Each tick advances the loop
  by exactly one capability and then stops, so the two human gates (approve the
  plan, authorize the merge) are always respected.
argument-hint: "The loop issue number, e.g. 1"
---

# Recurring prompt: advance the delivery loop by one capability

This is the engine `/loop` runs. `/loop` schedules this prompt to re-run **for the
session**; each tick performs **one** capability and stops, so closing the terminal stops
the loop. Run it with:

```text
/loop 15m advance the delivery loop for issue #1 by one capability using @.claude/commands/deliver-feature.loop.md
```

## What to do on each tick

1. **Load policy.** Read `CLAUDE.md` (always-on rules) and run the `deliver-feature`
   skill — that skill is the source of truth for the five capabilities and the two gates.
2. **Reconstruct state.** Identify the target loop issue (the number passed to this prompt,
   or the open issue labeled `loop`). Read the issue **and** any open PR that references it
   through the GitHub MCP connector. The thread is the loop's only memory — determine where
   you are from it, do not assume.
3. **Advance exactly one capability**, following the skill's decision flow:
   - No understanding comment yet → **Discover** (post goals, constraints, assumptions,
     open questions). No code.
   - Understanding posted, no plan yet → **Plan** (post the reviewable plan), then **stop
     and wait** — do not Execute until a human replies `plan approved`. *(Human gate 1.)*
   - Plan not yet approved → **stop**. Re-check next tick.
   - Plan approved, work remaining → do the next **Execute** slice, then ensure
     **Verify & Recover** runs; on a red check or review comment, patch and re-verify.
   - All acceptance boxes checked + CI green → **Complete**: announce the loop is ready for
     the **merge gate** and **stop** — do not merge. *(Human gate 2.)*
4. **Write state back to the thread** so the next tick can pick up exactly where you left off.

## Keep the log and keep moving

- **Start of every tick:** read `LOOP_LESSONS.md` and `loop-notes/log.md` (if it exists),
  and apply what they say.
- **As you work:** when something goes wrong, is retried, looks risky or rests on a guess,
  append one line to `loop-notes/log.md`: date, issue, what happened, what you did about it.
  Then carry on. A log entry never replaces a human gate or a required halt.
- **At the plan gate and at Complete:** list the new log entries in the terminal reply. In
  the issue comment give only the number of them. The log is private: never commit it or
  copy its text into an issue or pull request.
- **Lessons:** to make a lesson permanent, propose one line for `LOOP_LESSONS.md` in the
  pull request. It counts only once a person merges it. Never put secrets or private
  details in it.

## Hand back to the person

Every time a tick stops (at a human gate, on a failure, or at Complete), end the issue
comment and the terminal reply with a `### Hand-back` section. The person should not have
to read the thread or ask. Answer all five, in plain words, one or two lines each:

1. **Goal:** what this issue is trying to achieve.
2. **What changed:** since the person last acted.
3. **Why:** the reason for those changes, including any assumption made.
4. **Evidence:** links to the checks, tests, commits or PR that show it. If there is none,
   say "none yet".
5. **What I need from you:** the single next action, with the exact words or link, or
   "Nothing". At Complete or on a halt, also say to stop the `/loop` schedule.

## Non-negotiable bounds

- Never push directly to `main`; never bypass required checks (the `pre-pr` hook enforces this).
- Never cross a human gate autonomously: stop before Executing without `plan approved`, and
  stop before merging.
- Sensitive areas (auth, payments, PII, production) add a hard gate regardless of CI — halt
  and ask.
- Idempotent per tick: if the current capability is already satisfied, do nothing and wait
  for the next tick.
