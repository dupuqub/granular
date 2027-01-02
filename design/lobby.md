# Lobby notes

The lobby is a sketch of the first screen a person sees after opening Granular. Everything here is provisional.

## How it behaves

- Granular opens with no project, so Project and Vision show only their headings.
- Stage shows the lobby when no project is open. With one open and no tabs, it shows that project's name, its scenes and Close project instead. Neither enters the tab list.
- The header is compact, with a text wordmark and File, View and Help menus. New project and Open project work there and in the lobby. Most other commands are disabled proposals. The ASCII mark `[ . ]` is also a proposal.
- The header shows the loaded version, and says when a newer one is ready. There is no footer, so the work areas get its height.
- Recent projects shows first. Granular comes with no projects, so it starts empty. There are no examples yet. An example must be a real project that opens in Stage. The three illustrated questions are kept as [mechanic studies](studies/README.md).

## What the placement is testing

| Visitor's intention | Current placement | Question |
| --- | --- | --- |
| Start something | New project and Open project, side by side | Should the first decision be about a project at all? |
| Understand the tool | Examples, once there are any | Can one real project show what Granular does? |
| Resume work | Recent projects next to Examples | What would make a returning visitor want a different default? |

Recent projects lists what was saved in this browser, newest first, and can delete it. There are no accounts or tracking.

## Change the sketch

- Move the sections or change the actions in [index.html](../docs/index.html).
- Edit the examples in [lobby.js](../docs/lobby.js). Each has a title, a picture, a question and the address of its project folder.
- Adjust spacing, colours and responsive layout in [style.css](../docs/style.css).

## Keep it

The owner wants the welcome, the examples shelf with its two layouts and Recent projects here, and no examples that open nothing. The owner wants to start a project fresh, so nothing is there from the start. Ask before changing the lobby. A change to how projects load is not a reason to redesign it.

## Walkthrough

1. Open the lobby. Check that New project and Open project work, no tab strip shows, and the welcome message and the version in the header do.
2. Make a project. Stage shows its name, and the lobby goes away. Save it and choose Close project.
3. In the lobby, switch between grid and list. Check that the same projects remain available. With nothing saved, the switch isn't there.
4. Reload, and open the project from Recent projects. Close it again.
5. Check File, View and Help with the keyboard. In the lobby, press 1 or 2 to switch collections, V to switch the layout, and ? for keyboard help.
6. On a narrow display, check keyboard focus and horizontal overflow. Scroll and confirm the header stays visible.

## Open

Which projects are worth adding as examples?
