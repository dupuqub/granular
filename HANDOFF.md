# Granular handoff

[Live workspace](https://dupuqub.github.io/granular/) · [UI baseline v0.0.9](https://github.com/dupuqub/granular/commit/e3a4115d52ab5d90e34cc2de0f2199faf8209dc9)

The current milestone is a working browser UI prototype. No engine work is queued. Start with [collaboration rules](AGENTS.md), [design intent](design/intent.md) and the current branch diff. Keep this snapshot current when behavior changes.

## Reproduce the key interaction

1. Reload. Project shows the sample hierarchy, Stage contains the welcome lobby with zero tabs, and Vision shows Test room dimensions.
2. Double-click Test room. Single-click Player. Stage stays on Test room while Vision shows Player variables. This independence lets an author inspect an actor without leaving the scene.
3. Change Speed from 240 to 250 and leave the field. Choose Open in Stage. Both views of Player should show 250. Opening Player again should reuse its tab.
4. Close Test room, then Player. Stage returns to the lobby. Player remains selected. Reload to discard sample edits.
5. Drag either divider or focus it and use the arrow keys. At 800 CSS pixels or narrower, use the zone switcher. Stage appears first and tapping a Project item shows Vision.

The v0.0.9 Chrome check covered startup, independent selection, a shared Speed edit, two tabs, last-tab closure, keyboard resizing and narrow-screen navigation. Pointer dragging and duplicate-tab reuse still need explicit checks.

## Where to work

| File | Responsibility |
| --- | --- |
| [index.html](docs/index.html) | Shell, welcome copy, menus, dialogs, version and asset URLs |
| [workspace.js](docs/workspace.js) | Sample items, selected item, active document, open tabs, property fields and resizing |
| [workspace.css](docs/workspace.css) | Three zones, dividers, Stage sizing and narrow-screen switcher |
| [lobby.js](docs/lobby.js) | Mechanic studies, collections, keyboard shortcuts and menu dismissal |
| [style.css](docs/style.css) | Shared shell, lobby, dialogs and typography |

The scripts are deferred classic scripts. Load lobby.js first because workspace.js uses its find helper. Keep editor focus separate from lobby shortcuts. The selected item and active document may differ even when both show similar fields.

## Boundaries and open decisions

- Stage owns the lobby whenever no tabs are open. Never add the lobby to the tab list. Keep the compact header, versioned footer, text wordmark and technical diagrams. The ASCII mark `[ . ]` remains a proposal.
- The sample project and property forms demonstrate navigation. Scene, actor, art and sound tabs share a generic form. There is no project persistence, asset editing, simulation or renderer. Menu items marked WIP are proposals.
- Browser-first JavaScript, readable code and separation of logic from rendering are established. WebGL 2 is the first renderer target. The data contract, step order and collision policy remain open.
- For mechanics discussions, start with the [moving-wall cases](design/intent.md). Trace when jump input arrives, when contact is observed, when the wall moves and what the jump reads. Keep contact detection, response and movement distinct. Authors need control and players should be able to inspect the order.
- A useful next design question is what belongs on Stage when Vision already exposes the same fields. A scene layout beside actor properties is one candidate. Wait for direction before building specialized editors.

## Release checks

Follow the [README](README.md#preview) and [lobby walkthrough](design/lobby.md#walkthrough). Run `node --check docs/lobby.js` and `node --check docs/workspace.js`. For a UI release, increment the footer patch and synchronize version queries in both index.html and lobby.js. GitHub Pages serves main from docs/. Confirm deployment and check the live footer on desktop and mobile. Documentation-only changes leave the UI version alone.
