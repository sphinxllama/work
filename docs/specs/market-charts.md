# Market Charts: TradingView pictures of ES1!, NQ1! and RTY1!

Status: implemented in the working tree, not yet committed.

## Problem Statement

Students, instructors and admins have no way to see the current state of the main US index futures inside Cadence. The course owner already keeps a TradingView layout with the right indicators, drawings and real-time data, but only they can see it. Sharing it today means taking screenshots by hand and sending them around, with nothing to tell people how old a picture is.

## Solution

A "Market Charts" page in the sidebar for every logged-in user. It shows pictures of the owner's TradingView layout for ES1!, NQ1! and RTY1!, each with the daily, 15-minute and weekly charts. The newest set is on top, the previous set is below, and each set carries its capture time.

An instructor or admin presses **Capture charts** to take a new set. The capture runs in the background through the owner's signed-in Chrome, and the new pictures appear when it finishes. If anything goes wrong, the old pictures stay and the page says why.

## User Stories

### Viewing

1. As a student, I want a Market Charts item in the sidebar, so that I can find the charts without being sent a link.
2. As an instructor, I want the same sidebar item, so that I can refer to the charts while teaching.
3. As an admin, I want the same sidebar item, so that I can check what everyone else sees.
4. As a student, I want to see ES1!, NQ1! and RTY1! on one page, so that I can compare the three indices.
5. As a student, I want each picture labelled with its symbol and full name, so that I know which future I'm looking at.
6. As a student, I want each picture to show the daily, 15-minute and weekly charts, so that I can see the short-term move in its longer-term context.
7. As a student, I want the charts always in the same order, so that I can scan the page quickly.
8. As a student, I want the newest set at the top, so that I see the current picture first.
9. As a student, I want the previous set below it, so that I can see what changed.
10. As a student, I want the capture date and time on each set, so that I don't mistake an old chart for a current one.
11. As a student, I want capture times in Berlin time and labelled as such, so that the time is unambiguous.
12. As a student, I want the pictures large enough to read the prices and indicator labels, so that they are useful without opening TradingView.
13. As a student, I want a clear message when there are no pictures yet, so that I don't think the page is broken.
14. As a user of a screen reader, I want each picture described by symbol, timeframes and capture time, so that I know what it shows.

### Capturing

15. As an instructor, I want a button that captures all three charts, so that I can update the page without taking screenshots myself.
16. As an admin, I want the same button, so that I can update the page when no instructor is around.
17. As an instructor, I want the empty page to tell me to capture the charts, so that I know what to do first.
18. As an instructor, I want the button disabled and showing "Capturing…" during a capture, so that I know it's working.
19. As an instructor, I want the new pictures to appear when the capture finishes, so that I don't have to reload the page.
20. As an instructor, I want to leave or reload the page during a capture, so that I'm not stuck waiting for it.
21. As an admin, I want to see that an instructor's capture is already running, so that I don't start another.
22. As the course owner, I want only one capture at a time, so that two runs don't compete for my browser.

### Failures

23. As an instructor, I want to be told why a capture failed, so that I can fix the cause and try again.
24. As a student, I want the last good pictures to stay after a failed capture, so that the page remains useful.
25. As a student, I want never to see a set with a missing chart, so that I'm not comparing pictures from different times.
26. As an instructor, I want an earlier error to disappear once a new capture starts, so that I don't act on an outdated message.
27. As an instructor, I want a stuck capture to end by itself, so that the button becomes usable again.

### Access and safety

28. As the course owner, I want logged-out visitors kept away from the page and the pictures, so that my charts stay within the platform.
29. As the course owner, I want students unable to start a capture, so that they can't control my browser or spend my Claude usage.
30. As the course owner, I want my watchlist, toolbars and account icon left out of the pictures, so that I don't share private account details.
31. As the course owner, I want the TradingView logo kept in the pictures, so that the source is credited.
32. As the course owner, I want captures to use a copy of my layout, so that my own GREEN layout is never changed.
33. As the course owner, I want the capture limited to browser tools, so that it can't run commands or change files on my Mac.
34. As the course owner, I want only genuine new screenshots accepted, so that no other file from my Mac can end up on the page.
35. As the course owner, I want the pictures kept out of git, so that they aren't published with the code.

## Implementation Decisions

**Capture**

