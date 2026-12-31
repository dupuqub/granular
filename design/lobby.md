# Lobby notes

The lobby is a sketch of the first screen a person sees after opening Granular. Everything here is provisional.

## How it behaves

- Granular opens with no project, so Project and Vision show only their headings.
- Stage shows the lobby whenever no tabs are open, including after the last one closes. The lobby never enters the tab list.
- The header is compact, with a text wordmark and File, View and Help menus. Open project works there and in the lobby. The other commands are disabled proposals. The ASCII mark `[ . ]` is also a proposal.
- The header shows the loaded version. There is no footer, so the work areas get its height.
- The diagrams show positions and timing with simple geometry. Their coordinates and arrows do not prescribe a physics system.

## What the placement is testing

| Visitor's intention | Current placement | Question |
| --- | --- | --- |
| Start something | New project and Open project, side by side | Should the first decision be about a project at all? |
| Understand the tool | Examples visible on arrival | Can a mechanic explain the value of inspecting one step? |
| Resume work | Recent projects next to Examples | What would make a returning visitor want a different default? |

Examples come first because a new visitor has no project history. The empty recent view makes that visible without inventing projects. There are no accounts, project storage or tracking.

## Change the sketch

- Move the sections or change the actions in [index.html](../docs/index.html).
- Edit the examples in [lobby.js](../docs/lobby.js). The three studies share text and illustrations between card and dialog. Planes has a `project` address instead, and opens it.
- Adjust spacing, colours and responsive layout in [style.css](../docs/style.css).

## Keep it

The owner wants the examples, their layout and Recent projects here. Ask before changing the lobby. A change to how projects load is not a reason to redesign it.

## Walkthrough

1. Open the lobby. Check that New project is visibly unfinished, Open project works, no tab strip shows, and the welcome message and the version in the header do.
2. Open each study. Read both cases, then use Escape or Close to return to the same card. Planes opens its project in Stage.
3. Switch between grid and list. Check that the same examples remain available.
4. Open Recent projects, then return using Browse examples.
5. Check File, View and Help with the keyboard. In the lobby, press 1 or 2 to switch collections, V to switch the example layout, and ? for keyboard help.
6. On a narrow display, check keyboard focus and horizontal overflow. Scroll and confirm the header stays visible.

## Open

Should an example eventually open a game, an editor or a step inspector?
