# First visit

The lobby is a sketch of the first screen a person sees after opening Granular. Everything here is provisional.

## What the placement is testing

| Visitor's intention | Current placement | Question |
| --- | --- | --- |
| Start something | New project and Open project, side by side | Should the first decision be about a project at all? |
| Understand the tool | Examples visible on arrival | Can a mechanic explain the value of inspecting one step? |
| Resume work | Recent projects next to Examples | What would make a returning visitor want a different default? |

The lobby offers examples first because a new visitor has no project history. The empty recent view makes that state visible without inventing projects. Project actions are disabled and marked WIP. The prototype has no accounts, project storage or tracking.

## Change the sketch

- Move the sections or change the actions in [index.html](../docs/index.html).
- Edit the three examples in [lobby.js](../docs/lobby.js). The cards and dialogs share the same text and illustrations.
- Adjust spacing, colours and responsive layout in [style.css](../docs/style.css).
- The illustrations are static SVGs. Their coordinates and arrows do not prescribe a physics system.

## Walkthrough

1. Open the lobby with no history. Check that project actions are visibly unfinished and the examples are available.
2. Open each example. Read both cases, then use Escape or Close to return to the same card.
3. Switch between grid and list. Check that the same examples remain available.
4. Open Recent projects, then return using Browse examples.
5. Check link destinations, keyboard focus and horizontal overflow on a narrow display.

## Unresolved

Should an example eventually open a game, an editor or a step inspector? What should a player be able to explore without becoming an author? Leave those choices open until we have discussed the interaction.