- The web app can't reach TradingView or use browser tools itself. It starts the Claude command-line tool in non-interactive mode, which drives the owner's signed-in Chrome.
- Real-time data comes from the owner's TradingView account in Chrome. No TradingView connector was available to Claude Code.
- Captures open a copy of the GREEN layout named "Test AI". All panes of the layout share one symbol, and the layout autosaves, so switching symbols in GREEN itself would overwrite it.
- The symbol is chosen through the page address, never by clicking or typing in TradingView.
- Each picture is Chrome's own zoomed capture of the chart area. This crops the picture and gives a higher resolution than a full screenshot.
- Claude gets only the browser tools it needs, plus the tool that loads them. Anything else is refused without a prompt.
- Claude returns a structured answer: success with one saved picture location per symbol, or failure with a one-sentence reason.
- A capture is stopped after five minutes.

**Trust**

- Claude's answer is treated as untrusted input. A picture is accepted only if it is a PNG, sits in Chrome's temporary screenshot folder and was created after the capture started.
- Two identical pictures fail the capture, because one symbol must have been captured twice.
- The app can't verify that a picture shows the right symbol. It relies on Claude checking the symbol, layout name and loaded candles before saving.

**Storage**

- Pictures are stored as files in a git-ignored project folder, one folder per set, named by UTC capture time. There is no database table, schema change or migration.
- A set is written to a hidden folder and renamed into place once complete, so a visible set always holds all three pictures.
- Every set is kept on disk. The page shows the latest two.

**Service and routes**

- One market chart service owns capturing, storage and reading. It offers: start a capture, get the capture status, list the latest sets, and read one picture.
- Starting a capture returns immediately and reports whether one was already running.
- Capture status (running, last error) is held in the server's memory. A server restart clears it, and the saved pictures are unaffected.
- The page checks for progress every three seconds while a capture runs.
- Pictures are served through their own route rather than from the public folder, so each request is checked for a logged-in user.

**Access**

| Action             | Logged out | Student | Instructor | Admin |
| ------------------ | ---------- | ------- | ---------- | ----- |
| View page/pictures | 401        | yes     | yes        | yes   |
| Start a capture    | 401        | 403     | yes        | yes   |
| See failure reason | –          | no      | yes        | yes   |

The page load, the capture action and the picture route each carry their own guard.

## Testing Decisions

- A good test here checks what a caller can observe: which sets exist, what a picture contains, whether a capture is running and which error is reported. It doesn't check the prompt wording or the command's arguments.
- There is one seam: the public functions of the market chart service. The Claude process is replaced with a fake that returns a chosen answer, and the project folder is a temporary one. Everything between, including file checks and storage, runs for real.
- Covered at that seam:
  - no sets before the first capture
  - a successful capture saved as one set
  - newest first, up to the limit, ignoring unfinished sets
  - a second capture refused while one is running
  - nothing saved when a symbol is missing, Claude reports failure, two pictures match, a picture is too old, a file isn't a PNG, or a file is outside Chrome's folder
  - an earlier error cleared by a later success
  - unknown or malformed set names finding nothing
- Prior art: the existing service tests, which replace one outside dependency and exercise the service's public functions. Those use an in-memory database; this feature has none.
- Route guards are checked by hand with a request per role, because the codebase has no route tests.
- A real capture is checked by hand, because it needs the owner's Chrome and TradingView login.

## Out of Scope

- Automatic captures at 16:00, 18:00 and 20:00. This was the original request and was deliberately dropped in favour of the button.
- Waking the Mac, or changing its sleep settings.
- Browsing sets older than the previous one, and deleting old sets.
- Other symbols, timeframes or layouts, and choosing them on the page.
- Live or interactive charts.
- Copying later changes from GREEN to "Test AI".
- Running anywhere other than the owner's Mac, or for real students. That would first need a check of TradingView's terms on automated capture and the exchange's rules on redistributing data.

## Further Notes

- **Requirements:** the Mac is awake, Chrome is open with the Claude extension and logged in to TradingView, and the Claude command-line tool is installed and logged in.
- **Setting:** `MARKET_CHARTS_LAYOUT_URL` in the git-ignored `.env` file holds the address of the "Test AI" layout. It is kept out of the code because the repo is public. `npm run dev` reads the file; restart it after a change.
- **Dependency:** renaming or deleting "Test AI" breaks capturing.
- **Time and cost:** two unattended captures took 51 and 79 seconds. The one measured used about $0.18 of Claude usage.
- **Visible extras:** the owner's drawings on each symbol, and a mouse pointer, appear in the pictures.
- **Verified:** one full capture through the page's own request, plus access per role. Pressing the button in a browser and watching the page refresh itself has not been checked yet.
