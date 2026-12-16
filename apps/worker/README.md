# @jobpilot/worker

Python FastAPI service. The JobPilot API calls `POST /scrape` when a user clicks
**Add from job link**: the worker reads the job page and returns the title, company,
link and description.

It also has form-autofill endpoints (`/autofill`, `/confirm-submit`). The web app doesn't
use them yet: the Automation page shows "coming soon". Autofill stops before the final
Submit; only the demo form can be submitted, and only through `/confirm-submit`.

## Endpoints

| Method | Path                             | What it does                                       |
| ------ | -------------------------------- | -------------------------------------------------- |
| `GET`  | `/health`                        | Liveness check                                     |
| `POST` | `/scrape`                        | Read a job page URL and return the job details     |
| `POST` | `/autofill`                      | Fill a form with Selenium, screenshot, stop        |
| `POST` | `/confirm-submit`                | Click Submit on the demo form only                 |
| `GET`  | `/fixtures/demo-job-posting.html` | Sample job page used by tests                     |
| `GET`  | `/fixtures/demo-jobs-board.html` | Sample jobs board used by tests                    |
| `GET`  | `/fixtures/demo-apply.html`      | Sample application form used by autofill tests     |

```bash
curl http://localhost:8000/health

curl -X POST http://localhost:8000/scrape \
  -H 'Content-Type: application/json' \
  -d '{"url":"http://localhost:8000/fixtures/demo-job-posting.html"}'
```

## Run it locally

```bash
cd apps/worker
python -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
```

## Environment

| Variable              | Default                 | What it's for                                   |
| --------------------- | ----------------------- | ----------------------------------------------- |
| `WORKER_INTERNAL_URL` | `http://localhost:8000` | The worker's own URL (used by the API as well)  |
| `DATABASE_URL`        | _(empty)_               | Not used yet                                    |
| `CHROME_BIN`          | _(auto)_                | Chrome/Chromium binary for Selenium (in Docker) |

## Tests and lint

```bash
pytest
ruff check .
mypy app
```

The Selenium tests run only when Chrome/Chromium is installed; otherwise they are skipped.

## Docker

```bash
docker build -t jobpilot-worker .
docker run -p 8000:8000 jobpilot-worker
```

## Layout

```
app/
  main.py           the HTTP endpoints
  scrapers/         GenericScraper and job_page.py (reads one job posting)
  autofill/         form fillers (demo form, generic forms)
  services/         what each endpoint runs
  models/           request and response shapes
  fixtures/         sample HTML pages for tests
  selenium_driver.py
tests/
```
