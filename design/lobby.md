# First visit

The lobby is a sketch of the first screen a person sees after opening Granular. Everything here is provisional.

## Inside the engine

The lobby occupies the workspace between a persistent menu bar and a status bar. Only the workspace scrolls. The header provides File, View and Help. The lobby appears whenever zero tabs are open, including after closing the last tab. Opening a tab replaces the lobby. The lobby itself never enters the tab list. Project and Vision flank Stage. Select a sample item to inspect it, double-click to open it. Stage tabs and Vision selection are independent. Edits to sample properties last until reload. On narrow screens switch zones using the zone names. Press ? for shortcuts. The footer reports the loaded version, project state and current collection size. Keep design discussions in the repository.

The header uses a text wordmark. JetBrains Mono carries the interface. The diagrams show positions and timing with simple geometry. File, View and Help preview disabled commands. View groups inspection tools and Help groups learning resources. These are proposals.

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
5. Check File, View and Help with the keyboard. Press 1 or 2 to switch collections, V to switch the example layout, and ? for keyboard help.
6. Check the absence of a tab strip, welcome message and footer version.
7. Check keyboard focus and horizontal overflow on a narrow display. Scroll the workspace and confirm the header and footer stay visible.

## Unresolved

Should an example eventually open a game, an editor or a step inspector? What should a player be able to explore without becoming an author? Leave those choices open until we have discussed the interaction.
