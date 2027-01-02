# Granular design brief

This is the home for decisions and open questions about the engine. The needs behind them, with the situations that uncovered them and suggestions not yet agreed, are in [What Granular needs to give an author](https://claude.ai/artifact/XwFhhUpUZkoQ8mcBjJcy3E). That document is private to the owner. If you can't open it, ask.

## Goals

- **Deterministic.** The same start and the same inputs give the same game, every time. That is what makes the other goals possible, and it leads the motto: a deterministic, browser-first game engine. Control everything.
- **Author control.** The author can see when each event in a step happens, which state is visible then, and what changes it. The author decides the order. No order is the correct one, and Granular never hides or imposes one.
- **Player understanding.** Players who want to investigate a mechanic can tell what triggered during a step, and in what order.
- **Comfort.** A developer returning after six months can find a rule, read its conditions and change it without tracing unrelated systems. Give performance concerns a concrete example before trading away clarity.

## Decided

- **The order of things is visible, and the author chooses it.** No order is the correct one. This came from a wall that a ready-made behavior moved after the player's jump, where nobody could see it.
- **Before version 0.1, the better way wins, even if it breaks things.** Old projects may stop opening, and no code is kept for them. Preserving isn't the concern yet. Whatever changes what the author sees or uses is still talked through first.
- **Tools grow with a game.** A small adventure, in the style of Zelda, leads the way. A tool is made when the next piece of it needs one, and stays useful for every other game.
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
- **A model is an asset, not an Actor.** Project has Assets (the .glb files, and only files), Actors (the main objects made with them, with starting values and, later, behaviors) and Scenes (the placed Actors). Assets are grouped by kind of file: Models today, and later Images, Sounds, Fonts and Data. Animations stay inside their model. One model can serve many Actors, and an Actor may have none. Assets is where an author checks what is inside a file. There is no Gallery: the name described nothing.
- **The Project bar keeps two things apart: what the game is made of, and what is in the open scene.** PROJECT is one tree with Assets, Actors, Logic and Scenes. SCENE, below it, has what is placed in the scene of the tab in front. Tabs were dropped because they hid the lists from each other, and a fourth one, for Logic, didn't fit. The author's own folders and families have room in the tree, and are not built.
- **A light is an Actor.** A sun, a bulb or a spot is made in Actors and dragged into a scene, so many placed lights can share one main light. A scene without lights shows plain colors, which suits 2D.
- **Locking and hiding are for editing only.** A lock lets the pointer through, so a floor doesn't move by accident. A game still shows what is hidden in the editor.
- **Where the author looks from isn't part of the project.** Each scene opens where it was last seen, and looking around is never an unsaved change.
- **Opening a scene is explicit.** A selected scene has a wide Open in Stage button in Vision. Nothing important is reachable only by a double-click.
- **Controls stay compact and plain.** No helper sentences under items, and commands that act on the whole project live in the header's menus.
- **Headings follow one rule.** A panel's name, such as PROJECT or VISION, is white and uppercase. A section inside a panel, such as ACTOR, is green and uppercase. A word beside either, such as variables or the project's name, has the color of the header's menus and is written as typed.
- **One repository for now.** Simulation and rendering live together but keep distinct responsibilities.

## Being worked out

- **Game logic.** It has [its own section](#game-logic) below.
- **Collision is a separate job from rendering.** It has its own layers, which are really labels, in 2D and 3D alike. Nothing is built: a first try, which took each Actor's box from what was drawn and ignored rotation, was removed in v0.0.82. Three things it taught. Collision needs a shape of its own, not the picture's. Asking about contact must stay apart from reacting to it, or the order of a list becomes a hidden rule. And an answer must keep the values it read, because the Actors move on.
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
| The bird and the ball in the corner | Standard axes are familiar. The code is in git history, before v0.0.82. |
| The browser's own color picker | Granular has its own, with three bars. |
| Logic as one list of Scratch-like lines | It was the first mock. The owner wanted boxes that hold blocks, in a free space. |
| Logic boxes in 3D | Flat is easier to read. The owner set it aside for now, not forever. |
| Ready-made blocks such as Walks | Too specific. An author builds that from general blocks and names it. |
| Values per second | A game runs in steps. |
| A box named Run always | It hid which of two such boxes goes first. The Step is a list, in order. |
| A field named Times | The owner typed Floor.size.width / 2 and expected it to work. Every value takes a calculation now. |
| Yes and no, or text, for a variable | Programming has real words: boolean, string. |
| A switch in Stage with every camera's name | Which camera a game uses is for logic. Stage only asks Editor or Game. |
| A camera's ring that aims at what is under the pointer | It jumped between near and far things. It is a lever now. |
| Separate fields for who and which value | One path, such as Hero.position.x, says both. |
| Opening projects in an older format | Before 0.1, code that only reads old files isn't worth keeping. |

## Game logic

**Built** says what works, and the steps to try it are in the [handoff](../HANDOFF.md#see-what-works). **Decided** came from the owner or was agreed with them. **Proposed** is an assistant's idea that the owner hasn't confirmed, including some that are already built.

### Steps, not time

Decided, and built.

- A game runs 60 fixed steps a second, unless the project says another number, and at most one for each drawn picture. A project that asks for more than 60 gets a few per picture. When the computer is late the game slows down. It never skips a step or makes a bigger one.
- Every amount is for one step: add 0.05 to Hero.position.x. So changing the number of steps changes how fast everything goes, and nothing is converted. It is a choice to make early and leave.
- Drawing comes after the last thing in a step, and never changes the game.

Why: pictures per second belong to the screen, and change with the computer and the moment. If movement follows time, a hiccup of 0.3 seconds moves the player 0.9 m at once, perhaps past a wall that was never touched, and the moment that would explain it never existed. A step belongs to the game. It has the same size and the same order on every computer, so

- an author can stop at any step and see what happened and why,
- the same keys on the same steps give the same result, so a fault can be repeated,
- a jump buffer of 6 steps is always 6 chances, never 5 or 7.

The cost is a slower game on a slow computer, and that is the choice.

### The same start and the same keys give the same game

Decided, and built. This is what deterministic means in Granular's motto.

- Nothing inside a step may read the clock, the pictures per second, `Math.random`, or whether a file has arrived. What comes from outside, such as the keys, is recorded as part of the step that reads it.
- Chance always comes from a seed, never from random. The seed and how far its sequence has come are values of the game, so going back a step brings them back too. Nothing uses chance yet.
- Pause, next step and step back rest on this. A paused game always stays on a finished step, and shows what ran and through which exit. It can go back for ten seconds. Going on repeats the keys each step had, and holding other keys, or continuing, starts a new future from there. Changing a block after going back shows what the same keys would have done.
- Every step keeps its keys and the Actors' values. Whatever a game gets later, such as new Actors or chance, has to be kept with them.
- `node tests/same-game.js` plays recorded keys twice, goes back and plays them again, and compares every value of every step.
- Between different computers: + - * / and the rounding after each change are exact in the JavaScript standard, so they give the same everywhere. `Math.sin`, `Math.cos` and others like them may differ between browsers. Today only drawing uses them. A block that needs one needs Granular's own version. This comes from the standard, and was only run on Chrome and Node, which share an engine.

### The Step is the order of everything

Decided, and built.

- Each scene has one Step: an ordered list that points to named boxes. It holds no logic of its own. Reading it from top to bottom tells the whole order of the game, and nothing that repeats can be outside it.
- The author drags its lines into any order, and no order is the correct one. In the playground, Edges after Movement stops Hero at the floor's edge. Edges before Movement lets Hero go one step past it.
- The project owns the boxes, so the Steps of several scenes can point to the same one. A box that the scene's Step doesn't point to looks faded and doesn't run.
- Inside a box, height is the order: from top to bottom, then from left to right, and each line is followed to its end first. The number on each block shows it. So when blocks make room for each other they only move sideways.

Why: it took the place of a box named Run always, which said nothing about which of two such boxes goes first. That hidden order is what Granular is against.

### General blocks only

Decided, and built that way.

- Ask of every block: would it be just as useful in a completely different game? Add passes. Walks doesn't.
- Walking is While held, joined to Add, with an amount and a path. The same Add works on any number of anything. The author may gather such blocks in a box and name it Movement. The engine has no such word.
- **A block is something that happens, and a field is a value.** Only blocks change the game. Half of the floor's width doesn't happen, it just is, so it is typed in a field: Floor.size.width / 2. As blocks that one line would be three, and ten of those can't be read. An author who needs it in many places gives it a name, with Set and a variable.
- Use the real words of programming: number, boolean, string, true, false. Never yes and no.

Why: general pieces can be reused, a few of them go a long way, and nothing hides inside them.

### Boxes and lines

| | State |
| --- | --- |
| A flat, free space where boxes go anywhere, and hold blocks | Decided, built |
| Every box has a name the author chooses | Decided, built |
| Lines connect them and say what comes next | Decided, built between blocks of one box. Lines between boxes aren't |
| Blocks and boxes never cover each other, land on a grid, and have widths in steps. Blocks that touch, one right under another with the same left edge, are as wide as the widest of them. Any gap separates them, because what stands apart is another group. A circle with a line is filled | Decided, built |
| Dragging empty space selects several boxes, or several blocks of one box, to move or delete together. The middle button, or Space and a drag, moves the view | Decided, built |
| Logic opens under the picture or in a tab of its own. Sending it to a tab leaves the author in the scene | Decided, built |
| The right button opens Granular's own menu everywhere but in text fields, with only what can be done there | Decided, built |
| A box that runs once, such as one named Startup | Decided, not built |
| Boxes that load files, and a box that waits for all of them. Any number of files and boxes can lead to one, and there can be many. A load that isn't connected to it doesn't hold the game back | Decided, not built |
| A connector accepts only one kind of thing, such as an Actor or a number, as in Blender | Decided, not built |

Load, Wait for all and Run once may be all that a game needs besides the Step. This is how a start could look:

```
Load hero   ──┐
Load level  ──┴─ Wait for all ── Run once "Startup" ── Step

Load music  ── Run once "Play music"
```

The game starts when the hero and the level are ready. The music joins whenever it arrives. The lines alone show what the game waits for, with no hidden setting.

Proposed, not built:

- Boxes side by side work at the same time, and boxes joined by a line work in order, so nothing needs a switch between async and sync.
- Anything that takes time is a box with a line for when it is done, and it never freezes the game. The same box can start in the middle of a game, such as loading a cave as the hero gets near.

### Paths and values

Decided and built, unless a line says otherwise.

- One path names a value, such as Floor.size.width. It is typed, or chosen one part at a time: the thing, which one, the group, then the last part.
- Without an ID a path means every one of that thing in the scene, later ones too. With an ID, as in Goblin 12.position.x, it means only that one.
- Every value takes a number, a path, or a small calculation with them: + - * / and parentheses. What is typed is never run as code. Functions such as min and max can come later.
- Variables are in separate lists, by who they belong to. Each is a number, a boolean or a string.
  - **Actor:** made on the main Actor. Every placed one has it, each with its own value, as instance variables in Construct. Every Goblin has health, and hurting one changes only that one's.
  - **Instance:** made on one placed Actor, and only that one has it. One Goblin has hasKey, and the main one and the others never see it.
  - A placed Actor shows both lists, one under the other. The main one shows only its own. A family's would be one more list.
- No Actor has two variables with one name, whichever lists they are in. The name is refused where it is typed.
- **Proposed, built:** an instance variable is only reached with its Actor's ID, as in Goblin 3.hasKey. Goblin.hasKey would mean every Goblin, and most don't have it, so it can't be chosen, and typing it says why.
- **Proposed, built:** in a placed Actor's Actor list, adding, naming and removing is still for all of them. Duplicating a placed Actor copies its instance variables too.
- Reading the keys into variables first, such as Hero.going, and moving by them in a later box is the owner's own way. Movement then doesn't know if it was a key, a gamepad or an enemy's own mind. It is supported and never required: a key that adds straight to a position uses the same blocks, with one box fewer.
- A value that can't be worked out changes nothing, and its block turns red and says why. Dividing by 0 is such a case.
- **Decided, not built:** the Game and each scene can hold values too, such as Game.coins or Village.goblinsLeft. Game isn't an Actor, because it has no place or size. Who holds a value also says how long it lives, which the word "global" doesn't.
- **Proposed, built:** when a block changes several Actors and reads a path to the same thing, each uses its own value. A path to another thing has to mean exactly one Actor. With several it is red and does nothing, because choosing one in silence would be a hidden order. All the results are worked out before any is written.
- **Proposed, not built:** This, as in This.position.x, means whoever uses the box, so one Movement serves the hero and a goblin.

### If and Pick

- **Decided, built:** If has one question and two exits, true and false, like any other exit. Either can stay empty. It has a path, a comparison and a value, and a boolean needs only its path.
- **Decided, built:** with a path that means several Actors, If asks each one, and what comes after an exit touches only those that answered that way.
- **Proposed, built:** every Actor is asked before anything after the If runs, and everything after true comes before anything after false. So what true does never changes who is false, and the numbers on the blocks are true. An If whose path reaches nothing, or whose value is unclear, leaves through neither exit.
- **Decided, not built:** a block named Pick chooses some of a thing, and what comes after acts on those only. A grenade picks every Goblin within 3 m of it, then changes their health. It can narrow the Actors the same way If does.

### The camera

Decided and built, unless a line says otherwise.

- A camera is an Actor, like a light, so blocks move it and following someone is no feature of its own. It is a box at the end of the Step. At the start, the camera would always be one step late.
- Editor and Game, in Stage, only choose whose view the author sees. While a game plays in Game, the mouse and the keys belong to the game, and nothing but that switch wakes the editor's view.
- The ring of a selected camera, sun or spot is a lever: it swings it in place, and nothing in the scene matters to it. It used to aim at whatever was under the pointer, so it jumped from a near thing to a far one.
- There is one camera for now, the first one placed. **Decided, not built:** which camera a game uses changes from logic, when a game needs a second one.

### Families

Decided, and not built.

- An Actor can be in many families. A Goblin could be an Enemy and a Minion at once, get variables from both, and a path could start with a family.
- An Actor can't get the same variable name twice. Joining a family that would bring one is blocked, with an offer to rename it right there, and the blocks that use it follow the new name.
- The code has room for it: `sourcesOf` in references.js is the one place that says who an Actor gets values from, as a list, Vision shows one list of variables for each of them, and `isOf` in logic.js says whether a name in a path means an Actor.
- Still to decide: how picked Goblins count when a path after them says Enemies.

### Later, all proposed

- Stopping at a wall is a block of its own after Add, because Add only changes a number and goes through walls. That shows when it happens, and lets the author choose.
- Waits count steps, as amounts do.
- After the pill that moves, which is built, the next pieces are that it stops at a box, jumps, and rides a moving box.

## Two moving-wall cases

Use these to discuss any step tool. A player touches the left face of a wall and wants to jump left.

**The wall moves left, with the jump.** The wall could carry the player before launch, and the jump could also inherit some of its velocity. Two orders could give the same position after one step but different velocities entering the next. A useful explanation separates the wall's movement, the player's movement while in contact, the launch, and any correction after it.

**The wall moves right, away from the player.** This is the first of the [mechanic studies](studies/README.md). A contact check before the wall moves finds the wall. A check afterwards can find a gap. The jump may read either one.

Which contact allows the jump, and when the wall affects the player, are choices for each game's author. Granular's job is to make them visible and changeable.

## Open questions

1. When a game has several scenes, which boxes run, and in what order among scenes and the Game?
2. What can a player explore without becoming an author?
3. Is a main object edited only on its own, or also from inside a scene with a clear warning?
4. Is flattened collision set for a group, or carried by each actor?
5. Is the [first file format](../HANDOFF.md#project-folder) right?
6. What should Vision show for a scene or a box of logic? Today it is little more than the name.
7. When the lever is pulled past the farthest it reaches, should it swing on to the other side, as it does now, or stop there?
8. Should the tree group Actors by what they are made of, as Primitives, Lights and Models? They are one plain list now.
