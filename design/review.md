# Known faults

From a review of v0.0.77 on 1 January 2027. An outside AI model read all the code, and each finding listed here was then checked. Small ones found later were added. **Tested** means it was reproduced in the real page, in headless Chrome. **Read** means it was confirmed in the code only.

Delete a fault when you fix it. The numbers stay the same, so the missing ones are fixed. Git history has their text.

## Wrong or confusing behavior

9. **Dropping within 5 pixels outside an edge puts the new Actor inside the old one.** Tested in 2D. The edge counts as touched, but has no side to rest on. `placementAt` in camera.js and `restingPosition` in arrows.js.
13. **See-through parts inside one model are drawn in the file's order.** Read. The nearer one can be drawn first. Separate Actors are sorted correctly.
15. **An ID can come back.** Tested. Save, place an Actor, undo, save and reopen: the next one gets the same ID. The code does this on purpose, because nothing saved ever had that ID. Decide whether "never reused" allows it.
18. **Small ones.** Read. A duplicate is rounded to 0.1 millimeters, so it may not touch exactly, and a very quick drop into a Stage with no open tab can be missed.

## Before many Actors move at once

25. **`mainOf` searches the whole project each time.** Read. It is fine now, and will matter with many Actors moving at once.

## Clean up when nearby

- `webFolder` in project.js has no use today, on purpose: it waits for the lobby's first example.
- workspace.js still holds many jobs: tabs, Play's buttons, importing, saving and the dividers. Move one out when you change it.
