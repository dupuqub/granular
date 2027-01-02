# Working on Granular

Read the [design brief](design/intent.md) and the [handoff](HANDOFF.md) before proposing changes. Pull `main` first, because several sessions work on it. Inspect the current files and working tree. Preserve unrelated edits.

## Collaboration

- Treat design discussion as discussion. If the owner is exploring an idea, reason through it with them. Wait for a request to implement it.
- Treat the owner's choices as deliberate. When something looks odd, find out what it achieves before calling it wrong or simplifying it.
- Preserve distinctions in the owner's vocabulary. Ask about an ambiguity only when it changes the requested work.
- Separate observations, interpretations and proposals. Never record a proposal as a decision simply because an assistant suggested it.
- Change only what the owner named. Don't restyle or remove anything else on the way.
- For a new kind of interface, talk first and show a mock. Where other 3D software has a standard way, follow it instead of inventing one.
- Before version 0.1, prefer the better way over keeping old things working. Delete what nothing uses, and keep no code for old projects.
- The owner decides what the author sees and does. Technical choices are yours, and the owner doesn't review code. Check it yourself, and report in a few short lines what they can see and try.
- Keep changes small enough to explain and verify independently. Avoid speculative scaffolding, packages and architecture.
- Favor code a returning human can follow and edit.
- When asked to capture a decision, record its rationale, the concrete example it serves, and any remaining uncertainty in the design notes. Do not copy private conversations into this public repo.

## Reasoning about mechanics

Use a concrete step. Identify the input, the state each operation reads, what it changes, and which later operation sees that change. Show where swapping two operations would alter the result. State any assumptions explicitly.

A contact query, a response to contact, and an update to position can happen at different times. Preserve those distinctions while discussing a mechanic. Everything happens in [fixed steps](design/intent.md#steps-not-time), never in time. Do not assume a physics library or event format. Never present one order as the correct one.

When behavior is implemented, verify intermediate states as well as the end result. Describe exactly what was tested and what remains unverified.

## Checking and publishing

- Run the page and use it before publishing. Headless Chrome works, and a hidden tab pauses animation.
- Test a change to saving by saving, reloading and opening the project again. Look at the result, not only at "project saved".
- Test shadows with a 100 meter ground and a low bulb, on a real graphics card too. A small ground hides faults.
- Checked work goes straight to `main`, which publishes the site. Follow the [release checks](HANDOFF.md#release-checks).

## Boundaries

- Rendering and collision stay separate, and game logic never depends on rendering. The renderer and the game project know nothing about each other.
- A logic block must be [just as useful in a completely different game](design/intent.md#general-blocks-only).
- Before adding anything to the interface, check that it is [good for every project](design/intent.md#decided), not only the one in front of you.
- Controls marked WIP show where an interaction might live. Their presence does not authorize building an editor, runtime, file format or storage system.
- An outside AI may fill a branch named `gemini-workshop` with independent parts, in `workshop/`. Nothing from there enters `docs/` without our own review and tests.
- Give each fact one home. The [README](README.md#where-to-read) says which file holds what.
