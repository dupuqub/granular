# Granular

[Open the live site](https://dupuqub.github.io/granular/) · [Design brief](design/intent.md) · [Handoff](HANDOFF.md) · [AI collaboration guide](AGENTS.md)

Granular is a browser-first 3D game engine project in JavaScript. Authors know when each thing happens inside a simulation step, and control it. Players who are curious can investigate it.

**Today** the site is a prototype of the workspace. It opens empty and loads a sample project, with a scene of still planes, its Actors and their 3D models. The sample is in Recent projects from the start. Nothing moves on its own. Projects can be saved in the browser.

## Where to read

| Question | Home |
| --- | --- |
| What is decided, and what is open? | [Design brief](design/intent.md) |
| What works now, and where is the code? | [Handoff](HANDOFF.md) |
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
