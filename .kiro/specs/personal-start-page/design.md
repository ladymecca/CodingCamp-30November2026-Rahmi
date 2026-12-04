# Design Document

## Overview

The Personal Start Page is a single-page dashboard composed of four independent components: Greeting, Focus Timer, To-Do List, and Quick Links. The design keeps each component self-contained inside one JavaScript file (`js/script.js`) using the module (IIFE) pattern, so each component owns its state, its DOM subtree, and its persistence. All persistence goes through a single storage helper so corrupted-data handling (Requirement 5.3) is defined in one place.

The overall architecture in one sentence: **a static `index.html` skeleton, one CSS file for presentation, and four IIFE modules coordinated only through a shared storage layer and the DOM.**

### Design Decisions and Rationale

| Decision | Rationale |
|---|---|
| IIFE modules in a single `script.js` | Requirement 6.1/6.3 mandates exactly one JS file; IIFEs give per-component private state without a bundler. |
| Pure logic separated from DOM code | The formatting, hour-classification, and timer state logic must be testable via property-based tests; DOM code stays thin around them. |
| Single `storage` helper wrapping `localStorage` | Centralizes the parse-or-default logic for Requirement 5.3, and makes persistence trivially mockable in tests. |
| Timer as a state machine, not raw `setInterval` bookkeeping | Start/Stop/Resume/Reset semantics (2.3–2.7) become pure transitions, easy to property-test. |
| Anchor-based Quick Link buttons | `<a href="..." target="_blank" rel="noopener">` gives "open in new tab" (4.2) natively, no `window.open` needed. |
| Full re-render of list DOM on change | For a personal dashboard's list sizes this is simpler and correct; avoids fine-grained DOM patching. |

## Architecture

The page has no build step and no network dependencies. `index.html` links `css/style.css` and loads `js/script.js` at the end of `<body>` with `defer`-free ordering (script at end of body), so DOM is ready when modules initialize.

```mermaid
flowchart TD
    subgraph Browser
        A[index.html] --> B[css/style.css]
        A --> C[js/script.js]
    end
    subgraph script.js IIFE modules
        C --> D[Greeting module]
        C --> E[Focus Timer module]
        C --> F[To-Do module]
        C --> G[Quick Links module]
        C --> H[Storage helper]
    end
    F --> H
    G --> H
    H --> LS[(localStorage)]
    D -. setInterval 1000ms .-> D
```

Module loading order inside `script.js`: shared utilities (formatters, storage) first, then the four feature modules. Each feature module exposes only what tests need on a `window.App` namespace for property-based testing of the pure functions (see Testing Strategy).

### DOM / Page Structure

`index.html` structure (one dashboard container, four landmark regions, each a `.card` giving the distinct visual boundary required by 7.5):

```html
<body>
  <main class="dashboard">
    <section id="greeting" class="card greeting" aria-label="Greeting">
      <h1 id="greeting-text">Good Morning</h1>
      <div id="clock" class="clock">00:00:00</div>
      <div id="date" class="date"></div>
    </section>

    <section id="timer" class="card timer" aria-label="Focus Timer">
      <h2>Focus Timer</h2>
      <div id="timer-display" class="timer-display">25:00</div>
      <div class="timer-controls">
        <button id="timer-start" class="btn btn-start">Start</button>
        <button id="timer-stop" class="btn btn-stop">Stop</button>
        <button id="timer-reset" class="btn btn-reset">Reset</button>
      </div>
    </section>

    <section id="todo" class="card todo" aria-label="To-Do List">
      <h2>To-Do</h2>
      <form id="todo-form" class="todo-form">
        <input id="todo-input" type="text" placeholder="Add a task..." aria-label="New task">
        <button type="submit" class="btn">Add</button>
      </form>
      <ul id="todo-list" class="todo-list" aria-live="polite"></ul>
    </section>

    <section id="links" class="card links" aria-label="Quick Links">
      <h2>Quick Links</h2>
      <form id="link-form" class="link-form">
        <input id="link-name" type="text" placeholder="Name" aria-label="Link name">
        <input id="link-url" type="url" placeholder="https://..." aria-label="Link URL">
        <button type="submit" class="btn">Add</button>
      </form>
      <div id="link-list" class="link-list" aria-live="polite"></div>
    </section>
  </main>
  <script src="js/script.js"></script>
</body>
```

Notes:
- The Greeting spans both grid columns (`.greeting { grid-column: 1 / -1; }` in the existing CSS), giving the visual hierarchy of 7.1.
- Timer, To-Do, and Links share the two-column grid; below 640px the grid collapses to one column (existing media query).

## Components and Interfaces

### Shared utilities (top of `script.js`)

