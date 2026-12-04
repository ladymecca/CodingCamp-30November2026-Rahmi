# Implementation Plan: Personal Start Page

## Overview

Build a single-page personal dashboard with vanilla HTML, CSS, and JavaScript. The implementation follows the design's architecture: a static `index.html` skeleton, one CSS file (`css/style.css`), and one JavaScript file (`js/script.js`) containing shared pure-logic utilities, a storage helper, and four IIFE feature modules (Greeting, Focus Timer, To-Do List, Quick Links). Pure logic is exposed on a `window.App` namespace for property-based testing. Each step builds on the previous one and ends with the modules wired together into the working dashboard.

## Tasks

- [x] 1. Create the HTML skeleton and CSS foundation
  - [x] 1.1 Build `index.html` page structure
    - Create `index.html` with the dashboard `<main class="dashboard">`, the four card sections (greeting with `#greeting-text`, `#clock`, `#date`; timer with `#timer-display`, Start/Stop/Reset buttons; to-do with form, input, and `#todo-list`; links with form, `#link-name`, `#link-url` inputs, and `#link-list`), each with an `aria-label` and the `.card` class for distinct visual boundaries
    - Link `css/style.css` and load `js/script.js` at the end of `<body>`
    - _Requirements: 6.1, 7.1, 7.5_
  - [x] 1.2 Style the dashboard in `css/style.css`
    - Ensure the file remains the only CSS file in `css/`; extend the existing card, button, and grid styles so the greeting spans both columns, the three other cards share a two-column grid, the layout collapses to one column under 640px, and body text uses a base font size of at least 16px
    - Add styles for the timer display, to-do items (including the `done` line-through/muted state), and link items
    - _Requirements: 6.3, 7.1, 7.2, 7.5_
  - [x] 1.3 Verify file structure constraints
    - Confirm `css/` contains exactly one CSS file and `js/` contains exactly one JavaScript file; confirm no framework or CDN references in `index.html` and `css/style.css`
    - _Requirements: 6.1, 6.2, 6.3, 7.4_

- [x] 2. Implement shared pure-logic utilities and the storage helper
  - [x] 2.1 Implement formatting and classification functions
    - In `js/script.js`, implement `formatClock(date)` (HH:MM:SS 24-hour zero-padded), `formatDate(date)` ("DayName, D MonthName YYYY"), `greetingForHour(hour)` (4–11 Morning, 12–17 Afternoon, else Evening), `formatTimer(seconds)` (MM:SS, 1500 → "25:00", 0 → "00:00"), and expose them on `window.App`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2_
  - [x] 2.2 Implement the timer state machine
    - Implement the pure `timerTransition(state, action)` function handling START/STOP/RESET/TICK with auto-stop at 00:00 and the initial `{ status: 'idle', remaining: 1500 }` state; expose it on `window.App`
    - _Requirements: 2.3, 2.4, 2.5, 2.6, 2.7_
  - [x] 2.3 Implement the storage helper
    - Implement `storage.read(key, fallback)` treating `null`, unparseable JSON, wrong-shape arrays, or malformed entries as absent (returning the fallback), and `storage.write(key, value)` that catches exceptions when Local Storage is unavailable; define keys `psp.tasks` and `psp.links`; expose on `window.App` for testing with a mock `localStorage`
    - _Requirements: 5.1, 5.2, 5.3, 6.5_
  - [ ]* 2.4 Write property tests for the pure utilities
    - **Property 1: Clock formatting** — for any valid `Date`, output is zero-padded HH:MM:SS matching the date's components. **Validates: Requirements 1.1**
    - **Property 2: Date formatting** — for any valid `Date`, output matches "DayName, D MonthName YYYY". **Validates: Requirements 1.2**
    - **Property 3: Hour-to-greeting mapping** — for any hour 0–23, correct greeting per time range. **Validates: Requirements 1.3, 1.4, 1.5**
    - **Property 4: Timer formatting** — for any seconds 0–1500, MM:SS with 1500 → "25:00" and 0 → "00:00". **Validates: Requirements 2.1, 2.2**
    - **Property 5: Timer state machine model** — for any state and action sequence, behavior matches the reference countdown model. **Validates: Requirements 2.3, 2.4, 2.5, 2.6, 2.7**
    - **Property 12: Corrupted storage yields defaults** — arbitrary stored strings return the empty default without throwing. **Validates: Requirements 5.3, 3.8, 4.8**
    - Run with fast-check (≥100 iterations per property) via a test harness page or Node with jsdom
    - _Requirements: 1.1–1.5, 2.1–2.7, 5.3_

- [x] 3. Implement the Greeting and Focus Timer modules
  - [x] 3.1 Implement the Greeting module
    - Wrap in an IIFE; run `setInterval` at 1000ms updating `#clock`, `#date`, and `#greeting-text` from `new Date()` using the shared formatters
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_
  - [x] 3.2 Implement the Focus Timer module
    - Wire Start/Stop/Reset buttons to the state machine; create a single `setInterval` dispatching TICK on first START and clear it on STOP, RESET, or auto-stop; always render `formatTimer(state.remaining)` into `#timer-display`; no persistence across reloads
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8_
  - [ ]* 3.3 Write DOM/unit tests for greeting and timer
    - With fake timers, assert the clock updates within 1 second (Req 1.6); drive Start → Stop → Start to verify resume, and Reset to verify 25:00 restoration (Req 2.3–2.6)
    - _Requirements: 1.6, 2.3, 2.4, 2.5, 2.6_

