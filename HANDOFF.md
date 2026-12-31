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

**Bird and arrows, for direction and placement**

1. Open Planes. The bird in the corner turns with the camera: red looks front, orange back, green up, blue down, white to its left (x grows) and yellow to its right.
2. Drag the bird to turn the view, or click one of its sides to look from there. Clicking the side you already face goes to the opposite one. From 2D, either one goes to 3D.
3. Click a plane in Stage to select it, or empty space to select the scene. The selection has a mint outline.
4. Drag an arrow to move the plane, or a square to resize it around its center. Vision follows. Only that Actor's own values change, and Escape during a drag puts them back.

**Gallery, for references**

1. Select Plane B. Vision separates its own position, z and size from the color, which comes from the main Plane.
2. Choose Go to Plane in Gallery. Vision shows the main Plane's initial values and how many references each one changes.
3. Change Color and return to Planes. All four planes change color and keep their own values.

## Provisional choices in the code

- A higher z is closer to the camera when it looks from the front.
- Each arrow has the color of the bird's side it points to, instead of the usual red, green and blue for x, y and z. `sideColors` in bird.js holds the colors for both.
- Dragging rounds to 0.1. Typing in Vision doesn't.
- Planes have no depth, so the z arrow has no square.
- A plane has no thickness, so contact in z needs exactly the same z. Flattening z for collision is not built.
- In a scene, values from the main object are shown but not editable.
- Player and Moving wall are older samples without a main object. Art, sound and Test room tabs still show a plain form.
- Each Gallery card has its own WebGL picture, and each open scene has two, one for its bird. Many at once will need to share one.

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
| [camera.js](docs/camera.js) | Camera arithmetic, shared by drawing and by the pointer |
| [render.js](docs/render.js) | WebGL 2 drawing. Knows nothing about contact |
| [bird.js](docs/bird.js) | The bird that shows direction, and the color of each side |
| [arrows.js](docs/arrows.js) | The selected Actor's arrows: where they are, how they look, what the pointer hits. Never changes an Actor |
| [collision.js](docs/collision.js) | Contact answers per axis. Knows nothing about drawing. Has no screen, and the page doesn't load it yet |
| [scene.js](docs/scene.js) | A scene in Stage: its 2D and 3D views, looking around, selecting, and writing an Actor's own values during a drag |
| [workspace.js](docs/workspace.js) | Selected item, active document, open tabs, the 2D and 3D toggle, property fields and resizing |
| [workspace.css](docs/workspace.css) | Three zones, dividers, Stage sizing and narrow-screen switcher |
| [lobby.js](docs/lobby.js) | Mechanic studies, collections, keyboard shortcuts and menu dismissal |
| [style.css](docs/style.css) | Shared shell, lobby, dialogs and typography |

The scripts are deferred classic scripts. Load lobby.js first because workspace.js uses its find helper, and workspace.js last because it uses all the others. Keep editor focus separate from lobby shortcuts. The selected item and the active document are independent.

## Release checks

1. Run `git diff --check`, and `node --check` on each script in docs/.
2. Follow the steps above and the [lobby walkthrough](design/lobby.md#walkthrough) at desktop and phone widths.
3. For a UI release, raise the patch version in the header and in every `?v=` in index.html and lobby.js. Documentation-only changes leave it alone. Use relative asset paths.
4. After Pages deploys, check the header version on the live site.

Not yet checked: browsers other than Chrome, and a real phone.
