# Known faults

From a review of v0.0.77 on 1 January 2027. An outside AI model read all the code, and each finding listed here was then checked. Small ones found later were added. **Tested** means it was reproduced in the real page, in headless Chrome. **Read** means it was confirmed in the code only.

Delete a fault when you fix it. The numbers stay the same, so the missing ones are fixed. Git history has their text, before v0.0.82.

## Wrong or confusing behavior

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
18. **Small ones.** Tested: deleting the open model leaves the 2D | 3D buttons over the boxes, and with no project open a − shows beside PROJECT and does nothing. Read: a duplicate is rounded to 0.1 millimeters, so it may not touch exactly, and a very quick drop into a Stage with no open tab can be missed.

## Before many Actors move at once

25. **`mainOf` searches the whole project each time.** Read. It is fine now, and will matter with many Actors moving at once.

## Clean up when nearby

- Dragging a tab (tabs.js) and carrying an Actor (workspace.js) each have their own copy of the same pointer handling.
- After closing a project, folds and scene views stay in memory until another opens, and a loaded project keeps `shapes` that were only needed to prepare it.
- `webFolder` in project.js has no use today, on purpose: it waits for the lobby's first example.
