# Granular

[Project page](https://dupuqub.github.io/granular/) · [Design brief](design/intent.md) · [AI collaboration guide](AGENTS.md)

Granular is an early investigation into how a developer can control the order of operations inside a game step and how a player can inspect what happened.

**Current scope** — a place to discuss the design. No runtime, editor, physics model or dependencies have been selected.

## Working here

Read the [design brief](design/intent.md) first. It records what is established, one concrete example, and the questions that example raises. Keep open questions open until the project owner resolves them.

## Preview the site

From the repository root, run

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open [localhost:8000](http://127.0.0.1:8000/). Opening `docs/index.html` directly works too. There is no install or build step.

## Check changes

- Run `git diff --check` and review `git status --short`.
- For site edits, check narrow and wide screens, keyboard focus, and the destinations of both links.
- GitHub Pages serves `main` → `/docs` at the project URL above. Use relative asset paths. A push to main can publish changes.
- Everything committed to this repository is public, including files outside the Pages directory.
