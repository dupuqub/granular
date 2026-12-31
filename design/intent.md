# What happens inside a step?

## Established goals

- **Author control.** The developer needs to know when a collision is detected, which state is visible then, and when a response changes that state.
- **Player understanding.** Players who want to investigate a mechanic should be able to tell what triggered during a step and in what order.

## A question to keep testing

A player jumps from a moving wall. The wall travels in the same direction as the jump.

Imagine the player is touching the wall at the start of the step. The wall moves away before the player moves. A contact query made now could report a gap. A query made at the beginning could have reported contact. The same input might produce different results before we even consider jump speed.

If the jump does happen, the final position alone may not explain it. The wall might have carried the player before launch, or the jump might have inherited velocity. Those can look identical for one step and diverge on the next.

## Open questions

1. Which observation of contact, if any, authorizes the jump?
2. When does motion from the wall affect position, velocity, or both?
3. What should a player be able to inspect to distinguish those cases?
4. What changes if the wall reverses direction during that step?

This example is a design question. There is no prescribed outcome yet. Timing, execution order, representation, tooling and the player interface remain open.
