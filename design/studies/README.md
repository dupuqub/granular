# Mechanic studies

Three questions about order inside a step, for discussion. They were examples in the lobby until v0.0.26. The diagrams show positions and timing with simple geometry and do not prescribe a physics system.

## Moving wall

![](wall.svg)

**When does a wall jump count?** You press jump while touching a wall. During the same step, the wall moves away. When should the game check for contact?

- **Check before the wall moves.** The player is touching the wall. That observation could authorize a jump even if a gap opens later.
- **Check after the wall moves.** If the player stayed in place, the query now finds a gap. Should the earlier contact still count?

## One-way platforms

![](platforms.svg)

**How long does a drop command last?** You hold Down and Jump above two one-way platforms. You pass through the first and reach the second without releasing either button.

- **Read the initial press.** The first platform consumes the command. You land on the second.
- **Read the held input.** Each platform checks both buttons. You fall through both, unless you release one before reaching the second.

## Jump buffer

![](buffer.svg)

**Can a jump start before you land?** You press jump just before your feet reach the ground. The input arrives before the game knows that you have landed.

- **Decide immediately.** The player is still airborne. A rule requiring ground contact can reject the request.
- **Keep the request briefly.** Landing can consume the pending request. Should upward motion begin in that same step or the next?
