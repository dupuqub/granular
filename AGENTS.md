# Working on Granular

Read the [design brief](design/intent.md) and the [handoff](HANDOFF.md) before proposing changes. Inspect the current files and working tree. Preserve unrelated edits.

## Collaboration

- Treat design discussion as discussion. If the owner is exploring an idea, reason through it with them. Wait for a request to implement it.
- Treat the owner's choices as deliberate. When something looks odd, find out what it achieves before calling it wrong or simplifying it.
- Preserve distinctions in the owner's vocabulary. Ask about an ambiguity only when it changes the requested work.
- Separate observations, interpretations and proposals. Never record a proposal as a decision simply because an assistant suggested it.
- Keep changes small enough to explain and verify independently. Avoid speculative scaffolding, packages and architecture.
- Favor code a returning human can follow and edit.
- When asked to capture a decision, record its rationale, the concrete example it serves, and any remaining uncertainty in the design notes. Do not copy private conversations into this public repo.

## Reasoning about mechanics

Use a concrete step. Identify the input, the state each operation reads, what it changes, and which later operation sees that change. Show where swapping two operations would alter the result. State any assumptions explicitly.

A contact query, a response to contact, and an update to position can happen at different times. Preserve those distinctions while discussing a mechanic. Do not assume a particular update loop, physics library, clock or event format. Never present one order as the correct one.

When behavior is implemented, verify intermediate states as well as the end result. Describe exactly what was tested and what remains unverified.

## Boundaries

- Rendering and collision stay separate, and game logic never depends on rendering.
- Before adding anything to the interface, check that it is [good for every project](design/intent.md#decided), not only the sample.
- Controls marked WIP show where an interaction might live. Their presence does not authorize building an editor, runtime, file format or storage system.
- Give each fact one home. The [README](README.md#where-to-read) says which file holds what.
