# Granular design brief

## Working direction

**Browser first.** Granular should be usable from a browser. A desktop installation cannot be a prerequisite for the core workflow.

**Comfort matters.** A developer returning after six months should be able to find a rule, read its conditions and change it without tracing unrelated systems. When two designs work, consider which one is easier to understand and maintain. Give performance concerns a concrete example before trading away clarity.

**Simulation and rendering have separate jobs.** JavaScript game logic owns the state of the game. The initial 3D renderer will target WebGL 2. A renderer should be able to read a description of the world without game logic depending on WebGL objects. The renderer library, data format, timing model and handling of 2D scenes are open questions.

**One repository for now.** Keep changes to the two sides easy to review together. Keep their responsibilities distinct even while they live here. There is no engine implementation yet.

**Design the experience together.** The project owner leads UI and interaction decisions. Use a concrete interaction to discuss what the engine must expose. A sketch can change without committing the engine to a particular architecture.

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
