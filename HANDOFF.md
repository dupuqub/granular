# Granular handoff

[Live workspace](https://dupuqub.github.io/granular/) · [UI baseline v0.0.9](https://github.com/dupuqub/granular/commit/e3a4115d52ab5d90e34cc2de0f2199faf8209dc9)

The current milestone is a working browser UI prototype, plus one scene of still planes and a first Gallery (v0.0.11) for looking at render and collision as two separate works. Start with [collaboration rules](AGENTS.md), [design intent](design/intent.md) and the current branch diff. Keep this snapshot current when behavior changes.

## Reproduce the key interaction

1. Reload. Project shows the sample hierarchy, Stage contains the welcome lobby with zero tabs, and Vision shows Test room dimensions.
2. Double-click Test room. Single-click Player. Stage stays on Test room while Vision shows Player variables. This independence lets an author inspect an actor without leaving the scene.
3. Change Speed from 240 to 250 and leave the field. Choose Open in Stage. Both views of Player should show 250. Opening Player again should reuse its tab.
4. Close Test room, then Player. Stage returns to the lobby. Player remains selected. Reload to discard sample edits.
5. Drag either divider or focus it and use the arrow keys. At 800 CSS pixels or narrower, use the zone switcher. Stage appears first and tapping a Project item shows Vision.

The v0.0.9 Chrome check covered startup, independent selection, a shared Speed edit, two tabs, last-tab closure, keyboard resizing and narrow-screen navigation. Pointer dragging and duplicate-tab reuse still need explicit checks.

## Look at the planes

1. Double-click Planes. Stage draws its four actors with WebGL 2, seen flat. Under them, five pairs look like contact and none is.
2. Choose Perspective, then drag. The planes sit at z 0, 1, 2 and 3. A higher z is closer to the camera.
3. Select Plane B and change Z to 2. It is now in contact with Plane C. Changing the view never changes a contact answer.

Contact requires planes to meet in x, y and z. Flattening z for collision is not built and is still being discussed. What else an actor or a scene should show is open.

## Change every plane at once

1. With Planes open, select Plane B. Vision separates its own values (position, z, size) from the color, which comes from the main Plane.
2. Choose Go to Plane in Gallery. Vision shows the main Plane's initial values and how many references each one changes.
3. Change Color and return to the Planes tab. All four planes have the new color and kept their own position, z and size.

A reference holds only its own values. Whether an author can edit the main object's values from inside a scene is open, so there they are shown and not editable. Player and Moving wall are older samples and have no main object.

## Where to work

| File | Responsibility |
| --- | --- |
| [index.html](docs/index.html) | Shell, welcome copy, menus, dialogs, version and asset URLs |
| [project.js](docs/project.js) | The sample project as plain data, read by all three zones |
| [references.js](docs/references.js) | Which values are a reference's own and which come from its main object |
| [gallery.js](docs/gallery.js) | The Gallery in Stage: every main object |
| [render.js](docs/render.js) | WebGL 2 drawing and the camera. Knows nothing about contact |
| [collision.js](docs/collision.js) | Contact answers per axis. Knows nothing about drawing |
| [scene.js](docs/scene.js) | A scene in Stage: passes the same planes to render and collision |
| [workspace.js](docs/workspace.js) | Selected item, active document, open tabs, property fields and resizing |
| [workspace.css](docs/workspace.css) | Three zones, dividers, Stage sizing and narrow-screen switcher |
| [lobby.js](docs/lobby.js) | Mechanic studies, collections, keyboard shortcuts and menu dismissal |
| [style.css](docs/style.css) | Shared shell, lobby, dialogs and typography |

The scripts are deferred classic scripts. Load lobby.js first because workspace.js uses its find helper, and workspace.js last because it uses all the others. Keep editor focus separate from lobby shortcuts. The selected item and active document may differ even when both show similar fields.

## Boundaries and open decisions

- Stage owns the lobby whenever no tabs are open. Never add the lobby to the tab list. Keep the compact header, versioned footer, text wordmark and technical diagrams. The ASCII mark `[ . ]` remains a proposal.
- The sample project and property forms demonstrate navigation. The Planes scene is drawn in Stage. Other tabs share a generic form. There is no project persistence, asset editing or simulation. Menu items marked WIP are proposals.
- Browser-first JavaScript, readable code and separation of logic from rendering are established. WebGL 2 is the first renderer target. The data contract, step order and collision policy remain open.
- For mechanics discussions, start with the [moving-wall cases](design/intent.md). Trace when jump input arrives, when contact is observed, when the wall moves and what the jump reads. Keep contact detection, response and movement distinct. Authors need control and players should be able to inspect the order.
- A useful next design question is what belongs on Stage when Vision already exposes the same fields. A scene layout beside actor properties is one candidate. Wait for direction before building specialized editors.

## Release checks

Follow the [README](README.md#preview) and [lobby walkthrough](design/lobby.md#walkthrough). Run `node --check` on each script in docs/. For a UI release, increment the footer patch and synchronize version queries in both index.html and lobby.js. GitHub Pages serves main from docs/. Confirm deployment and check the live footer on desktop and mobile. Documentation-only changes leave the UI version alone.
