# Review of v0.0.77

Made on 1 January 2027. An outside AI model read all the code and reported 39 findings. Each one listed here was then checked. **Tested** means it was reproduced in the real page, in headless Chrome. **Read** means it was confirmed in the code only. The numbers stay the same, and a fixed one says the version. Mark yours when you fix one.

The base is solid. Saving writes everything or nothing, a project that fails to load never replaces the open one, and undo, redo, save and reopen gave back the same project in the tests. The renderer knows nothing about projects.

## Fix first: work can be lost

**All six are fixed in v0.0.78.** The first four saved without complaint a project that then refused to open. Now every save is opened first, with the same checks as opening a project, and a bad one never replaces the last good copy. The causes of 1 to 3 are fixed too. The text below describes v0.0.77.

1. Fixed. **Two imports at once can take the same file name.** Tested. Import `tree.glb`, and while it is being prepared import a different `tree.glb`. Both become `models/tree.glb`, only one is saved, and opening says it is listed twice. `importModels` in workspace.js picks the name before it waits. Pick it when the model is added.
2. Fixed. **Undo while the + list is open.** Tested. Import a model, choose + in Actors, press Ctrl Z, then choose that model. The Actor uses a file the project no longer has. Close the list on undo, and check that the model still exists.
3. Fixed. **A model named only with a space.** Tested. An Actor made from ` .glb` has a blank name, which opening refuses. A file named just `.glb` makes `newMain` in project.js fail. Give both a fallback name.
4. Refused when saving, with the reason. **Absurdly large numbers.** Tested. A capsule radius of 1e308 makes its height infinite, which is saved as nothing. Very unlikely by hand.
5. Fixed: it asks again. **Changes made while "Save" is closing the project.** Tested, with saving slowed down. Close project, answer Save, and change something before the save ends. The project closes and that change is gone. Opening another project and moving to a new version do the same. `canLeaveProject` in lobby.js must ask `hasUnsaved` again after saving.
6. Fixed: the later save becomes a project of its own, such as Tree 2, and deleting asks again about a newer save. **The same project in two browser tabs.** Tested. The last save wins and the other tab's work disappears, with no warning. Deleting from an old list also deletes a newer save. Keep a revision number with each saved project and compare it inside the same transaction.

## Fix next: wrong or confusing behavior

7. Fixed in v0.0.80. **After about 16 scenes, Stage goes blank.** Tested. Chrome keeps about 16 WebGL pictures, and each opened scene holds one even after its tab closes. The oldest is lost and never comes back: the scene is white, and so is the log, so a failed save shows no reason. Free a scene's picture when its tab closes, rebuild a lost one, and show the log as plain text when it can't be drawn. The log is also blank in a browser without WebGL 2 (read).
8. **Escape in the color picker can lose a placed Actor's color.** Tested. A main box is gray and a placed one is red. Choose red for the main one, then press Escape. Both end up gray. Following the main Actor again should wait until the picker closes.
9. **Dropping within 5 pixels outside an edge puts the new Actor inside the old one.** Tested in 2D. The edge counts as touched, but has no side to rest on. `placementAt` in camera.js and `restingPosition` in arrows.js.
10. **A capsule can show one height and have another.** Tested. A placed capsule has its own height of 0.5, and the main radius becomes 0.5. Vision says 0.5 and Stage draws 1. `fitSizes` only looks at the Actor that was edited.
11. **Typing 200 in a spot's angle leaves 20.** Tested. The limit is 180, so the last digit is ignored and what came before stays.
12. **Invisible back sides take clicks.** Tested with a made surface. A one-sided surface seen from behind isn't drawn, but it can be selected and dropped on.
13. **See-through parts inside one model are drawn in the file's order.** Read. The nearer one can be drawn first. Separate Actors are sorted correctly.
14. **When saved projects can't be read, the lobby says "No projects yet".** Tested. It looks like everything was deleted.
15. **An ID can come back.** Tested. Save, place an Actor, undo, save and reopen: the next one gets the same ID. The code does this on purpose, because nothing saved ever had that ID. Decide whether "never reused" allows it.
16. **A placed Actor can lose its own name.** Tested. If the main Actor is renamed to the same name, the placed one follows it after the project is opened again, but not before.
17. **The same file is one asset or two, depending on the order.** Tested. `oak-tree.glb` then `oak.glb` gives one, and the other way around gives two.
18. **Small ones.** Tested: deleting the open model leaves the 2D | 3D buttons over the boxes, and deleting a scene's last Actor leaves an arrow that folds nothing. Read: a duplicate is rounded to 0.1 millimeters, so it may not touch exactly, and a very quick drop into a Stage with no open tab can be missed.

## Before Play, game logic and collision

19. Fixed in v0.0.81. **Everything reads one global project.** Read. `mainOf`, `valuesOf`, `placementFrom` and `referencesTo` in references.js always look in `projectItems`. A running game needs its own copy of the Actors, and Stop throws it away. These functions must be told which world to read, or a game could change the project being edited. This is the largest piece, and best done first.
20. Fixed in v0.0.81. **The editor's list isn't the game's world.** Read. scene.js removes hidden Actors before anything else sees them, and adds the one being dragged in. A game must build its list from the project itself, because hiding is for editing only.
21. Fixed in v0.0.81. **The format has no place for order.** Read. A project can't say what happens when. Once logic is agreed, its order must be written in the files as the author sees it, never taken from the order of a list.
22. **Collision compares pairs in list order.** Read. That is fine while it only answers questions. If something reacts inside that loop, the list's order becomes a hidden rule. Keep asking about contact apart from reacting to it.
23. **A contact answer points at Actors that keep moving.** Read. To show later what was true in the middle of a step, keep the values that were read.
24. **Collision takes its box from what is drawn.** Read. An Actor without a model and a light both have a box made for the editor. The renderer also draws the gray box of an Actor without a model by itself. Collision needs its own shape, and the gray box should be something the editor asks for.
25. **`mainOf` searches the whole project each time.** Read. It is fine now, and will matter with many Actors moving at once.

## Clean up when nearby

- `cameraMatrix` in camera.js, and `tiles.svg`, `assembly.svg` and `mark.svg` in docs/, aren't used.
- In style.css the padding and overflow of `main` are always replaced by workspace.css. `#unsaved-dot[hidden]` repeats a general rule.
- Dragging a tab (tabs.js) and carrying an Actor (workspace.js) each have their own copy of the same pointer handling.
- After closing a project, folds and scene views stay in memory until another opens, and a loaded project keeps `shapes` that were only needed to prepare it.
- The picture address in lobby.js said v0.0.72. It follows the version again since v0.0.78.

`checkAllPairs` and `webFolder` also have no use today, on purpose: one waits for collision and the other for the lobby's first example.

## Left out

Three findings were real only in extreme cases: an ID of 9007199254740991, hundreds of thousands of Actors in one project, and two projects with the same name saved in the same minute. One was a known trade-off: names such as Crow 42 from before v0.0.67 are taken as automatic. The mismatches found in the documents were corrected together with this file.
