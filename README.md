# Langton Lab

[![CI](https://github.com/Alassana-Djigo/langton-lab/actions/workflows/ci.yml/badge.svg)](https://github.com/Alassana-Djigo/langton-lab/actions/workflows/ci.yml)
![Python 3.12](https://img.shields.io/badge/python-3.12-blue)
![License: MIT](https://img.shields.io/badge/license-MIT-green)

An interactive simulator of **Langton's ant**: a single ant, two rules, and a grid. For about ten
thousand steps the result looks like noise. Then the ant starts building a diagonal road and never
stops.

![The page after about 12,000 steps: a chaotic pattern, the road the ant has started to build, and a badge announcing the highway](docs/images/highway.png)

Change the rule, add more ants, zoom in until every cell is a square you can count, and read a
sentence about every single move the ant makes.

## What you can do

- **Write your own rules.** One letter per colour (`L`, `R`, `N`, `U`), up to 16 colours, up to 32 ants.
  Try `RLR`, `LLRR` or `RRLLLRLLLRRR`.
- **Watch one move at a time.** Press Step, or slow the speed down to one step per second, and the
  page says what the ant stood on, how it turned, and what it left behind.
- **Zoom, pan and follow.** Scroll to zoom towards the cursor, drag to move, pinch on a phone.
  *Follow ant* keeps the camera on it, and grid lines appear once the cells are big enough.
- **See the highway appear.** When the ant locks into its road, the page says at which step, and how the
  road repeats (the same moves every so many steps, shifted by a few cells).
- **Bring the ant to life.** The *Life* button (or the `L` key) zooms in and makes the ant walk from cell to
  cell, up to six steps per second: it turns first, then walks on a tripod gait (front-left, middle-right and
  hind-left legs together, then the other three), its antennae sway, and the cell it leaves fades from its old
  colour to its new one. The animation only decides how a step *looks*: the engine has already taken it.
- **Create an account and sign in** from the Account panel (or the link in the header). It uses the same REST API
  as any other client, with the session cookie and the CSRF token that Django asks for.
- **Share a setup.** The rule, grid size, number of ants and palette live in the URL.

| Zoomed in, following the ant | `RRLLLRLLLRRR` after about 30,000 steps |
| --- | --- |
| ![Zoomed view with grid lines, the ant, and the sentence describing its last move](docs/images/zoom.png) | ![A coloured triangle growing out of a small chaotic pattern](docs/images/triangle.png) |

The *Life* button makes the ant walk from cell to cell, on a tripod gait, with its antennae swaying:

<img src="docs/images/life.png" alt="Life mode: the ant half way through a step, zoomed in, with the cell it is leaving fading to its new colour" width="320">

The page works on a phone too: the layout stacks, the board uses the full width, and two fingers pinch to zoom.

<img src="docs/images/phone.png" alt="The page on a phone: title, board, controls and the rule box stacked in one column" width="260">

## How it is built

```mermaid
flowchart TB
    subgraph browser["Browser"]
        ui["app.js: controls, camera, narration"] --> js["engine.js: JavaScript port"]
        ui --> draw["renderer.js + ant.js: canvas"]
    end
    subgraph server["Django"]
        api["REST API: accounts, experiments, run"] --> service["services.py"] --> engine["engine/: Python reference engine"]
        api --> db[("SQLite or PostgreSQL")]
    end
    golden[["tests/fixtures/engine_parity.json"]] -. checked by .-> js
    golden -. checked by .-> engine
```

| Part | Where | What it does |
| --- | --- | --- |
| Reference engine | `engine/` | Pure Python, no Django: rules, simulation on a toroidal grid, statistics, highway detection |
| Browser engine | `static/js/engine.js` | The same rules in JavaScript, so the animation never waits for a server |
| Renderer | `static/js/renderer.js`, `ant.js` | A camera over a one-pixel-per-cell canvas, grid lines, and the ant drawn from one set of paths |
| API | `apps/` | Django REST Framework: session authentication, experiments, a `run` action |
| Settings | `config/` | Split into `base`, `dev`, `prod` and `test`; secrets come from environment variables |

### Decisions worth knowing about

- **The engine never imports Django.** Dependencies point one way (the API uses the engine), so the
  engine can be tested alone, in milliseconds.
- **Two engines, one golden file.** The browser needs its own engine to animate smoothly. To keep
  both honest, `tests/fixtures/engine_parity.json` lists ten simulations and what the Python engine
  produces for each, down to a checksum of every cell. A Python test and a JavaScript test both have
  to reproduce it. I checked that the tests fail when either engine is broken on purpose.
- **The highway detector exists twice too, and is checked the same way.** The golden file also holds what the
  Python detector finds. The JavaScript detector looks at the moves in batches (it has to be fast), then works
  out the exact step at which the per-step Python detector would have fired. A test feeds it the same cases in
  batches of 1, 7, 513 and all steps at once and demands identical answers.
- **Animation never touches the simulation.** In Life mode the engine takes each step first, exactly as without
  it, and `static/js/life.js` only works out where the ant is part of the way through. That file is pure maths,
  so it is tested without a browser (including that the moving legs are the legs of the static drawing).
- **Experiments store the recipe, not the grid.** The engine is deterministic, so a saved experiment
  is a rule, a grid size, the ants and a step count, plus a small summary of the result.
- **Limits on everything the server computes.** Grid size, steps and ants are capped, and the login
  and `run` endpoints are rate limited.

## Run it

You need [uv](https://docs.astral.sh/uv/). It installs Python 3.12 and the dependencies for you.

```bash
git clone https://github.com/Alassana-Djigo/langton-lab.git
cd langton-lab
uv sync
uv run python manage.py migrate
uv run python manage.py runserver
```

Open <http://127.0.0.1:8000/>.

## Develop

```bash
uv run pytest --cov                      # Python tests, with coverage
node --test tests/js/*.test.mjs          # JavaScript tests (same as `npm test`)
uv run ruff check . && uv run ruff format --check .
uv run pre-commit install --hook-type pre-commit --hook-type commit-msg --hook-type pre-push
```

The Python tests use SQLite unless `DATABASE_URL` says otherwise. To run them on PostgreSQL, as CI does too
(there is a `docker-compose.yml` with a PostgreSQL 17 for it):

```bash
docker compose up -d db
DATABASE_URL=postgres://langton:langton@localhost:5432/langton uv run pytest
```

Every commit is checked by [pre-commit](https://pre-commit.com/) (ruff, whitespace, and
[Conventional Commits](https://www.conventionalcommits.org/) through commitizen), and the test suite
runs before every push. GitHub Actions repeats it all on a clean machine, and Dependabot keeps the
workflow and the dependencies up to date.

If the Python engine changes on purpose, regenerate the golden file and port the change to
`static/js/engine.js`:

```bash
UPDATE_PARITY_FIXTURE=1 uv run pytest tests/engine/test_parity_fixture.py
```

## API

Authentication uses sessions. Everything below needs a logged-in user, except registering and
logging in.

| Method | URL | What it does |
| --- | --- | --- |
| `POST` | `/api/auth/register/` | Create an account and log in |
| `POST` | `/api/auth/login/`, `/api/auth/logout/` | Start or end a session |
| `GET` | `/api/auth/me/` | The logged-in user |
| `GET` | `/api/auth/session/` | Who is logged in, or `{"user": null}` (answers 200 either way, so the page can ask on every load) |
| `GET`, `POST` | `/api/experiments/` | List or create your experiments |
| `GET`, `PUT`, `PATCH`, `DELETE` | `/api/experiments/{id}/` | One experiment (other people's are a 404) |
| `POST` | `/api/experiments/{id}/run/` | Run it on the server and store the summary, including the highway if one is found |
| `GET` | `/api/health/` | Liveness check |

## Project layout

```text
engine/         Python reference engine (no Django)
apps/
  accounts/     user model and authentication endpoints
  core/         home page and health check
  experiments/  Experiment model, serializers, the run service
config/         settings, URLs, WSGI
static/         css/, js/ (engine, renderer, ant, UI), fonts/, img/
templates/      the page
tests/          engine/, experiments/, accounts/, core/, js/, fixtures/
```

## Status

What exists today, and what does not yet:

- The simulator page is complete and works on its own, on desktop and on a phone.
- The API for accounts and saved experiments is complete and tested. The page uses the accounts part (create an
  account, sign in, sign out). Saving, opening and comparing experiments from the page is next.
- CI runs the Python tests twice, on SQLite and on PostgreSQL 17, and a small test checks that the
  PostgreSQL job really is on PostgreSQL. The free PythonAnywhere plan has no PostgreSQL, so SQLite is
  the production database there.
- The server-side limits (500 by 500 cells, 50,000 steps, 32 ants) are provisional until I have
  benchmarks.

Next: deploy to PythonAnywhere, and add saved experiments to the page.

## About Langton's ant

Chris Langton described the ant in 1986. On a white cell it turns right, paints the cell black and
steps forward; on a black cell it turns left, paints the cell white and steps forward. After roughly
10,000 steps the ant starts a diagonal "highway" that repeats every 104 steps. It has been proven that
the ant's path is always unbounded; whether every starting pattern ends in a highway is still an
open question. See [Wikipedia](https://en.wikipedia.org/wiki/Langton%27s_ant).

## Credits

Written by Alassana Djigo and released under the [MIT License](LICENSE). The ant drawing was made for
this project. The fonts, Young Serif and Atkinson Hyperlegible, are used under the SIL Open Font
License (see `static/fonts/`).
