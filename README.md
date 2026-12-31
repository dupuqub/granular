# Granular

[Open the lobby](https://dupuqub.github.io/granular/) · [Design brief](design/intent.md) · [Lobby notes](design/lobby.md) · [AI collaboration guide](AGENTS.md)

Granular is a browser-first JavaScript game engine project. We want authors to control what happens inside a simulation step and players to be able to investigate it.

**Today** you can resize Project and Vision, inspect and edit temporary sample properties, open Stage tabs, explore the lobby and read three mechanic studies. You can also open the Planes scene to see still planes at different z, flat or in perspective, and which pairs are in contact. The planes are references to one main Plane in the Gallery, so changing its color changes them all. The site is a prototype. Nothing moves on its own, and it reads or writes no project files.

## Start here

- Read [the design brief](design/intent.md) for agreed direction and questions we still need to answer.
- Read [the lobby notes](design/lobby.md) for what the current interface is testing.
- Read [AGENTS.md](AGENTS.md) before making changes with an AI assistant.

## Preview

From the repository root, run

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open [localhost:8000](http://127.0.0.1:8000/). Opening `docs/index.html` directly also works. There is no installation or build step.

## Check changes

- Run `git diff --check` and review `git status --short`.
- Check the [first-visit walkthrough](design/lobby.md#walkthrough) at desktop and phone widths.
- GitHub Pages publishes `main` → `/docs`. Use relative asset paths. Everything in this repository is public, including design notes outside the Pages directory.
