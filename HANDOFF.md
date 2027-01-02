# Granular handoff

[Live site](https://dupuqub.github.io/granular/)

This file says what works today and where the code is. What is decided, open and dropped is in the [design brief](design/intent.md), and how to work here is in [AGENTS.md](AGENTS.md). Update this file when behavior changes.

## Where things stand

As of v0.0.111, on 2 January 2027.

**Works:** making, saving and deleting projects in the browser. Importing .glb models with their textures and materials. Making Actors from a primitive, a light, a camera, a model or nothing. Placing, moving, turning, sizing, coloring, locking, hiding and duplicating them in Scenes. Lights with shadows. Undo and redo. Game logic as named boxes, which each scene's Step runs in order, with Pressed, While held, Released, AND, OR, NOT, Add, Set and If. Variables on main Actors and on single placed ones, and calculations in any value. Play through the game's camera, pause, and single steps forward and back.

**Doesn't exist yet:** collision, Pick, families, values of the Game or of a Scene, boxes that load, wait or run once, changing cameras during a game, chance, sound, images, and a game that runs outside the editor.

**Key picker:** Click a key to record it, or use the chevron to search and choose Escape and other keys. Escape cancels recording. During Play a focused scene consumes cancelable keyboard shortcuts. Tab moves focus unless bound, and F5–F8 and F10 retain their editor actions unless bound in the scene's Step. Use the mouse for playback when those keys belong to the game. Browser and OS reserved shortcuts may still take precedence.

**Astra input test:** Open playground.html and create Astra inputs. Select Hero in Room and play. Press Space to raise Tower and increment presses once. Holding does not increment it again. Release lowers Tower and increments releases. A tap between steps registers all three key conditions for one step. The Step order decides what happens last. Repeated events from the OS are ignored. Losing focus releases held keys. Back and Next replay the recorded transitions.

**Next, and talked through before each piece:** [game logic](design/intent.md#game-logic). That section says what is decided, what is only proposed and what is built, with the reasons.

**Known faults:** [listed here](design/review.md), most important first. Read them before you change importing, Stage or Vision.

**To start:** pull `main`, read the three files named above, run the page as the [README](README.md#preview) says, and find the code in [Where to work](#where-to-work).

## Where to work

| File | Responsibility |
| --- | --- |
| [index.html](docs/index.html) | Shell, welcome copy, menus, dialogs, version and asset URLs |
| [project.js](docs/project.js) | The open project's items, read by all three zones, the loader that reads and checks a project folder, and its opposite that writes the files |
| [primitives.js](docs/primitives.js) | The shapes Granular makes itself, their sizes, and the same plain data that glb.js gives |
| [color-picker.js](docs/color-picker.js) | The three bars, used colors and hex field. Knows nothing about Actors |
| [remembered.js](docs/remembered.js) | What this browser remembers about each saved project |
| [scene-views.js](docs/scene-views.js) | Each scene's last view, kept in this browser |
| [glb.js](docs/glb.js) | Reads a .glb file into plain data, or says what it can't read. Knows nothing about drawing |
| [shape.js](docs/shape.js) | Arithmetic for a shape in its place: rotation, corners, hard edges and what a line hits. No WebGL |
| [version.js](docs/version.js) | Notices a newer version online and moves to it |
| [menu.js](docs/menu.js) | Short lists that float over the page, and the menu of the right button. `giveMenu` gives any part of the page one |
| [drag.js](docs/drag.js) | Picking something up by its name, with a mouse or a finger, for tabs and for what Project lists |
| [carry.js](docs/carry.js) | Carrying an Actor or a model from Project to a scene, and a box to a Step |
| [vision.js](docs/vision.js) | Vision: the name, values, variables and color of what is selected |
| [tabs.js](docs/tabs.js) | Dragging a tab along its strip. Knows nothing about what the tabs open |
| [storage.js](docs/storage.js) | Projects saved in this browser. Knows nothing about what the files hold |
| [log.js](docs/log.js) | The loading log: its lines, and how they look |
| [text.js](docs/text.js) | Text and boxes drawn with WebGL, for any use |
| [logic.js](docs/logic.js) | Game logic as plain data: the kinds of box and block, the order they run in, one step, and the checks when opening. Knows nothing about the page |
| [play.js](docs/play.js) | Play: a game's own Actors, its 60 steps a second, and its keys |
| [same-game.js](tests/same-game.js) | Checks that the same keys give the same game. Run it with Node after any change to a block or to Play |
| [path-field.js](docs/path-field.js) | The field of a path such as Hero.position.x, with its lists |
| [logic-view.js](docs/logic-view.js) | Logic in Stage: the scene's Step, and the project's boxes, blocks, lines and their fields |
| [references.js](docs/references.js) | Which values are a reference's own, which come from its main object, and when one follows again |
| [history.js](docs/history.js) | Undo and redo. Anything that changes the project's data calls `recordStep` when the change is finished |
| [assets.js](docs/assets.js) | Models in Stage: every model in a box, and the open one alone |
| [camera.js](docs/camera.js) | Camera arithmetic, shared by drawing and by the pointer |
| [images.js](docs/images.js) | Decodes a shape's images, for every renderer that shares it |
| [material.js](docs/material.js) | How a surface looks: the shader, its textures and its light. Knows nothing about projects or files |
| [math.js](docs/math.js) | The small calculations in a block's value: reading, working out and saying them. What is typed never runs as code |
| [apart.js](docs/apart.js) | Keeps rectangles from covering each other. Knows nothing of blocks |
| [cameras.js](docs/cameras.js) | The camera an Actor can be: what it sees as a plain view, its sign in Stage, and the small picture of what it sees |
| [lights.js](docs/lights.js) | The lights an Actor can be, their signs in Stage, and what they give the renderer |
| [lever.js](docs/lever.js) | The lever that turns a selected camera, sun or spot: how it looks, and how a drag swings it |
| [shadows.js](docs/shadows.js) | Shadow maps for the lights given to render.js |
| [render.js](docs/render.js) | WebGL 2 drawing. Receives plain shapes, materials, lights and a camera. Knows nothing about projects or contact |
| [grid.js](docs/grid.js) | Draws endless grids, in a shader. Knows nothing about settings |
| [grid-menu.js](docs/grid-menu.js) | The grid's settings, its button and its menu, and which grids a view gets |
| [axes.js](docs/axes.js) | The axes in the corner that show direction, and the color of each axis |
| [arrows.js](docs/arrows.js) | The selected Actor's arrows: where they are, how they look, what the pointer hits. Never changes an Actor |
| [scene.js](docs/scene.js) | A scene in Stage: its 2D and 3D views, panning, zooming, looking around, selecting, and writing an Actor's own values during a drag |
| [project-bar.js](docs/project-bar.js) | The Project bar: the tree of PROJECT, its folding, keys and +, and the list of SCENE. A branch holds items or more branches, so folders and families can come without changing its shape |
| [workspace.js](docs/workspace.js) | Showing a loaded project, saving it, selected item, active document, open tabs, importing, deleting, Play's buttons, the 2D and 3D toggle and resizing |
| [workspace.css](docs/workspace.css) | Three zones, dividers, Stage sizing and narrow-screen switcher |
| [lobby.js](docs/lobby.js) | Examples, collections, making, opening and deleting a project, keyboard shortcuts and menu dismissal |
| [style.css](docs/style.css) | Shared shell, lobby, dialogs and typography |

The scripts are deferred classic scripts. They share one global scope. storage.js comes first because lobby.js uses it at once, then lobby.js because others use its `find`, and workspace.js after the ones it uses. version.js comes last. Keep editor focus separate from lobby shortcuts. The selected item and the active document are independent.

## See what works

**Empty start and loading**

1. Reload. Project and Vision are empty and Stage shows the lobby. At 800 CSS pixels or narrower, only the lobby shows.
2. Choose New project, in the lobby or the File menu, and give it a name. It starts with nothing in it, and Stage shows its name. Use the + of each part of Project to import models and to make Actors, boxes and Scenes.
3. Granular comes with no projects and no assets. To try models, use any .glb file.
4. Open a saved project from Recent projects or Open project. Stage shows the loading log, and no scene opens by itself. While the dialog is up, nothing behind it reacts. While a project loads, only the log and its tab react, and the rest is dimmed. Escape or closing the log gives up on the load and shows what was there before.
5. If one of its files is missing or wrong, the log stays in front with that file's line, the reason, and "project not loaded". Nothing in the interface can cause this on purpose. To test it, change a file of a saved project in the browser's developer tools. Whatever was open before stays as it was, and you can open a project again.
6. The log's tab stays until you close it. Loading again reuses it.

**Saving**

1. Make a project. Save project, in the File menu or with Ctrl S, keeps it in this browser. The log adds "project saved" and Save goes dim.
2. Change a value. Save lights up again, and a dot shows beside the project's name until it is saved. Put the value back and both go away.
3. Reload. Recent projects and Open project show it with the time it was saved. Opening it continues from there, and saving replaces it.
4. Change a value. F5 and Ctrl R do nothing while a project is open. The browser's reload button, closing the tab or going back bring the browser's own question, only when something isn't saved.
5. With unsaved changes, open a project. Granular asks: Save, Don't save or Cancel. If the save fails, nothing is opened. If something changed while it was saving, it asks again.
6. In Recent projects, × deletes a project from this browser. It asks first, because it can't be undone, and asks again if another tab saved the project meanwhile. A project can't be renamed yet.

**New version**

When a newer version is online, the one in the header breathes and says, for example, "v0.0.50 ready". It checks on opening, every 30 seconds while the page is visible, and when the tab comes back into view. Clicking it loads the new version, and asks first if something isn't saved.

**Workspace**

1. In a project with a model and a scene, choose Models in Project. Single-click an Actor under Actors. Stage stays on Models while Vision shows the Actor, because selecting and opening are independent.
2. Close every tab. Stage shows only the project's name, its scenes, which open from there, and Close project. That one is also in the File menu. It closes every tab, goes back to the lobby, and asks first if something isn't saved. Reloading the page discards every edit that wasn't saved and starts empty.
3. Drag a tab by its name to move it, Log included. Escape puts it back. On a phone, hold it first. The order isn't saved.
4. Drag a divider, or focus it and use the arrow keys. The one between names and values in Vision also works on narrow screens, and the browser remembers it. At 800 CSS pixels or narrower, a zone switcher replaces the side-by-side layout.

**2D and 3D, for a world in layers**

1. Place a few Actors in a scene with different z. In 2D, Stage draws them flat, so they can look like they overlap.
2. Choose 3D at the right of the Stage header, then drag or use the arrow keys to see their depth.
3. Select an Actor and change its Z. It moves to another depth.

**Axes and arrows, for direction and placement**

1. Open a scene. The axes in the corner turn with the camera, as in Blender. Red is x, green is y and blue is z. Each positive side has a line and a filled end with its letter. The negative sides have a dimmer end, which says its name under the pointer. Seen from the front, X is at the right, Y at the top and Z faces you.
2. Drag the axes to turn the view, or click an end to look from there. A click between two ends counts for the closest one. Clicking the end you already face goes to the opposite one. From 2D, both go to 3D, except a click on Z, which 2D already faces.
3. Click an Actor in Stage to select it, or empty space to select the scene. The selection has a mint outline.
4. Drag the selected Actor itself. It follows the pointer in x and y. Look at it from the side or from above and it moves in depth instead. Over anything that isn't selected, a drag turns the view in 3D and does nothing in 2D.
5. Drag an arrow to move the Actor along one axis, or a square to scale it around its center. The z square shows in 3D. Vision follows. Only that Actor's own values change, and Escape during a drag puts them back.
6. Press Escape to clear the selection. During a drag it cancels the drag instead.
7. Press Delete, in Stage or on its name in Project, to take the selected Actor out of the scene. Delete in a Vision field only edits the text.

**Adding Actors to a scene**

1. Import a model such as tree.glb, and make an Actor from it. Drag Tree from Actors in Project onto the Stage. It shows in the scene where it would land, and letting go places it, selected. Escape, or letting go outside Stage, cancels. If no scene is in front, the last one open comes to the front, or else the project's first.
2. It lands touching what is under the pointer, on the side that faces you. Over empty space it lands as deep as the middle of the view.
3. Drag tree.glb from Assets. It places the first Actor that uses the model. If none does, one is made with the file's name, and it is undone and saved together with the placed one.
4. Press Ctrl D to duplicate the selected Actor, its own values included. The copy goes beside it, touching it, so pressing again builds a row.
5. On a phone, hold a name until Stage shows, then drag and let go. Moving right away scrolls the list as usual.

**Names and IDs**

1. Place a few Actors. Each keeps its main Actor's name, with its ID beside it in SCENE and in Vision. There is one count for everything placed in the project, such as Pill 1, Box 2, Pill 3.
2. Delete Pill 3 and place another. It is Pill 4, because an ID never changes and is never used again. Only undoing the delete brings 3 back.
3. Rename the main Actor and every placed one follows. One that was given its own name in Vision keeps it. Clear its Name to follow again.

**Locking and hiding**

1. In SCENE, each placed Actor has an eye and a lock beside its name, lights included. Lock a floor and drag over it in Stage: the view turns, and clicks reach what is behind. New Actors still land on it when dropped.
2. Select the locked floor in SCENE. It has an outline but no arrows, and Vision still changes its values.
3. Choose the eye. The Actor isn't drawn, casts no shadow and can't be clicked. A hidden light stops shining. F ignores it.
4. Both are for editing only: a game will show hidden Actors. They are saved with the project, and Ctrl Z undoes them. A duplicate starts unlocked and visible.

**Undo and redo**

1. Move an Actor, resize it, change a value or a name in Vision, import a model, or make, place, duplicate or delete anything. Ctrl Z takes back the last change, and Ctrl Shift Z does it again. Each one selects what changed.
2. A whole drag is one step. So is everything done in one Vision field until Enter or until you leave it. Changes to main objects count too.
3. While a field has unfinished typing, Ctrl Z edits its text.
4. Save doesn't clear the steps. Undoing past it lights Save up again. Opening a project clears them, and so does reloading the page.

**Moving around a scene**

1. Hold the middle button and drag to pan, in 2D or 3D. What you grabbed stays under the pointer.
2. Turn the wheel to zoom toward the pointer. On a touch screen, two fingers pan and pinch to zoom. It goes from 10 centimeters to 20 kilometers filling the picture's height, and beyond that when the scene is bigger or has smaller things.
3. Pan or zoom, then turn with the axes. The view turns around what is in the middle of the picture.
4. Press F, or double-click anywhere in the scene, to see everything again.
5. Press Home, or the home button under the axes, to reset the view. In 3D it goes back to the angle a scene opens with, in 2D it stays at the front, and both show everything.
6. Leave a scene zoomed in on something. Close its tab and open it again, or save, reload and open the project again. It shows the same place, angle and 2D or 3D. Main Actors and models don't remember theirs.

**Grids**

1. Open a scene. The grid's button, beside 2D | 3D, turns it on and off. 2D shows the front (x and y). 3D starts with the floor (x and z), and the arrow beside the button opens a menu that also offers the front and the side.
2. The lines through zero have the corner axes' colors. The negative half of each is darker.
3. Type any cell size above zero, in meters, or use the shortcuts 0.1, 1 and 10. Every tenth line is stronger. An empty field or zero goes back to the last size.
4. Type 0.001. Lines too close to see are skipped ten at a time, and come back when you zoom in. The number stays as typed.
5. Turn Snap on and drag an Actor, pull one of its arrows, or drop a new one from Project. Its position lands on the grid's lines, even with the grid hidden. Ctrl does the opposite while it is held. Resizing, duplicating and typing don't snap.
6. Strength makes the lines fainter or stronger. Draw puts them behind things or on top of everything.
7. Reload. The browser remembers the grid, and a project doesn't hold it.

**The Project bar**

1. PROJECT, on top, is one tree: Assets, Actors, Logic and Scenes, each with how many it has and its own +. Thin lines join what belongs together. SCENE, below, lists what is placed in the scene whose tab is in front, its logic tab included, and nothing when no scene is. Drag the line between the two.
2. + in Assets imports .glb files from the computer. Assets holds nothing else. Dropping files on Project imports them too. A file that can't be read says why in the log. The same file twice is the same asset, when one name starts like the other. A different file with a taken name gets a number. Assets has a branch for each kind of file, shown when there is one. Only Models exists today. Another kind is a line in `assetKinds`, plus its importing.
3. + in Actors lists None, then Primitives, Lights and, when the project has some, Models. The new Actor's name is selected in Vision, so typing replaces it. An Actor without a model, such as a trigger, shows as a gray box of one meter that only the editor draws. In Vision, its File, or Shape for a primitive, changes the model.
4. Logic lists every box of the project. Double-click goes to it. Drag it onto the Step to add it there, at the line under the pointer. The right button also adds it to the Step of the scene in front, or takes it out. + is the same as + in a scene's logic.
5. + in Scenes makes an empty scene and opens it. Scenes lists only the scenes.
6. Drag an Actor or an asset onto SCENE and it lands in the middle of the picture. Onto Stage, it lands under the pointer.
7. Up and Down walk a list and select. Left folds, or goes out to the heading. Right unfolds, or goes in. Enter opens.
8. Selecting something folded away unfolds it. This browser remembers what is folded and where both lists are scrolled to, for saved projects, and the sizes for every project. None of it is an unsaved change.
9. − beside the project's name, Delete or the right button removes what is selected. If something uses it, a question lists what: Actors lose the model, and placed Actors go with their main Actor. A box goes without a question, as in logic. Each answer is one step for Ctrl Z. Even the last scene can go.

**Models, for what a 3D file holds**

1. In Assets, models sit under Models. Other kinds of file will get their own heading when Granular can use them. Choose Models. Every model is in a box that keeps turning, with how many Actors use it.
2. Choose tree.glb: it takes the whole Stage, standing still, and the tab says Models / tree.glb. Turn, pan and zoom it as in a scene. Wireframe, off at first, draws every triangle's sides over the colors. ← Models goes back to the boxes.
3. Vision lists what the file holds: size, meshes, vertices, triangles, and materials with their base color. Nothing there can be edited.

**Actors, for references**

1. Place two Actors made from the same main Actor, and select one. Vision shows its name, position, rotation in degrees, scale and file. A dot takes the place of the x, y or z of each number that is different from the main Actor's. Position has no dots because the main Actor has none.
2. Change its Rotation z. Only that one turns, and a dot appears. Click the dot, or type the main Actor's value, and the dot goes.
3. Choose the main Actor in Actors. Change its Rotation z. Every one without a dot there turns.
4. Drag a square on one of them. That axis of Scale gets a dot when it differs from the main Actor.

**Primitives, for building without a 3D file**

1. Choose + in Actors, then Plane, and type a name such as Floor. Shapes aren't files, so Assets doesn't list them. Many Actors can use the same shape.
2. Drag it into a scene. It starts gray and one meter wide. Vision shows its sizes in meters where other Actors have Scale: width and height for a plane, and depth too for a box. A sphere has a radius. A cylinder, a cone and a capsule have a radius and a height.
3. Each placed Actor can have its own sizes, with the same dots as any other value. The squares in Stage change them.
4. Make a capsule longer. Its ends stay round. Its height includes them, so it is never less than twice the radius.
5. A plane stands upright facing the front. A floor is a plane with Rotation x at -90.

**Color of a primitive**

1. Select an Actor made from a primitive and click its Color in Vision. Three bars open under it: hue, strength and light. Below are the colors the project's primitives already use, and a field for a hex color. Some browsers also get a button that picks from the screen.
2. Drag a bar, or use the arrow keys, with Shift for bigger steps. The color changes in Stage at once, and each drag is one step for Ctrl Z.
3. Like a size, it starts as the main Actor's, each placed Actor can have its own, and the dot puts it back.
4. Select another Actor. The bars stay open. Enter or a click on the color closes them, and Escape also puts back the color from when they opened.

**Lights**

1. Choose + in Actors, then Sun, Bulb or Spot. Drag it into a scene that has a floor. It already shines on its way, and stays 1.5 meters away from what is under the pointer. Until a scene has a light, it shows plain colors.
2. Its sign in Stage keeps its size on screen and has the light's color. Click it to select it. It moves with the arrows like any Actor.
3. A selected sun or spot has a lever, a stick with a ring at its end. Drag the ring and the light swings around its own place, whatever is under the pointer. Keep pulling past the farthest it reaches, and it swings on to the other side. Rotation in Vision follows, and lands on whole degrees when you let go. Escape takes it back.
4. Vision has Color, Strength, and Angle for a spot, with the same dots as any other value. Light changes the kind, in the main Actor.

**Logic and Play**

1. Open a scene with a Floor, a light and a capsule named Hero. Choose Logic, the second button beside Stage. A free, flat space opens under the picture. The line between them moves.
2. Step is there already. Everything in its list runs in every step, in that order, and then the picture is drawn. + on Step, or in the corner, makes a box and adds it. Type its name. Drag the lines to change the order, and click one to go to its box. The number on Step is how many steps there are in a second.
3. + on the box, then While held, and press a key. Pull a line from the block's right side and let go on empty space: choose Add, type 0.05, and choose Hero, then position, then x. Each choice opens the next short list. Click one part of a finished path to change only that part. Typing narrows the list, and a dot or Enter takes the marked option.
   When there are several Heroes, All or one of their IDs comes after the name, and pointing at an ID outlines that one. Hero.position.x is every Hero, later ones too, and Hero 3.position.x is only that one.
4. Press Play and hold the key. Hero moves 0.05 m each step, and the blocks that run light up. Stop puts the scene back exactly as it was. Going to another scene's tab stops it too. Pause (F7) stays on a finished step, and Next step (F8) does exactly one, with the keys held then: hold → and press F8. The number beside them counts the steps. What ran in the last step is lit: blocks, the exits they left through, their lines, and the boxes in the Step. While the game runs they are lit the same way, for all the steps one picture shows.
5. During Play, Vision shows the selected Actor's values as they change. Stop puts them back.
6. The boxes belong to the project, so another scene's Step can have the same ones. Changing a box changes it everywhere. One that this scene's Step doesn't have is faded and doesn't run. Right click a line of the Step to take it out.
7. Delete Hero from the scene. The path turns red, and the block does nothing. Delete the main Hero too and it says ?.position.x. Ctrl Z brings both back.

**Editing logic, for boxes, blocks and lines**

1. Click a block to open it, and anywhere else to fold it to one line. Click a box's name to change it. Click a line to select it. Delete removes what is selected, and a block takes its lines along. Ctrl D copies a block with everything after it, or a whole box. The right button offers the same on a block, a box, a line or empty space. It also works on what Project lists, on tabs and on Actors in Stage. Boxes and blocks land on a grid of 12 pixels when dragged, and Ctrl lets go of it while it is held. Similar blocks have equal widths, which grow in steps of 72 pixels. Blocks in a box whose left edges are level, and that touch one under another with no space between, are all as wide as the widest of them and share one line where they meet, and one dragged away gets its own width back. Nothing changes width while you type in a block or drag one, and a circle is filled while a line meets it.
2. Drag blocks and boxes by themselves. The small number on a block is its place in the box: from top to bottom, then left to right, and each line is followed to its end first. Drag a block above another and the numbers change.
3. Drop a line on a block to connect them. One line leads to a block, so a new one replaces it. Pull a line off a block's left side to take it away.
4. Drag with the middle button to move around, or hold Space and drag. Turn the wheel to zoom, and press F or double-click to see it all. A finger moves around by dragging empty space.

   Drag empty space with the left button to draw a freehand lasso, and what it crosses or goes around is selected. Started inside a box it selects that box's blocks, and outside it selects boxes, never the Step. Shift and a click adds one or takes it away. Dragging one of them moves them all, as far apart as they were, and Delete removes them all, each as one step for Ctrl Z. Escape or a click on empty space lets go of them.
5. In an open block, choosing a path goes on to the next field, and Tab and Shift+Tab go through its fields. Blocks and boxes never cover each other. When one grows, the blocks beside it move to the right, and never up or down, because height is their order. Boxes move right or down. Dropping one on another puts it in the nearest free place, which an outline shows before. Places that were only pushed aside are kept the next time something there is moved.
6. A list opens on what is chosen now, and a field is only followed by the next one when that still has to be chosen. In If, typing a comparison such as >= chooses it, and a number after it goes to the value. Clicking a value selects all of it. What can't be kept stays in red while the block is open, and Escape brings the old value back.
7. The small button beside + moves logic to a tab of its own, named after the scene, and back under it. Open logic is also in the right button's menu of a scene and of its tab. Play works there, and a game goes on between a scene's two tabs.

**Variables, calculations and If**

1. Select the main Hero in Actors. Under Actor variables in Vision, + adds a number, a boolean or a string. Type its name, Enter, and its starting value. Every placed Hero has it, each with its own value, and the usual dot when it differs. Pointing at the dot or the value shows the main one's. Select a placed Hero and its Actor variables are there too. Adding, naming and removing in that list is for every Hero, as + and × say when pointed at.
   Under it, a placed Hero also has Instance variables. What + adds there belongs to that Hero alone: the main one and the others never see it. Its path always has the ID, as in Hero 3.hasKey, and All never offers it. A duplicate gets a copy of its own.
   The right button on the name or × deletes a variable, and a new name is followed everywhere. A name that would be there twice on one Hero turns red, in either list, and Enter says who has it already. Escape brings the old one back.
2. Every value takes a small calculation, typed as it is: Floor.size.width / 2, Hero.going * 0.05, -(Hero.position.x + 1). It has numbers, paths, + - * / and parentheses. Clicking a path in it opens the list of that part, and the arrow puts a new path where the caret is. What is wrong turns red, and pointing at it says why. In Play, a block whose value can't be worked out, such as a division by 0, changes nothing and turns red, with the reason. Set gives a value: a number, a boolean, a string, or another value. A block that changes several Heroes and reads Hero.going uses each one's own.
3. If asks a question, such as Hero.position.x > 2, and has two exits: true and false. Pull a line from either, or from both. With a boolean the path is the whole question. To stop Hero at the floor's edge, make a box named Edges after Movement in the Step, with If Hero.position.x > 2, and from true, Set Hero.position.x to 2. Do the same for the other sides. Drag Edges above Movement, and Hero pokes past the edge by one step for as long as the key is held.
4. With several Goblins, If Goblin.health < 1 asks each one. The blocks after true change only those that answered true, and the ones after false only the others.

**The camera**

1. In Actors, + offers Camera. Drag it into the scene: it stays above what it lands on and looks at the middle of everything. Selected, it shows the edges of what it sees, and a small picture in the corner. Its lever works as a light's does, and the picture follows. The camera stays level, so pulled over the top it turns around instead of ending upside down. Moving the camera keeps its direction. In Vision, Flat changes between perspective, with FOV, and a flat picture, with its Height in meters.
2. Editor and Game, beside 2D and 3D, choose between your view and what the camera sees, while editing and while playing. Turning, moving or zooming in Game goes on in Editor from there, and the camera stays. Play starts in Game, where the mouse and the keys belong to the game and nothing moves the view, and Stop goes back to what you saw before. Choose Editor while it plays to see the camera itself move, with the edges of what it sees. With several cameras, the first one placed is the game's.
3. To follow Hero, make a box named Camera and drag it to the end of Step, with Set Camera.position.x to Hero.position.x, then the same for z, then Add 6 to Camera.position.z. At the start of Step it would always be one step late.

**Pause, next step and step back**

1. Stop with F5. Pause with F7. F6 goes back a step and F8 goes on, and holding either one repeats it. Values, Stage, the blocks that light up and the number are all from that step. After going back the number says 7 / 12: the next steps only repeat the keys they had, up to 12. Hold other keys and the 12 is crossed out, because the next step starts something new from 7. Continue does too. It goes back ten seconds at most. Change a block after going back, and the same keys show what it would have done.

## Project folder

A saved project has these files. The format is a first proposal.

```
project.json         name, format version (5), first scene (selected after loading), and the lists of scenes, main Actors and models
models/tree.glb      an asset: a shape and its materials, made in any 3D tool
actors/tree.json     a main Actor: its name, its model, and its initial rotation and scale, or sizes
scenes/forest.json   placed references: ID, which main object, position, and only what differs from it. Then the scene's Step
logic.json           the boxes, which every scene can use
```

- A main object's id is its file name. Its `file` is a path inside the project folder.
- `models` in project.json lists the .glb files, in the order Assets shows them. It may be left out, and an Actor's file counts even when it isn't listed. Only the list can hold a model that no Actor uses.
- A placed Actor has an `id`, and a `name` only when it is its own. `locked` and `hidden` are true or left out. `nextId` in project.json is the one the next Actor gets. No Actor has an ID that is equal to it or higher.
- A primitive is its name, such as `box`, where a .glb path would go: in an Actor's `file`. It is never in `models`. Its Actors have `size` with `width`, `height`, `depth` or `radius`, in meters, a `color` such as `#e0794a`, and no `scale`.
- A light is its name too: `sun`, `bulb` or `spot` in `file`. It has a `color`, a `strength`, and a spot an `angle` in degrees. It is never in `models`.
- `variables` holds what the author added: names with a number, a string, true or false. A main Actor has all of its own, and a placed one only those that differ. The ones made on a placed Actor are in its `ownVariables`, and no name is in both. A name has letters, digits and _, and can't be one Granular uses, such as position.
- An Actor without `file` has no model. `scenes` may be empty, and then there is no `firstScene`.
- Rotation is in degrees.
- A scene's `step` has its place in `x` and `y`, and in `boxes` the IDs of the boxes it runs, in order. `stepsPerSecond` in project.json is a whole number from 1 to 240.
- logic.json has a list of `boxes`. A box has an `id`, a `name`, its place in `x` and `y`, and its `blocks`. A block has an `id`, a `kind`, its place inside the box, and in `next` the blocks its lines lead to. `held` has a `key`, by its place on the keyboard, such as `KeyD`. `add` has an `amount` and a `target`: the `value` to change, such as `position.x`, and whose: `main`, for every Actor made from that main one, or `actor`, the ID of one placed Actor. `set` has a `target` and a `value`. An `amount` or a `value` is written as it is, or is a path like a target's, or a calculation: a list of numbers, paths and the signs `+ - * / ( )`, in the order they were typed. `if` has a `target`, a `test` (is, not, less, more, most or least) and a `value`. Its `next` is for true, and `nextFalse` for false. Inside a box the order comes from the places, as the author sees them, never from the order of the list. Places are multiples of 12 unless the author held Ctrl.
- Only format 5 opens. A project in an older one is refused with a message, and stays in the browser until the author deletes it. Before 0.1 no code is kept to read old files. Raise `projectFormat` in project.js when a change would make recent files mean something else.
- project.json lists the files because a web server can't list a folder. The list also holds their order.
- `loadProject` reads and checks every file before anything on screen changes. It only needs a function that returns a file's bytes, so opening a folder from the author's computer can reuse it. That is not built. `webFolder`, which reads a project from a web address, waits for the lobby's first example, so nothing uses it today.
- `projectTexts` is its opposite: every file but the models, as text. The models are kept as they were read. Saving to a real folder can use both.
- A key Granular doesn't know is an error in every file, so saving never drops something silently.

## Saved in the browser

- storage.js keeps each saved project in IndexedDB as the same files its folder would have. A save writes all of them or none. The browser's private folder (OPFS) can't promise that.
- The copies belong to this browser and this site address. Clearing the site's data deletes them, and a browser short of space may too.
- Before anything is replaced, `checkOpens` opens the new files as `loadProject` would. If they wouldn't open, the log says why and the last good copy stays.
- The same project open in two browser tabs: the first save stays. The other tab's save becomes a project of its own, such as Tree 2, and its log comes to the front to say so. `saveFiles` compares the time of the last save inside the same transaction.

## The loading log

- One line per real step, in the order it happens: project.json, logic.json, each scene, each Actor followed by its model if no earlier Actor used it, then preparing for drawing. Each line starts with the local time at which its step started.
- A bar only fills by what is known. GitHub Pages compresses files, so their size can't be compared with what arrives. A .glb file says its own length, so models still show a percentage. A .json file goes from loading to done.
- Nothing is slowed down to be seen. A small project takes a blink.
- The log is drawn by the Stage's renderer. `draw.page(marks)` in render.js takes text and boxes in pixels. text.js draws them through any matrix, so Scenes can use it later. There is no text Actor yet, and text only runs from left to right.

## 3D files

Granular reads glTF 2.x in one .glb file: y up, front +z, the shape's own left +x, in meters. The engine's axes are the same, so nothing is converted.

- It reads meshes made of triangles, with positions, normals and indices, the nodes' transforms, and each material: base color, opacity, metalness, roughness, bumps (normal maps), baked shadow (occlusion), glow, cut-outs, and single or double side. Textures, two sets of texture coordinates and vertex colors work.
- Images are PNG or JPEG inside the .glb. They are decoded while loading, before anything is drawn.
- A tangent is used when the file has one. Without it, the shader works the bumps out from the texture coordinates.
- Anything else that would change the picture stops the project from opening, with a message that names the file and the feature: images in other files, WebP or KTX2 images, skeletons, animations, shape keys, compression, lights and unknown extensions.
- A few finer effects are ignored and the rest of the material still shows: clearcoat, sheen, iridescence, anisotropy, specular, index of refraction and dispersion. A material marked unlit (KHR_materials_unlit) always shows its plain color.

## Provisional choices in the code

- Assets and an open main Actor have one white light, above the viewer's left shoulder. It turns with the view, so what you look at is always lit. There are no shadows. Metal reflects a soft imaginary studio, computed in material.js, that turns with the view too. Colors look a little darker than the file's where a face turns away from it.
- lights.js turns the lights in a scene into what render.js takes. `draw` takes `lighting: { ambient: { color, strength }, lights }`, where each light has a `kind` (sun, point or spot), `color`, `strength`, `shadows`, and what its kind needs of `position`, `direction`, `range`, `angle` and `softness`. Without `lighting`, pictures are the same as before.
- A sun of strength 1 makes a white surface that faces it pure white. A point or a spot does that at 1 meter, and fades with the square of the distance.
- A picture uses at most 16 lights, and every one of them casts its shadow. Above 16 the strongest win, wherever the camera is. A shadow map is drawn again only when its light moved or something in it changed. A sun's map also follows the camera.
- In 3D, a sun's shadows end four picture heights behind what the camera looks at. See-through materials cast no shadow.
- An unturned light shines straight down. Every light casts shadows. A sun lights the whole scene from its direction, and where its sign stands makes no difference.
- The sides that no light reaches get a little white light: .03, and up to .2 with a sun, for its sky. It can't be changed yet.
- A scene without lights shows each material's plain color. Nothing is drawn that isn't in the file, so faces of one color blend together. Only a plane seen exactly edge-on gets a line, in its own color, because it would vanish.
- Rotation turns around z first, then x, then y. Arrows follow the world's axes, and squares follow the Actor's own. A square stays hidden while the arrow nearest to it points at or away from the viewer and shows as a dot.
- Primitives are made by Granular and can't be edited yet, number of sides included. Their color is the Actor's. Giving an Actor another model keeps the values both have, and the others start over. Ctrl Z brings them back.
- Scale is never negative, so an Actor can't be mirrored with it.
- See-through materials are drawn after solid ones, from back to front, compared in pairs. Ones that cross each other can't be sorted right, and hundreds will be slow.
- In Assets, each model fills its box and turns once in 24 seconds, whatever its real size. The boxes ignore the system's reduced motion setting, because the owner asked for them to turn continuously and has animations off. An open model stays still, as the owner decided. Only boxes on screen are drawn.
- A game runs 60 steps a second and at most one for each picture. When the computer is late the game is slower, and never skips. A screen slower than 60 pictures a second slows it too.
- A game has copies of the scene's Actors and never touches the project, so it can be saved meanwhile. Project and Vision rest until Stop. Logic can still be changed, and the next step uses it.
- A game shows hidden Actors, and not the gray box of an Actor without a model. It is seen through the scene's first camera, without the grid and signs, or from the editor's view when there is none. The editor's view keeps the signs of cameras and lights, hidden ones included, where the game has them. Nothing can be selected or dragged.
- While a game runs the keys are its own, except with Ctrl, function keys and typing. Escape can't be chosen as a key yet, because it cancels choosing. There are no keys on a phone.
- A key pressed and let go between two steps counts for one step.
- After each change a number is rounded to 14 digits, so adding .05 twenty times gives 1. Sizes, scales and strengths stop at zero.
- Logic reaches the numbers of Actors in its own scene, by what they are made from or by ID, so renaming one breaks nothing. Add changes each one from its own value.
- A higher z is closer to the camera when it looks from the front.
- x is red, y is green and z is blue on the corner axes, the arrows and the grid's zero lines. `axisColors` in axes.js holds them for all three.
- Where the camera is isn't part of the project, so looking around is nothing to save. This browser remembers each scene's last view, for saved projects. A scene nobody has looked around in opens showing everything.
- In a scene kilometers wide, seen from very close, surfaces far away that nearly touch may flicker. Depth has limited precision, and this wasn't measured.
- Zooming in moves the eye closer, so things in front of what you look at can end up behind you. F brings them back.
- Dragging an Actor itself moves it along two of the world's axes. A face that lines up with the world slides along itself. Any other face, or one seen almost edge-on, uses the two axes that face the viewer most.
- The grid is one setting for every scene, model and main Actor. Snapping uses its cell size as typed, also when far away fewer lines show.
- What snaps is the Actor's position, which is its model's own center point, not its edges. A plane one meter wide with its center in the middle has its sides halfway between 1 m lines.
- Something dropped on another Actor with Snap on still touches it. The other two axes land on the lines.
- Something lying exactly on a grid's plane covers it, unless the grid is drawn on top.
- Pixels have no size in meters yet. A value for the whole project, starting at 10 pixels per meter, is planned together with images.
- Without Snap, dragging rounds to 0.1, and more finely when zoomed in. Typing in Vision doesn't.
- Where a dropped Actor lands is decided in one function, `restingPosition` in arrows.js. The owner hasn't confirmed the depth rule. A plane dropped on a plane gets exactly the same z.
- A duplicate goes one box size further in x, or in y when the Actor has no width.
- A number in Vision changes the Stage while it is typed, pasted, or moved with the arrow keys or the wheel. The wheel only acts on the focused field. Escape puts back the value from when the field was entered, or from the last Enter.
- A placed Actor's value that becomes equal to the main object's follows it again, whichever of the two changed. When the main object's changes in Vision, that happens on leaving the field or pressing Enter, so typing 45 doesn't catch Actors at 4.
- A selected scene has Open in Stage in Vision, and a double-click in Project does the same. Only scenes have the button.
- On narrow screens, one tap in Project opens a scene, and switches to Vision for anything else. Tapping what is already selected opens it.
- Opening a placed Actor opens its scene. A main Actor shows its model with its rotation and scale, without arrows.
- Each WebGL picture keeps its own copy of the textures it draws. A 2048×2048 texture takes about 22 MB of graphics memory in each.
- Clicking a cut-out part hits its whole surface, holes included.
- Chrome keeps about 16 WebGL pictures and drops the oldest, which then shows nothing. So only the 6 scenes and main Actors shown last keep one (`drawn` in workspace.js). The others are drawn again when they show, from the same place. Closing a tab frees its picture. Assets has two, however many boxes it shows, and the log has one.
- A picture that the browser drops anyway is made again when it shows. Without WebGL 2 the log is plain text.

## Known problems

- The [list of known faults](design/review.md).
- Phones may close a page without asking, so unsaved changes can still be lost there. A page can't prevent it.

## Release checks

1. Run `git diff --check`, `node --check` on each script in docs/, and `node tests/same-game.js`.
2. Follow the steps above and the [lobby walkthrough](design/lobby.md#walkthrough) at desktop and phone widths.
3. For a UI release, raise the patch version in the header and in every `?v=` in index.html and lobby.js, and in [Where things stand](#where-things-stand). Project files have no version because the loader always asks for the latest. Documentation-only changes leave it alone. Use relative asset paths.
4. Open pages find a new version by reading the header's version in index.html, so keep `id="version"` and the plain number there.
5. After Pages deploys, check the header version on the live site.

Not yet checked: browsers other than Chrome, and a real phone.

## Astra playground · Pick and Destroy

Pick narrows a type by inclusive 3D distance in metres from a placed Actor. Radius expressions read from the center. Destroy consumes an explicit selection of that type from Pick or a main Actor If. Removal is immediate in play. Step back restores membership and values. The scene file stays intact. In playground.html create Astra picks, move with arrows and press D to collect enlarged coins.

## Astra · View and replay

View toggles the Step timeline during play, maximizes Stage (F10), or requests document fullscreen. F11 stays with the browser. The slider and endpoint buttons pause and seek directly within the retained ten seconds. Seeking preserves future snapshots until Continue or a changed next step.
