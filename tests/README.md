# Tests

Run before every push: `node tests/run.js` and `node tests/filecheck.js`

Plays a fake game on 3 devices against a fake database: two devices editing different game info at once, plays from 3 devices, one device offline then back, and End game. Needs Playwright.

Before changing `tools/filmtrack`: `python tests/filmtrack.py` runs the game film job against a made-up database, storage and tracker.
