# Working on Granular

Read [README.md](README.md) and [design/intent.md](design/intent.md) before proposing changes. Inspect the current files and working tree. Preserve unrelated edits.

## Collaboration

- Treat design discussion as discussion. If the owner is exploring an idea, reason through it with them. Wait for a request to implement it.
- Keep changes small enough to explain and verify independently. Avoid speculative scaffolding, packages and architecture.
- Preserve distinctions in the owner's vocabulary. Ask about an ambiguity only when it changes the requested work.
- Separate observations, interpretations and proposals. Never record a proposal as a decision simply because an assistant suggested it.
- When asked to capture a decision, record its rationale, the concrete example it serves, and any remaining uncertainty in the design notes. Do not copy private conversations into this public repo.

## Reasoning about mechanics

Use a concrete step. Identify the input, the state each operation reads, what it changes, and which later operation sees that change. Show where swapping two operations would alter the result. State any assumptions explicitly.

A contact query, a response to contact, and an update to position can happen at different times. Preserve those distinctions while discussing a mechanic. Do not assume a particular update loop, physics library, clock or event format.

When behavior is eventually implemented, verify intermediate states as well as the end result. Describe exactly what was tested and what remains unverified. For the current static site, use the checks in the README.

## Current boundaries

Browser-first is a project constraint. WebGL 2 is the starting renderer target. Keep rendering concerns out of game logic. Favor code a returning human can follow and edit.

For the first screen, read [design/lobby.md](design/lobby.md). WIP controls show where an interaction might live. Their presence does not authorize implementing an editor, runtime, file format or storage system.

For each published lobby change, increment the patch version in the docs/index.html footer and match its ?v= asset references. Verify the displayed version on Pages.
