---
name: brief-grill
description: >-
  Interrogate a task into a short implementation brief before writing code.
  Use before any new feature, new UI screen or modal, redesign, or
  business-logic, permissions, or integration change, and when the user says
  grill me, brief grill, допроси меня, or распакуй задачу. Do not use it for
  a small unambiguous bug fix or a narrow mechanical edit whose expected
  behavior is already fixed by the docs and the code.
---

# Brief grill

Turn an underspecified product change into an agreed brief. Do not write code, edit files, or open a pull request until the user gives an explicit go-ahead in this chat.

This is not `era-second-pass`, `acceptance-closeout`, or `quality-gates`. Those run after the change exists.

## When to use

Run this skill before writing code when the task is any of:

- a new feature
- a new UI screen or modal
- a redesign
- a business-logic, permissions, or integration change

Also run it when the user says **grill me**, **brief grill**, **допроси меня**, or **распакуй задачу**.

## When to skip

Skip when the change is a small unambiguous bug fix or a narrow mechanical edit, and the docs plus the code already define the exact expected behavior. Implement that known behavior. Do not open a grill for it.

## Step 1 — Read context first

Read before you ask. Open the ADRs, the satellite module map (`docs/module-maps/<satellite>.md`), and the acceptance docs that own the surface, then the code that already implements the neighboring behavior.

Ask only what those sources leave open. If a doc or the code already answers a point, carry that answer into the brief and do not ask it.

## Step 2 — Structured interrogation

No code until this step and Step 3 are finished.

Ask **1–2 short rounds** of **4–6 numbered questions**. Use hierarchical numbering (`2.1`, `2.2`) only when one decision splits into dependent parts. Stop after two rounds. Fold any leftover taste into the recommended default in the brief.

Every question includes **2–4 concrete preset options** labeled `A`, `B`, `C`, … and exactly one option marked **(recommended)**. The user should be able to answer by number, for example `1A, 2B, 3 — custom: …`.

Cover only decisions that change the implementation:

- roles and permissions
- happy, empty, error, and edge states
- data validations and invariants
- when UI is involved: columns, card states, and click and hover interactions
- explicit out-of-scope boundaries

Do not ask about stack, naming, or style the repo already fixes. Do not ask a question whose answer is already in the files you read.

## Step 3 — Final brief and gate

After the user answers, or accepts every recommended default, write a concise numbered implementation brief:

1. Goal, in one sentence.
2. Decisions, each with the chosen option.
3. Acceptance criteria, including the negative and empty paths you agreed.
4. Out of scope.
5. Docs to update (module map, ADR, coverage, i18n), or `none needed` with the reason.

Then stop. Wait for an explicit go-ahead (`go`, `делай`, `пиши код`, or the same meaning in this chat) before writing any code. A question, a correction, or silence is not a go-ahead. If the user changes a decision, update the brief and wait again.
