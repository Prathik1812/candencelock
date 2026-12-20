# CadenceLock (Lite)

Keystroke-rhythm authenticator in pure HTML, CSS and JS. Open `index.html`.

## Screenshots

**Enrolled (3 reps saved)**

![Enrolled (3 reps saved)](screenshots/1-enrolled.png)

**Live cadence bars while typing**

![Live cadence bars while typing](screenshots/2-typing-live-bars.png)

**Unlocked (93.4% similarity)**

![Unlocked (93.4% similarity)](screenshots/3-unlocked.png)

**Denied (wrong rhythm, 20.2%)**

![Denied (wrong rhythm, 20.2%)](screenshots/4-denied.png)

Live site: https://candencelock.vercel.app/

## How the similarity works
Per inter-key gap (`score()` in `script.js`): `max(0, 1 - |actual - expected| / expected)`. Similarity is the mean of all gaps × 100. The tolerance slider sets the pass threshold: `need = 100 - tolerance`. Normalized mode rescales actual gaps so their total equals the expected total before scoring.

## Q1: 5 letters, Backspace ×2, then Shift + letter
In the `keydown` listener on `#pw`: Backspace does `ts.pop()` once per press, so 3 timestamps remain. Shift alone has `e.key === "Shift"` (length > 1) and is ignored. The capital arrives as `"S"` (length 1) and pushes exactly one timestamp. `e.repeat` events are dropped. The `input` listener truncates `ts.length` to `pw.value.length` as a safety net (e.g. Ctrl+Backspace). Delete, arrows, Home/End and Ctrl+A/X/V are blocked so the caret can't desync the array.

## Q2: 200 ms expected, 300 ms typed
In `score()`: `err = |300-200|/200 = 0.5`, so that gap scores `1 - 0.5 = 0.5` (50%). The slider doesn't change this score. It only changes the pass threshold in `verify()` (`need = 100 - tolerance`; default 30 means ≥70% to unlock).