```js
// Pure formatting helpers — primary PBT targets
function formatClock(date)      // -> "HH:MM:SS" 24-hour, zero-padded
function formatDate(date)       // -> "Monday, 5 January 2026"
function greetingForHour(hour) // 4-11 -> "Good Morning", 12-17 -> "Good Afternoon", else "Good Evening"
function formatTimer(seconds)  // 1500 -> "25:00", 0 -> "00:00" (MM:SS, zero-padded)
```

### Storage helper

```js
const storage = (() => {
  const read = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return fallback;   // wrong shape => absent
      return parsed;
    } catch { return fallback; }                     // corrupt JSON => absent (Req 5.3)
  };
  const write = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch { /* storage unavailable: keep running in-memory (Req 6.5) */ }
  };
  return { read, write, KEYS: { todos: 'psp.tasks', links: 'psp.links' } };
})();
```

- `read` treats `null`, unparseable JSON, or non-array results as absent (5.3).
- `write` silently degrades when Local Storage is unavailable (6.5).

### Greeting module

- `setInterval(update, 1000)` where `update()` reads `new Date()`, calls `formatClock`, `formatDate`, `greetingForHour`, and writes to `#clock`, `#date`, `#greeting-text`. This satisfies 1.1–1.6 (updates within 1 second of any change).
- The interval runs for the page's lifetime; no teardown needed.

### Focus Timer module

State machine with fields `{ status: 'idle' | 'running' | 'paused', remaining: 0..1500 }` and pure transition function:

```js
function timerTransition(state, action) {
  switch (action) {
    case 'START':  return state.status === 'running'
                     ? state
                     : { ...state, status: 'running' };           // resume from paused remaining
    case 'STOP':   return state.status === 'running'
                     ? { ...state, status: 'paused' }
                     : state;
    case 'RESET': return { status: 'idle', remaining: 1500 };
    case 'TICK':   // only fires while running
      return state.status === 'running'
        ? (state.remaining > 0
            ? { ...state, remaining: state.remaining - 1,
                status: state.remaining - 1 === 0 ? 'idle' : 'running' }  // auto-stop at 00:00
            : state)
        : state;
  }
}
```

Runtime wiring:
- One `setInterval(() => dispatch('TICK'), 1000)` created on first START and cleared on STOP, RESET, or auto-stop at zero. This guarantees exactly one interval and 1-second decrements (2.3).
- The display always renders `formatTimer(state.remaining)`, so 25:00 initial (2.1), MM:SS (2.2), pause at current remaining (2.4, 2.5), reset to 25:00 + stop (2.6), and stop at 00:00 (2.7) all fall out of the machine.
- No persistence: a reload re-enters the initial `{ status: 'idle', remaining: 1500 }` state (2.8).

### To-Do module

State: `tasks = [{ id: string, text: string, done: boolean }]`, loaded via `storage.read(KEYS.todos, [])` (3.7, 3.8).

Pure operations (PBT targets), each returning a new array:

```js
addTask(tasks, text)        // reject whitespace-only text (returns tasks unchanged);
                            // else append { id: uid(), text: text.trim(), done: false }
updateTask(tasks, id, text)  // edit: replace text, preserve done and position; whitespace-only rejected
toggleTask(tasks, id)       // flip done for matching id, all others untouched
deleteTask(tasks, id)       // remove matching id, all others preserved in order
```

Each operation is followed by `renderTasks(tasks)` (full `<li>` rebuild) and `storage.write(KEYS.todos, tasks)` (3.6). The `<li>` template:

```html
<li class="todo-item[ done]" data-id="...">
  <input type="checkbox" class="checkbox" [checked]>
  <span class="todo-text">…text…</span>
  <button class="icon-btn todo-edit">✏️</button>
  <button class="icon-btn todo-delete">🗑️</button>
</li>
```

- The `done` class applies the existing `line-through + muted` style (3.4 visual distinction).
- Edit flow (3.3): clicking ✏️ replaces `.todo-text` with a text input plus confirm/cancel; Enter or confirm calls `updateTask`. Toggling the checkbox calls `toggleTask`.

### Quick Links module

State: `links = [{ id: string, name: string, url: string }]`, loaded via `storage.read(KEYS.links, [])` (4.7, 4.8).

```js
addLink(links, name, url)   // reject whitespace-only name OR url; else append
removeLink(links, id)       // remove matching, preserve others
```

Rendering (4.1, 4.2): one anchor per link:

```html
<span class="link-item">
  <a href="{url}" target="_blank" rel="noopener noreferrer">{name}</a>
  <button class="link-remove" aria-label="Remove {name}">✕</button>
</span>
```

`target="_blank"` opens a new tab natively; `rel="noopener"` is a security default for untrusted URLs. Adding/removing re-renders and persists (4.5, 4.6). The form is always visible regardless of list contents (4.8).

### Event handling pattern

