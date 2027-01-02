# Granular design brief

This is the home for decisions and open questions about the engine. The needs behind them, with the situations that uncovered them and suggestions not yet agreed, are in [What Granular needs to give an author](https://claude.ai/artifact/XwFhhUpUZkoQ8mcBjJcy3E). That document is private to the owner. If you can't open it, ask.

## Goals

- **Author control.** The author can see when each event in a step happens, which state is visible then, and what changes it. The author decides the order. No order is the correct one, and Granular never hides or imposes one.
- **Player understanding.** Players who want to investigate a mechanic can tell what triggered during a step, and in what order.
- **Comfort.** A developer returning after six months can find a rule, read its conditions and change it without tracing unrelated systems. Give performance concerns a concrete example before trading away clarity.

## Decided

- **The order of things is visible, and the author chooses it.** No order is the correct one. This came from a wall that a ready-made behavior moved after the player's jump, where nobody could see it.
- **Browser first.** The core workflow never requires a desktop installation.
- **Good for every project, or not in Granular.** If something isn't good for every project, it isn't good for any project. A list of contact pairs under one example scene fails this test.
- **The owner leads UI and interaction.** Use a concrete interaction to discuss what the engine must expose.
- **Simulation and rendering have separate jobs.** JavaScript game logic owns the state. A renderer reads a description of the world, and logic never depends on WebGL objects. The first renderer uses WebGL 2.
- **The renderer and the game project know nothing about each other.** The renderer receives plain data to draw, and project files hold nothing meant for a renderer. Either one can be replaced without touching the other.
- **Granular is a 3D engine.** 3D shapes the foundations now. It needs to be super capable of handling 2D in the future, so keep 2D possible.
- **The world is always 3D.** A 2D game is that world flattened into layers, like a cake: x and y form the plane, and each layer sits at a z distance. The camera shows it flat or in true perspective.
- **The axes in the corner are the standard ones.** They show which way the camera looks, and clicking an end goes to that side. x is red, y is green and z is blue. They follow Blender's in look and behavior, so people coming from other 3D software feel at home. A bird and a ball with colored sides were tried first and dropped.
- **A grid's cell can have any size,** in meters. 0.1, 1 and 10 are only shortcuts. There is no automatic size, because that says nothing about what it measures.
- **A project is a folder of small, manageable files,** so it is easy to record, maintain and load.
- **Granular comes with nothing in it.** It opens with no project, and has no samples and no starter assets, so a new project is really new. Saved projects are never deleted automatically.
- **Unsaved work is never lost silently.** Reload keys do nothing while a project is open, and anything that would close a project asks first. Projects are saved in the browser for now.
- **Placed Actors are references to a main object.** The main object holds the art and behaviors. Each reference has its own position, rotation and scale. An edit in a scene changes only that reference, and a small mark shows each value that differs from the main object. Changing the main object changes every reference whose value isn't marked. Placed Actors share the main object's name, and an ID tells them apart. IDs are one count for the whole project, never change and are never reused. A forest is many trees that share one main tree.
- **Shapes and materials come from a 3D file.** A main object points to a .glb file (glTF 2) in the project folder. Color belongs to the material inside it, not to the Actor. Primitives are the exception: they have no file, so each Actor chooses a color, in Granular's own color picker. Editors for shapes and materials may come later: start small to build big.
- **Primitives have real sizes, not a scale.** A plane has width and height and stands upright. A box adds depth, a sphere has a radius, and a cylinder, cone or capsule has a radius and a height. Each Actor can have its own, in meters. Models from a file keep scale. They are chosen when making an Actor and are not in Assets: with no file behind them, that was only an extra step.
- **A model is an asset, not an Actor.** Project has Assets (the .glb files, and only files), Actors (the main objects made with them, with starting values and, later, behaviors) and Scenes (the placed Actors). They are three tabs in Project, each with its own way to make things. Assets are grouped by kind of file. Animations stay inside their model. One model can serve many Actors, and an Actor may have none. Assets is where an author checks what is inside a file. There is no Gallery: the name described nothing.
- **A light is an Actor.** A sun, a bulb or a spot is made in Actors and dragged into a scene, so many placed lights can share one main light. A scene without lights shows plain colors, which suits 2D.
- **Locking and hiding are for editing only.** A lock lets the pointer through, so a floor doesn't move by accident. A game still shows what is hidden in the editor.
- **Where the author looks from isn't part of the project.** Each scene opens where it was last seen, and looking around is never an unsaved change.
- **Opening a scene is explicit.** A selected scene has a wide Open in Stage button in Vision. Nothing important is reachable only by a double-click.
- **Controls stay compact and plain.** No helper sentences under items, and commands that act on the whole project live in the header's menus.
- **Everything in a game happens in steps, never in time.** There are 60 fixed steps a second. A late computer slows the game and never skips, so every state in between exists, can be looked at, and comes back the same. Interfaces never show "per second".
- **Logic is made of general pieces.** A Walks box is too specific. While held, Add, an amount and a path such as Hero.position.x do that and everything like it. Logic is flat and free, and lines connect it.
- **One repository for now.** Simulation and rendering live together but keep distinct responsibilities.

## Being worked out

- **Game logic as boxes, in general.** The smallest version is built: see [Logic and Play](../HANDOFF.md#see-what-works). Next ideas: boxes that load files, one that waits for all of them, and one that runs once. Boxes reused like assets. Values that the Game, a Scene or an Actor holds. Connectors for one kind of thing, as in Blender. Not confirmed by the owner: that a block folds to one line, that logic opens under the picture, and that places give the order of what isn't connected. Talk each step through before building it.
- **Collision is a separate job from rendering.** It has its own layers, which are really labels, in 2D and 3D alike.
- **Contact and z.** Things in different z layers have no contact. The author may be able to flatten z for collision too, perhaps only for some layers or actors.
- **Gyms and testing grounds** are probably not the engine's concern, because each one is unique to its game.

## Dropped

Don't bring these back unless the owner asks.

| Dropped | Because |
| --- | --- |
| The name Gallery | It described nothing. It is Assets now. |
| Primitives in Assets | With no file behind them, it was an extra step before making an Actor. |
| Scaling primitives | Real sizes in meters are clearer. |
| Numbered names for placed Actors, such as Crow 2 | IDs tell them apart. |
| Show in Assets, a button in Vision | An Actor will be more than its model. |
| Sample projects and starter assets | The owner wants to start fresh. |
| Opening a scene by itself after loading | The log stays in front until the author chooses. |
| A Save button beside the project's name | Commands belong in the menus. |
| Dark lines on a model's edges | They weren't in the file. Wireframe shows them on request. |
| Contact lists, labels and hints in Stage | They only explained one example. |
| The bird and the ball in the corner | Standard axes are familiar. Both are kept in [extras/](../extras). |
| The browser's own color picker | Granular has its own, with three bars. |
| Logic as one list of Scratch-like lines | It was the first mock, and not what the owner had in mind. |

## Two moving-wall cases

Use these to discuss any step tool. A player touches the left face of a wall and wants to jump left.

**The wall moves left, with the jump.** The wall could carry the player before launch, and the jump could also inherit some of its velocity. Two orders could give the same position after one step but different velocities entering the next. A useful explanation separates the wall's movement, the player's movement while in contact, the launch, and any correction after it.

**The wall moves right, away from the player.** This is the first of the [mechanic studies](studies/README.md). A contact check before the wall moves finds the wall. A check afterwards can find a gap. The jump may read either one.

Which contact allows the jump, and when the wall affects the player, are choices for each game's author. Granular's job is to make them visible and changeable.

## Open questions

1. How does an author read a step's events, and where do they change the order?
2. Does a new project start with a visible, editable order, or with none?
3. What can a player explore without becoming an author?
4. Is a main object edited only on its own, or also from inside a scene with a clear warning?
5. Is flattened collision set for a group, or carried by each actor?
6. What is the project's timing model, and is the [first file format](../HANDOFF.md#project-folder) right?
7. What should Vision show for a scene or an actor, and what should Stage show for items that aren't drawn yet?
8. What ends a box in game logic, and when does the next one begin?
