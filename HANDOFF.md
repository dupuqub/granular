# Granular handoff

[Live site](https://dupuqub.github.io/granular/)

What works now is a workspace with Project, Stage and Vision, one scene of still planes and a first Gallery. There is no movement, step order, behavior, light, texture, saving or loading. Start with the [collaboration rules](AGENTS.md) and the [design brief](design/intent.md), which holds what is decided and what is open. Update this file when behavior changes.

## See what works

**Workspace**

1. Reload. Project lists the sample items, Stage shows the lobby, and Vision shows the Planes scene's name.
2. Double-click Test room, then single-click Player. Stage stays on Test room while Vision shows Player, so an author can inspect an actor without leaving the scene.
3. Change Speed to 250 and choose Open in Stage. Both views of Player show 250.
4. Close both tabs. The lobby returns and Player stays selected. Reloading discards every edit.
5. Drag a divider, or focus it and use the arrow keys. At 800 CSS pixels or narrower, a zone switcher replaces the side-by-side layout.

**Planes, for a world in layers**

1. Double-click Planes. Stage draws its four actors flat, so they look like they overlap.
2. Choose 3D at the right of the Stage header, then drag or use the arrow keys. The planes sit at z 0, 1, 2 and 3, so none of them are in contact.
3. Select a plane and change its Z. It moves to another depth.

**Gallery, for references**

1. Select Plane B. Vision separates its own position, z and size from the color, which comes from the main Plane.
2. Choose Go to Plane in Gallery. Vision shows the main Plane's initial values and how many references each one changes.
3. Change Color and return to Planes. All four planes change color and keep their own values.

## Provisional choices in the code

- A higher z is closer to the camera.
- A plane has no thickness, so contact in z needs exactly the same z. Flattening z for collision is not built.
- In a scene, values from the main object are shown but not editable.
- Player and Moving wall are older samples without a main object. Art, sound and Test room tabs still show a plain form.
- Each Gallery card has its own WebGL picture. A Gallery with many objects will need to share one.

## Known problems

- After editing a value in Vision, the first click on a Stage field doesn't focus it.
- On narrow screens, one tap in Project switches to Vision, so the "Double-click to open" hint can't be followed. Use Open in Stage.

## Where to work

| File | Responsibility |
| --- | --- |
| [index.html](docs/index.html) | Shell, welcome copy, menus, dialogs, version and asset URLs |
| [project.js](docs/project.js) | The sample project as plain data, read by all three zones |
| [references.js](docs/references.js) | Which values are a reference's own and which come from its main object |
| [gallery.js](docs/gallery.js) | The Gallery in Stage: every main object |
| [render.js](docs/render.js) | WebGL 2 drawing and the camera. Knows nothing about contact |
| [collision.js](docs/collision.js) | Contact answers per axis. Knows nothing about drawing. Has no screen, and the page doesn't load it yet |
| [scene.js](docs/scene.js) | A scene in Stage: its picture and its 2D and 3D views |
| [workspace.js](docs/workspace.js) | Selected item, active document, open tabs, the 2D and 3D toggle, property fields and resizing |
| [workspace.css](docs/workspace.css) | Three zones, dividers, Stage sizing and narrow-screen switcher |
| [lobby.js](docs/lobby.js) | Mechanic studies, collections, keyboard shortcuts and menu dismissal |
| [style.css](docs/style.css) | Shared shell, lobby, dialogs and typography |

The scripts are deferred classic scripts. Load lobby.js first because workspace.js uses its find helper, and workspace.js last because it uses all the others. Keep editor focus separate from lobby shortcuts. The selected item and the active document are independent.

## Release checks

1. Run `git diff --check`, and `node --check` on each script in docs/.
2. Follow the steps above and the [lobby walkthrough](design/lobby.md#walkthrough) at desktop and phone widths.
3. For a UI release, raise the patch version in the footer and in every `?v=` in index.html and lobby.js. Documentation-only changes leave it alone. Use relative asset paths.
4. After Pages deploys, check the footer version on the live site.

Not yet checked: browsers other than Chrome, and a real phone.
