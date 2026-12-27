# Water quality crew

A study website for Science Olympiad Division B Water Quality (2027: marine and estuary): daily tasks, lessons, the 23 reef organisms, flash cards, practice tests and key dates. It shares its design with [scioly-ap](https://github.com/shkun/scioly-ap).

## Add content

Edit the files in `site/data`, then run `npm test`.

| File | Holds |
| --- | --- |
| `settings.json` | Nicknames, key dates, test list and the two Google script addresses. The entries in `kids` must match `KIDS` in both Google scripts |
| `plan.json` | Daily tasks, then weekly themes |
| `lessons.json` | Study guide lessons |
| `full/ID.json` | Full chapters. The lesson also needs `"full"` with the same minutes |
| `reef.json` | The 23 reef organisms. Each is drawn in `site/js/reef.js` |
| `cards.json` | Flash card decks |
| `coverage.json` | Contest topics, and where the site covers each one |
| `tests/N.json` | Practice test questions, without answers |
| `sample.json` | Made-up numbers for previewing the parent page; used only when `sample` is true in settings |

Progress is saved in a private Google Sheet through `backend/Code.gs`. See `backend/SETUP.md`. Until `api` and `testsApi` are filled in, progress stays on each device and tests can't be taken online.

Card, lesson and organism ids must never change or be reused, because saved progress points to them. Add new cards to the end of a deck.

**Never commit answer keys.** This repository is public, and old versions stay visible. Keys belong in the private Google Sheet.

## Run it

- `npm start` opens the site at http://localhost:8000
- `npm run test:quick` checks logic and content, with nothing to install
- `npm test` also opens the site in a real browser (run `npm install` and `npx playwright install chromium` once)

Changes to `main` go live only if every test passes. In the repository settings, set Pages to deploy from GitHub Actions.
