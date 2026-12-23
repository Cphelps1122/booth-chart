# Browser tests

Each file drives real browser windows against a fake database and checks what a
coach would see. They are slower than `tests/run.js`, so they are run by hand
rather than on every change.

    node tests/ui/smt.js       # Simple mode: the defense step, and the catch-up prompt when the ball goes over
    node tests/ui/qlt.js       # Simple mode: Same as last play, and the one-tap looks from tonight
    node tests/ui/lk.js        # View-only accounts: nothing on any tab can be tapped or typed into
    node tests/ui/gst.js       # Call sheet: fit to the screen, full screen, and the per-device settings
    node tests/ui/tdt.js       # "Their defense": two devices on one game, in Fast and in Full
    node tests/ui/mk.js        # Mock game: the call sheet follows the same fit rules
    node tests/ui/mz.js       # Mock game data: full self scout + charted live, file-by-file sends, this week's call sheet
    node tests/ui/tc.js       # Text Coach: players pick the coach by name; Coaches box on Player Quizzes
    node tests/ui/qk.js       # Quiz upgrades: this week's plays + look, Learn it, speed round, Friday check, streaks, readiness
    node tests/ui/pz.js       # WR / TE pass quiz: line up, route, first read on every play; saves as a pass quiz; coach filter
    node tests/ui/qz.js       # Player quiz: a player saves an attempt with no account; the coach page lists and deletes it
    node tests/ui/pl.js        # Matchup Predictor: learning from past games, and the why-panel on Game Impact
    node tests/ui/hm.js        # Home screen: every coach page can be reached from home, on an iPad and a phone
    node tests/ui/fq.js        # Film quiz: coach builds one from Hudl clips + export, a player takes it on a phone (needs ffmpeg)
    node tests/ui/vn.js        # Game-day stadium: neutral site with the stadium typed on the schedule (map services stood in for)
    node tests/ui/mg.js        # Mock game: their Hudl games per opponent, and every mock game saved (coaches and shared-link players)
    node tests/ui/dw.js        # Mock game: this week's run/pass drawings (PDF and PowerPoint) run as drawn, defense where it's drawn
    node tests/ui/ow.js        # Mock game: any coach at the school can upload; View-only devices and shared links can't
    node tests/ui/cc.js        # Mock game coordinator modes: board view + route odds, matchup card, Matrix, Play Lab, Def Coord, AI vs AI, phone
    node tests/ui/th.js        # School colors: whole app in the school colors, Solutions-colors switch, invites with names + share, school link
    node tests/ui/dt.js        # Data page (login to log out), Report a problem, demo stays made-up, quiz names, admin on a phone
    node tests/ui/deep.js      # Deep pass: a whole game charted on the chart screen; every snap, score, drives, OC report, Stats and Hudl CSV checked (PHONE=1 too)
    node tests/ui/tr.js        # New Home (greeting, last game, tiles, section pages) and guided tours: first visit of every page, Tour this page, how to chart a play, refresher check-ins
    node tests/ui/ep.js        # EPA, win chance biggest swings and the game replay: every play, OC report, halftime, swings, replay controls, Settings
    node tests/ui/ft.js        # Fully tracked plays: add the file, every play opens with its own film, field, card and numbers (needs ffmpeg)
    node tests/ui/fm.js        # Game film for the full tracker: Wide + Tight (and End Zone when there is one) picked, paired and uploaded, carries on after a lost connection, tracked and blank plays (needs ffmpeg)
    node tests/ui/os.js        # Offseason: login fork, courses from the Football Library, our words, player codes, the player app, progress, code reset/turn off (PHONE=1 too)

Each prints `N passed, N failed` and exits non-zero on a failure.
Screenshots are written to `$SHOT_DIR` (a temp folder by default):

    SHOT_DIR=/tmp/shots/ node tests/ui/gst.js

`tdt.js` and `pl.js` each start their own copy of the fake database, so run one
at a time.

When a check fails, read the sentence it prints before assuming the app broke:
some of these pin down a default (which sheet view the call sheet opens in, for
instance), so changing a default on purpose means updating the expectation here.

The drawing files `dw.js` uses are made by `fixtures/make_drawings.py` (python-pptx and reportlab).
`node tests/sim.js` (no browser) checks that everything the Game Preview sim learns moves the forecast the right way.