Each module attaches its listeners in an `init()` function, uses event delegation on the list container for per-item controls (fewer listeners, survives re-render), and never navigates. Form submits call `event.preventDefault()`, so 7.3 (no full page reload) holds.

## Data Models

Local Storage schemas (Requirement 5.1 — JSON strings):

**Key `psp.tasks`** — JSON array of Task objects:
```json
[
  { "id": "t-1735689600000-483", "text": "Finish assignment", "done": false }
]
```

**Key `psp.links`** — JSON array of Link objects:
```json
[
  { "id": "l-1735689601000-117", "name": "GitHub", "url": "https://github.com" }
]
```

Field rules:
- `id`: unique string, generated as `prefix-Date.now()-counter`, used as the stable key for edit/toggle/delete so text can change freely.
- `text` / `name` / `url`: stored trimmed; never whitespace-only (enforced by the add/update operations).
- `done`: boolean, default `false`.
- Unknown/extra fields in a parsed object are ignored on load; objects missing `text`/`url` or with non-boolean `done` cause the whole array to be treated as absent (conservative reading of 5.3 — one malformed entry means we cannot trust the list).

In-memory-only state: the timer's `{ status, remaining }` is never persisted.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

PBT applies to this feature's pure-logic layer: formatters, the greeting classifier, the timer state machine, task/link list operations, and storage (de)serialization. DOM/browser behavior is covered by example tests. After property reflection, redundant criteria were merged: 1.3–1.5 into one mapping property, 2.3–2.7 into one state-machine property, add/reject pairs into single validity properties, and 5.1 was dropped as subsumed by the round-trip properties.

### Property 1: Clock formatting

*For any* valid `Date`, `formatClock(date)` SHALL return a zero-padded `HH:MM:SS` string in 24-hour format whose hour, minute, and second equal the date's own components.

**Validates: Requirements 1.1**

### Property 2: Date formatting

*For any* valid `Date`, `formatDate(date)` SHALL return a string of the form "DayName, D MonthName YYYY" where each part matches the date's own components.

**Validates: Requirements 1.2**

### Property 3: Hour-to-greeting mapping

*For any* integer hour 0–23, `greetingForHour(hour)` SHALL return "Good Morning" for hours 4–11, "Good Afternoon" for hours 12–17, and "Good Evening" for hours 0–3 and 18–23.

**Validates: Requirements 1.3, 1.4, 1.5**

### Property 4: Timer formatting

*For any* integer seconds in 0–1500, `formatTimer(seconds)` SHALL return a zero-padded `MM:SS` string where `MM = floor(seconds / 60)` and `SS = seconds % 60`; in particular 1500 maps to "25:00" and 0 maps to "00:00".

**Validates: Requirements 2.1, 2.2**

### Property 5: Timer state machine model

*For any* timer state (with `remaining` in 0–1500) and any action sequence drawn from {START, STOP, RESET, TICK}, `timerTransition` SHALL produce the same state as a reference model that counts down only while running, pauses at the current remaining time on STOP, resumes from that time on START, resets to `idle/1500` on RESET, and never goes below 0 or continues past 00:00.

**Validates: Requirements 2.3, 2.4, 2.5, 2.6, 2.7**

### Property 6: Task addition validity

*For any* task list and any string, adding the string succeeds (length grows by exactly 1, new task has `done === false` and trimmed text) if and only if the string is not whitespace-only; for whitespace-only strings the list is returned unchanged.

**Validates: Requirements 3.1, 3.2**

### Property 7: Task mutation preservation

*For any* task list, any task in it, and any valid replacement text, `updateTask` SHALL change only that task's text (preserving `done` and position), `toggleTask` SHALL change only that task's `done` value, and `deleteTask` SHALL remove exactly that task (length decreases by 1, all others preserved in order).

**Validates: Requirements 3.3, 3.4, 3.5**

### Property 8: Task toggle round trip

*For any* task list and task in it, toggling the task's done status twice SHALL return a list equal to the original.

**Validates: Requirements 3.4**

### Property 9: Task list storage round trip

*For any* valid task list, serializing with `JSON.stringify`, writing, then reading back through the storage helper SHALL return a list equal to the original.

**Validates: Requirements 3.6, 3.7, 5.1**

### Property 10: Link addition and removal

*For any* link list, adding a link succeeds (length grows by 1) only when both name and URL are non-whitespace-only; otherwise the list is unchanged; and `removeLink` SHALL remove exactly the targeted link while preserving all others in order.

**Validates: Requirements 4.3, 4.4, 4.5**

### Property 11: Link list storage round trip

*For any* valid link list, writing then reading through the storage helper SHALL return a list equal to the original.

**Validates: Requirements 4.6, 4.7, 5.1**

### Property 12: Corrupted storage yields defaults

