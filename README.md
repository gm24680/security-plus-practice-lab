# Security+ Practice Lab

Study SY0-701 topics in your browser. Pick a range of objectives, review acronym and vocabulary cards, and retry missed questions. A small Python server saves progress in SQLite on your machine.

![Practice dashboard showing the mixed quiz, optional PDF import and topic range controls](docs/practice.png)

## Run locally

Use Python 3.11 or newer and a modern browser. The server uses the Python standard library. No account or build step is required.

```sh
git clone https://github.com/gm24680/security-plus-practice-lab.git
cd security-plus-practice-lab
python3 lab.py
```

Open [the lab on localhost](http://127.0.0.1:8765/). On Windows, use `py lab.py`. Stop the server with Ctrl+C. If the port is busy, run `python3 lab.py --port 8766` and use that port in the browser.

## Try a study session

1. Start a 10-question **Mixed quiz**. Choose a topic that matches the description and check the explanation.
2. Open **Missed** to retry mistakes, or narrow the range under **Practice by topic**.
3. Review **Flashcards** and check **Progress** to decide what to revisit.

The 180 generated drills reuse topic descriptions with different answer choices across five domains and 28 objectives. They measure topic recognition. A high score alone does not establish exam readiness.

### Optional timed exams

Under **Exams**, choose your own licensed copy of Professor Messer’s SY0-701 Practice Exams v1.8 PDF. The importer depends on that edition’s layout. No exam PDF or imported answer key is distributed here. The built-in drills and flashcards work without a PDF.

## Where your data goes

This is a single-user app. Keep the server on loopback and use it on a trusted machine. Anyone with access to the running service can access the profile and imported PDF. Do not expose the port to the internet.

- The default database is `private/lab.sqlite3`. Backups under `private/backups/` can also contain the imported PDF.
- The browser keeps local state for pending changes. Check for **Synced** before switching tabs or devices.
- Keep exports, databases, backups and PDFs out of commits and issue reports. Use an empty profile for screenshots.

## How it works

| Component | Role |
| --- | --- |
| [Quiz engine](dist/engine.mjs) | Selects questions, shuffles choices and tracks attempts |
| [Browser sync](dist/sync.mjs) | Queues edits and handles stale revisions |
| [SQLite storage](storage.py) | Validates progress and checks revisions inside write transactions |
| [PDF importer](dist/messer-pdf.mjs) | Reads page content with the bundled PDF.js library |
| [Local server](lab.py) | Serves the UI and API and packages an explicit list of source files |

## Tests

Run the API and JavaScript tests from the repository root with Python and Node.js 20 or newer.

```sh
python3 -m unittest discover -s tests
node --test tests/*.test.mjs
```

The optional browser suite uses Playwright and a synthetic PDF. In a virtual environment, install Playwright, run `python -m playwright install chromium`, then run `python -m unittest discover -s tests -p browser.py`.

## Credits

Independent study project unaffiliated with CompTIA or Professor Messer. [PDF.js](https://github.com/mozilla/pdf.js) is distributed under its [Apache 2.0 license](dist/vendor/pdfjs/LICENSE).
