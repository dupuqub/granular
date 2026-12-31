# Granular handoff

[Live site](https://dupuqub.github.io/granular/)

What works now is a workspace with Project, Stage and Vision that opens empty, a loader for project folders, and one sample project with a scene of still planes and a first Gallery. There is no movement, step order, behavior, light, texture or saving. Start with the [collaboration rules](AGENTS.md) and the [design brief](design/intent.md), which holds what is decided and what is open. Update this file when behavior changes.

## See what works

**Empty start and loading**

1. Reload. Project and Vision are empty and Stage shows the lobby. At 800 CSS pixels or narrower, only the lobby shows.
2. Choose Open project, in the lobby or in the File menu, then Planes. The Planes example in the lobby opens the same project. Project lists its items and Stage opens its first scene.
3. Open it again after an edit. The project comes back as its files describe it.
4. Break or rename one of its files and open it. The dialog names the file and the problem, and whatever was open before stays as it was.

**Workspace**

1. Open the Planes project, then the Gallery by double-clicking Plane. Single-click Plane B. Stage stays on the Gallery while Vision shows Plane B, because selecting and opening are independent.
2. Close both tabs. The lobby returns and the project stays loaded. Reloading the page discards every edit and starts empty.
3. Drag a divider, or focus it and use the arrow keys. The one between names and values in Vision also works on narrow screens, and the browser remembers it. At 800 CSS pixels or narrower, a zone switcher replaces the side-by-side layout.

**Planes, for a world in layers**

1. Open the Planes project. Stage draws its four actors flat, so they look like they overlap.
2. Choose 3D at the right of the Stage header, then drag or use the arrow keys. The planes sit at z 0, 1, 2 and 3, so none of them are in contact.
3. Select a plane and change its Z. It moves to another depth.

**Bird and arrows, for direction and placement**

1. Open the Planes project. The bird in the corner turns with the camera: red looks front, orange back, green up, blue down (with lighter blue legs and feet), white to its left (x grows) and yellow to its right.
2. Drag the bird to turn the view, or click one of its sides to look from there. Clicking the side you already face goes to the opposite one. From 2D, either one goes to 3D.
3. Click a plane in Stage to select it, or empty space to select the scene. The selection has a mint outline.
4. Drag an arrow to move the plane, or a square to resize it around its center. Vision follows. Only that Actor's own values change, and Escape during a drag puts them back.

**Moving around a scene**

1. Hold the middle button and drag to pan, in 2D or 3D. What you grabbed stays under the pointer.
2. Turn the wheel to zoom toward the pointer. On a touch screen, two fingers pan and pinch to zoom.
3. Pan or zoom, then turn with the bird. The view turns around what is in the middle of the picture.
4. Press F, or double-click anywhere in the scene, to see everything again.

**Gallery, for references**

1. Select Plane B. Vision lists all its values. A dot marks each one that is different from the main Plane. Position has no dot because the main Plane has none.
2. Change its Color. Only Plane B changes, and a dot appears. Click the dot, or type the main Plane's value, and the dot goes.
3. Choose the Plane heading in Vision to see the main Plane in the Gallery. Change its Color. Every plane without a dot on Color changes.
4. Resize Plane B with a square. Width or Height gets a dot when it differs from the main Plane.

## Project folder

The sample is [docs/projects/planes](docs/projects/planes). The format is a first proposal.

```
project.json         name, format version, first scene, and the list of files
actors/plane.json    a main object: its name and initial values
scenes/planes.json   placed references: which main object, position, and only what differs from it
```

- A main object's id is its file name.
- project.json lists the files because a web server can't list a folder. The list also holds their order.
- `loadProject` reads and checks every file before anything on screen changes. It only needs a function that returns a file's text, so opening a folder from the author's computer can reuse it. That, New project and saving are not built.

## Provisional choices in the code

- A higher z is closer to the camera when it looks from the front.
- Each arrow has the color of the bird's side it points to, instead of the usual red, green and blue for x, y and z. `sideColors` in bird.js holds the colors for both.
- Where the camera is isn't part of the project. A scene opens showing everything.
- Zooming in moves the eye closer, so things in front of what you look at can end up behind you. F brings them back.
- Dragging rounds to 0.1, and more finely when zoomed in. Typing in Vision doesn't.
- Planes have no depth, so the z arrow has no square.
- A plane has no thickness, so contact in z needs exactly the same z. Flattening z for collision is not built.
- A placed Actor's value that becomes equal to the main object's follows it again, whichever of the two changed. While a color is still being picked, nothing starts following.
- An Actor opened in its own tab still shows a plain form.
- Each Gallery card has its own WebGL picture, and each open scene has two, one for its bird. Many at once will need to share one.

## Known problems

- After editing a value in Vision, the first click on a Stage field doesn't focus it.
- On narrow screens, one tap in Project switches to Vision, so double-clicking to open doesn't work there. Use Open in Stage.

## Where to work

| File | Responsibility |
| --- | --- |
| [index.html](docs/index.html) | Shell, welcome copy, menus, dialogs, version and asset URLs |
| [project.js](docs/project.js) | The open project's items, read by all three zones, and the loader that reads and checks a project folder |
| [projects/](docs/projects) | The sample project's files. Only the lobby's example and the Open project list name the folder. The loader and the workspace don't |
| [references.js](docs/references.js) | Which values are a reference's own, which come from its main object, and when one follows again |
| [gallery.js](docs/gallery.js) | The Gallery in Stage: every main object |
| [camera.js](docs/camera.js) | Camera arithmetic, shared by drawing and by the pointer |
| [render.js](docs/render.js) | WebGL 2 drawing. Knows nothing about contact |
| [bird.js](docs/bird.js) | The bird that shows direction, and the color of each side |
| [arrows.js](docs/arrows.js) | The selected Actor's arrows: where they are, how they look, what the pointer hits. Never changes an Actor |
| [collision.js](docs/collision.js) | Contact answers per axis. Knows nothing about drawing. Has no screen, and the page doesn't load it yet |
| [scene.js](docs/scene.js) | A scene in Stage: its 2D and 3D views, panning, zooming, looking around, selecting, and writing an Actor's own values during a drag |
| [workspace.js](docs/workspace.js) | Showing a loaded project, selected item, active document, open tabs, the 2D and 3D toggle, property fields and resizing |
| [workspace.css](docs/workspace.css) | Three zones, dividers, Stage sizing and narrow-screen switcher |
| [lobby.js](docs/lobby.js) | Examples, collections, opening a project, keyboard shortcuts and menu dismissal |
| [style.css](docs/style.css) | Shared shell, lobby, dialogs and typography |

The scripts are deferred classic scripts. Load lobby.js first because workspace.js uses its find helper, and workspace.js last because it uses all the others. Keep editor focus separate from lobby shortcuts. The selected item and the active document are independent.

## Release checks

1. Run `git diff --check`, and `node --check` on each script in docs/.
2. Follow the steps above and the [lobby walkthrough](design/lobby.md#walkthrough) at desktop and phone widths.
3. For a UI release, raise the patch version in the header and in every `?v=` in index.html and lobby.js. Project files have no version because the loader always asks for the latest. Documentation-only changes leave it alone. Use relative asset paths.
4. After Pages deploys, check the header version on the live site.

Not yet checked: browsers other than Chrome, and a real phone.
