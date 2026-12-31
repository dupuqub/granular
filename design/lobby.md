# Lobby notes

The lobby is a sketch of the first screen a person sees after opening Granular. Everything here is provisional.

## How it behaves

- Granular opens with no project. Stage shows the lobby, and Project and Vision show only their headings.
- Stage also shows the lobby whenever no tabs are open, including after the last one closes. The lobby never enters the tab list.
- Open project works, in the lobby and in the File menu. New project and the View and Help commands are disabled proposals. The ASCII mark `[ . ]` is also a proposal.
- The header shows the loaded version. There is no footer, so the work areas get its height.

## What left the lobby

The three illustrated examples left in v0.0.15, with the Examples and Recent projects shelf. They were text and diagrams, not projects, and they aren't [good for every project](intent.md#decided). They are kept as [mechanic studies](studies/README.md). Recent projects can return when there is something to remember.

## Change the sketch

- Change the actions and the list of projects in [index.html](../docs/index.html).
- Adjust spacing, colours and responsive layout in [style.css](../docs/style.css).

## Walkthrough

1. Open the lobby. Check that New project is visibly unfinished, and that no tab strip shows.
2. Choose Open project, then close it with Escape and with Close.
3. Check File, View and Help with the keyboard. Press ? for keyboard help.
4. On a narrow display, check keyboard focus and horizontal overflow.

## Open

- Should the first decision be about a project at all?
- What would a returning visitor want to see first?
