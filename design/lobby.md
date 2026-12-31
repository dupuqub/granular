# First visit

The lobby is a sketch of the first screen a person sees after opening Granular. Everything here is provisional.

## Inside the engine

The lobby occupies the workspace between a persistent menu bar and a status bar. Only the workspace scrolls. The header provides File, View and Help. Click the logo for Appearance or press ? for shortcuts. The footer reports the loaded version, project state and current collection size. Keep design discussions in the repository.

The dark palette pairs mint controls with the orange square character. Nunito carries the main labels, and JetBrains Mono identifies commands and status. Both fonts are bundled with their OFL licenses in [fonts](../docs/fonts). Terminal is the default. Its >_ prompt doubles as a winking face. Appearance keeps Buddy and Tiles available. File, View and Help preview disabled commands. View groups inspection tools and Help groups learning resources. These are proposals. Only the logo preference is saved locally, when browser storage is available.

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
6. Open Appearance, try Buddy, Terminal and Tiles, and reload to check the local preference.
7. Check keyboard focus and horizontal overflow on a narrow display. Scroll the workspace and confirm the header and footer stay visible.

## Unresolved

Should an example eventually open a game, an editor or a step inspector? What should a player be able to explore without becoming an author? Leave those choices open until we have discussed the interaction.