- [x] 4. Implement the To-Do List module
  - [x] 4.1 Implement pure task operations
    - Implement `addTask(tasks, text)` (rejects whitespace-only, appends `{ id: uid(), text, done: false }`), `updateTask`, `toggleTask`, `deleteTask` — each returning a new array; expose on `window.App`
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_
  - [x] 4.2 Implement To-Do DOM wiring and persistence
    - Load tasks via `storage.read(KEYS.todos, [])`; render the full `<ul>` from state (li with checkbox, text span, edit and delete buttons, `done` class for done tasks) using `textContent` only; use event delegation on `#todo-list`; implement the inline edit flow (click ✏️, input with confirm/cancel, Enter confirms); on every mutation re-render and `storage.write(KEYS.todos, tasks)`
    - _Requirements: 3.1, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_
  - [ ]* 4.3 Write property and unit tests for the to-do module
    - **Property 6: Task addition validity** — add succeeds iff text is not whitespace-only; length grows by 1 with `done === false` and trimmed text. **Validates: Requirements 3.1, 3.2**
    - **Property 7: Task mutation preservation** — update/toggle/delete change only the targeted task. **Validates: Requirements 3.3, 3.4, 3.5**
    - **Property 8: Task toggle round trip** — toggling twice returns the original list. **Validates: Requirements 3.4**
    - **Property 9: Task list storage round trip** — write then read returns an equal list. **Validates: Requirements 3.6, 3.7, 5.1**
    - Add DOM tests: add renders an `<li>`, toggle adds the `done` class, edit updates text, delete removes the item (Req 3.1, 3.3, 3.4, 3.5)
    - _Requirements: 3.1–3.8_

- [x] 5. Implement the Quick Links module
  - [x] 5.1 Implement pure link operations
    - Implement `addLink(links, name, url)` (rejects whitespace-only name or URL) and `removeLink(links, id)`; expose on `window.App`
    - _Requirements: 4.3, 4.4, 4.5_
  - [x] 5.2 Implement Quick Links DOM wiring and persistence
    - Load links via `storage.read(KEYS.links, [])`; render one anchor per link (`href`, `target="_blank"`, `rel="noopener noreferrer"`, label = name) plus a remove ✕ button in `#link-list`; keep the add form always visible; on add/remove re-render and `storage.write(KEYS.links, links)`; form submits call `preventDefault()`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8_
  - [ ]* 5.3 Write property and unit tests for the links module
    - **Property 10: Link addition and removal** — add succeeds iff both fields non-whitespace-only; remove removes exactly the target. **Validates: Requirements 4.3, 4.4, 4.5**
    - **Property 11: Link list storage round trip** — write then read returns an equal list. **Validates: Requirements 4.6, 4.7, 5.1**
    - **Property 13: Link rendering fidelity** — one anchor per link with label = name and `href` = url, `target="_blank"`. **Validates: Requirements 4.1, 4.2**
    - Add a DOM test: with no stored data the list is empty and the form is visible (Req 4.8)
    - _Requirements: 4.1–4.8_

- [x] 6. Checkpoint - Integration and full verification
  - [x] 6.1 Wire all modules together and verify integration
    - Ensure module initialization order (utilities → storage → greeting → timer → todo → links) in `js/script.js`; add `init()` calls on DOM load; confirm every interaction updates the display without a full page reload
    - _Requirements: 6.1, 6.2, 7.3_
  - [ ]* 6.2 Write integration tests for persistence and reload behavior
    - Simulate reload with stored data: tasks and links restore with done statuses (Req 3.7, 4.7); with corrupt stored data, lists boot empty without crashing (Req 5.3); confirm timer state is not persisted (Req 2.8)
    - _Requirements: 2.8, 3.7, 4.7, 5.3_
  - [x] 6.3 Run structural smoke checks
    - Script or manually verify: exactly one CSS file in `css/`, exactly one JS file in `js/`, no framework imports, no network requests in the sources, no blocking external resources on load
    - _Requirements: 5.2, 6.1, 6.2, 6.3, 7.4_
  - [x] 6.4 Manual browser verification checklist
    - Open the page directly in Chrome, Firefox, and Edge; verify the four cards render distinctly, the clock ticks every second, the timer counts down/pauses/resets, tasks and links persist across reload, the layout collapses to one column under 640px, and body text is at least 16px
    - _Requirements: 1.6, 2.3, 2.4, 2.5, 2.6, 3.7, 4.7, 6.4, 7.1, 7.2, 7.5_

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP, though the property tests are the primary validation of the pure-logic layer
- Each task references specific acceptance criteria for traceability to requirements.md
- Checkpoint 6 includes both automated integration checks and the manual cross-browser pass
- All code goes in the fixed structure: `index.html`, `css/style.css`, `js/script.js`
- Pure functions must be exposed on `window.App` so property tests can target them without DOM involvement

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3"] },
    { "id": 3, "tasks": ["2.1", "2.2", "2.3"] },
    { "id": 4, "tasks": ["2.4"] },
    { "id": 5, "tasks": ["3.1", "3.2"] },
    { "id": 6, "tasks": ["3.3"] },
    { "id": 7, "tasks": ["4.1"] },
    { "id": 8, "tasks": ["4.2"] },
    { "id": 9, "tasks": ["4.3"] },
    { "id": 10, "tasks": ["5.1"] },
    { "id": 11, "tasks": ["5.2"] },
    { "id": 12, "tasks": ["5.3"] },
    { "id": 13, "tasks": ["6.1"] },
    { "id": 14, "tasks": ["6.2", "6.3"] },
    { "id": 15, "tasks": ["6.4"] }
  ]
}
```
