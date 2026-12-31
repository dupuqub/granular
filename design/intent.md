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

## Two moving-wall cases

Assume a player is touching the left face of a wall and wants to jump left.

### The wall is moving left with the jump

The wall could carry the player left before launch. The jump could also inherit some of the wall’s velocity. If both rules apply, how much motion does each contribute, and when? Two sequences could produce the same position after one step but different velocities entering the next.

A useful explanation for the player would distinguish the wall’s displacement, the player’s displacement while in contact, the launch impulse, and any correction made after launch.

### The wall moves right, away from the player

This is the example in the lobby. A contact check at the start of the step can find the wall. If the wall then moves right and the player stays put, a later check can find a gap. Which observation should a jump request use?

## Open questions

1. Which observation of contact, if any, authorizes the jump?
2. When does motion from the wall affect position, velocity, or both?
3. What should a player be able to inspect to distinguish those cases?
4. What changes if the wall reverses direction during that step?

This example is a design question. There is no prescribed outcome yet. Timing, execution order, representation, tooling and the player interface remain open.