*For any* arbitrary string stored under a storage key (not valid JSON, or JSON of the wrong shape), reading SHALL return the empty default without throwing; and `JSON.parse` round-trip of the returned default SHALL equal the default.

**Validates: Requirements 5.3, 3.8, 4.8**

### Property 13: Link rendering fidelity

*For any* link list, rendering SHALL produce exactly one button per link whose label equals the link's name and whose `href` equals the link's URL with `target="_blank"`.

**Validates: Requirements 4.1, 4.2**

## Error Handling

| Situation | Handling | Requirement |
|---|---|---|
| Whitespace-only task text | `addTask` returns list unchanged; no DOM change; input keeps focus | 3.2 |
| Whitespace-only link name or URL | `addLink` returns list unchanged | 4.4 |
| Corrupt / invalid Local Storage JSON | `storage.read` returns fallback; app boots with empty lists | 5.3 |
| Local Storage unavailable (private mode, disabled) | `storage.write` catches the exception; app runs in-memory for the session | 6.5 |
| Malformed task/link objects in stored array | Treated as wrong shape → empty default | 5.3 |
| Timer at 00:00 | State machine auto-transitions to `idle`; interval cleared; display stays "00:00" | 2.7 |
| Page reload while timer running | No timer persistence; initial 25:00 state | 2.8 |
| XSS via task text or link URL | Text inserted via `textContent` (never `innerHTML` for user data); link URLs constrained by the `type="url"` form field and always rendered as `href` of an anchor, never as executable script | 7.3, 4.2 |

Security notes: user-provided strings are only ever rendered through `textContent` or as anchor `href`; no `eval`, no `innerHTML` with user data. `rel="noopener noreferrer"` on link anchors.

## Testing Strategy

**Dual approach.** Property-based tests cover the pure logic layer; example-based unit/integration tests cover DOM wiring and browser behaviors that PBT cannot.

**Property-based testing** (PBT library: [fast-check](https://github.com/dubzzz/fast-check) via CDN in a test harness, run with a headless test page or Node with `jsdom`; minimum 100 iterations per property):

- Each Property 1–13 above becomes exactly one property test targeting the corresponding pure function, tagged:
  `Feature: personal-start-page, Property {number}: {property text}`
- Generators: arbitrary dates, integers 0–1500, hour integers 0–23, whitespace-only strings, arbitrary strings, arbitrary link/task lists (built with fast-check `record` + array combinators), arbitrary raw storage strings.
- The pure functions (`formatClock`, `formatDate`, `greetingForHour`, `formatTimer`, `timerTransition`, task/link operations, storage read/write with a mock `localStorage`) are exposed on a `window.App` (or exported) namespace so tests can reach them without DOM involvement.

**Example-based unit/DOM tests** (jsdom or lightweight manual harness):

- Greeting interval updates the clock within 1 second (fake timers) — Req 1.6.
- Timer Start → Stop → Start resumes; Reset restores 25:00 (drive the buttons, assert display) — Req 2.3–2.6.
- Task add renders a visible `<li>`; toggle adds the `done` class and line-through styling — Req 3.1, 3.4.
- Edit flow: click edit, type new text, confirm, text updates — Req 3.3.
- Reload path: with no stored data, lists render empty and the link form is visible — Req 3.8, 4.8.
- Clicking a link anchor carries `target="_blank"` (mock `window.open`/assert attribute) — Req 4.2.
- Corrupt data in storage boots with empty lists — Req 5.3.

**Smoke/structural checks** (manual or scripted, single execution):

- `css/` contains exactly one CSS file, `js/` exactly one JS file — Req 6.1, 6.3.
- No framework imports, no network requests in sources — Req 6.2, 5.2, 7.4.
- Page opens and functions in Chrome, Firefox, Edge — Req 6.4 (manual integration).
- Font size ≥ 16px base, four cards visually distinct — Req 7.1, 7.2, 7.5 (manual/visual).

**Manual verification**: responsive single-column layout under 640px, overall visual hierarchy, cross-browser pass before delivery.

---

## Requirements Coverage Map

| Requirement | Design elements |
|---|---|
| 1.1–1.6 | Greeting module + `formatClock`/`formatDate`/`greetingForHour`, 1s interval |
| 2.1–2.8 | Timer state machine + `formatTimer`, unpersisted state |
| 3.1–3.8 | To-Do module operations, full re-render, storage write, storage read |
| 4.1–4.8 | Quick Links module, anchor rendering, storage read/write |
| 5.1–5.3 | Storage helper (JSON.stringify / parse-or-default) |
| 6.1–6.5 | File structure, IIFE vanilla JS, graceful storage degradation |
| 7.1–7.5 | Dashboard grid, existing style.css card/btn/typography system, `preventDefault`, no network resources |
