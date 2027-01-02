# Granular

[Open the live site](https://dupuqub.github.io/granular/) · [Design brief](design/intent.md) · [Handoff](HANDOFF.md) · [AI collaboration guide](AGENTS.md)

Granular is a deterministic, browser-first 3D game engine project in JavaScript. Authors know when each thing happens inside a simulation step, and control it. Players who are curious can investigate it.

**Today** the site is a prototype of the workspace. It opens with no projects. You can make one, import 3D models or start from basic shapes, place them in scenes with lights and a camera, and save it in the browser. Each scene has a Step, which lists the boxes of logic it runs, in order. Play runs them, and a paused game goes forward and back one step at a time. So far logic can read keys, ask questions, and change the values of Actors.

## Where to read

| Question | Home |
| --- | --- |
| What is decided, open or dropped? | [Design brief](design/intent.md) |
| How will game logic work, and why in steps? | [Game logic](design/intent.md#game-logic) |
| What works now, and where is the code? | [Handoff](HANDOFF.md) |
| What is wrong in the code today? | [Known faults](design/review.md) |
| What is the first screen testing? | [Lobby notes](design/lobby.md) |
| Which mechanics raise questions about order? | [Mechanic studies](design/studies/README.md) |
| How should an AI assistant work here? | [AGENTS.md](AGENTS.md) |

## Preview

From the repository root, run

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open [localhost:8000](http://127.0.0.1:8000/). Opening `docs/index.html` directly shows the page, but the browser won't let it read project files. There is no installation or build step.

GitHub Pages publishes `docs/` from `main`. Everything in this repository is public, including the design notes. Before publishing, follow the [release checks](HANDOFF.md#release-checks).
