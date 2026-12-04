/* Personal Start Page — js/script.js
 * Vanilla JavaScript, no frameworks, single-file per design.
 * Structure: shared namespace → storage helper → (other utilities / feature modules)
 */

// Shared namespace for pure-logic testing (Property 9, 11, 12 etc. run against window.App)
window.App = window.App || {};

/* ---------------------------------------------------------------------------
 * Storage helper (Requirements 5.1, 5.2, 5.3, 6.5)
 *
 * - read(key, fallback): treat null, unparseable JSON, non-array data, or
 *   malformed entries (missing required fields / wrong types) as absent and
 *   return the fallback. Never throws.
 * - write(key, value): persists as a JSON string; silently degrades when
 *   Local Storage is unavailable (private mode, disabled, quota errors).
 * - Works with the browser's localStorage or a mock injected for tests
 *   (read/write reference the global `localStorage` lazily, so tests can
 *   replace window.localStorage before calling).
 * ------------------------------------------------------------------------- */

const isNonEmptyString = (v) =>
  typeof v === 'string' && v.trim() !== '';

// A stored array is trustworthy only if every entry has the required shape.
// Tasks need { id: string, text: non-empty string, done: boolean }.
const isValidTaskEntry = (entry) =>
  entry !== null &&
  typeof entry === 'object' &&
  !Array.isArray(entry) &&
  isNonEmptyString(entry.id) &&
  isNonEmptyString(entry.text) &&
  typeof entry.done === 'boolean';

// Links need { id: string, name: non-empty string, url: non-empty string }.
const isValidLinkEntry = (entry) =>
  entry !== null &&
  typeof entry === 'object' &&
  !Array.isArray(entry) &&
  isNonEmptyString(entry.id) &&
  isNonEmptyString(entry.name) &&
  isNonEmptyString(entry.url);

const storage = (() => {
  const KEYS = {
    tasks: 'psp.tasks',
    todos: 'psp.tasks', // alias used by task 4.2 (KEYS.todos)
    links: 'psp.links',
  };

  const getStore = () =>
    typeof localStorage !== 'undefined' ? localStorage : null;

  const read = (key, fallback) => {
    let raw;
    try {
      const store = getStore();
      raw = store ? store.getItem(key) : null;
    } catch {
      return fallback; // storage access itself failed (unavailable)
    }
    if (raw === null || typeof raw !== 'string') return fallback;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return fallback; // corrupted JSON (Req 5.3)
    }
    if (!Array.isArray(parsed)) return fallback; // wrong shape (Req 5.3)
    // Validate every entry; one malformed entry means the list is untrusted.
    const isValid =
      key === KEYS.tasks
        ? parsed.every(isValidTaskEntry)
        : key === KEYS.links
          ? parsed.every(isValidLinkEntry)
          : true; // unknown key: return the parsed array as-is
    if (!isValid) return fallback; // malformed entries (Req 5.3)
    return parsed;
  };

  const write = (key, value) => {
    try {
      const store = getStore();
      if (store) store.setItem(key, JSON.stringify(value));
    } catch {
      // Local Storage unavailable (private mode, disabled, quota):
      // degrade gracefully, keep running in-memory (Req 6.5).
    }
  };

  return { read, write, KEYS, isValidTaskEntry, isValidLinkEntry };
})();

// Expose for property-based testing (works with a mock localStorage).
window.App.storage = storage;
window.App.STORAGE_KEYS = storage.KEYS;

/* ---------------------------------------------------------------------------
 * Shared pure-logic formatting and classification functions
 * (Requirements 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2 — Task 2.1)
 * ------------------------------------------------------------------------- */

const DAYS = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday',
  'Thursday', 'Friday', 'Saturday',
];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const pad2 = (n) => String(n).padStart(2, '0');

// "HH:MM:SS", 24-hour, zero-padded (Requirement 1.1)
const formatClock = (date) =>
  pad2(date.getHours()) + ':' +
  pad2(date.getMinutes()) + ':' +
  pad2(date.getSeconds());

// "DayName, D MonthName YYYY", e.g. "Monday, 5 January 2026" (Requirement 1.2)
const formatDate = (date) =>
  DAYS[date.getDay()] + ', ' +
  date.getDate() + ' ' +
  MONTHS[date.getMonth()] + ' ' +
  date.getFullYear();

// 4–11 -> "Good Morning, My Dear", 12–17 -> "Good Afternoon, My Dear", else "Good Evening, My Dear"
// (Requirements 1.3, 1.4, 1.5)
const greetingForHour = (hour) => {
  if (hour >= 4 && hour <= 11) return 'Good Morning, My Dear';
  if (hour >= 12 && hour <= 17) return 'Good Afternoon, My Dear';
  return 'Good Evening, My Dear';
};

// "MM:SS", zero-padded; 1500 -> "25:00", 0 -> "00:00" (Requirements 2.1, 2.2)
const formatTimer = (seconds) => {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
};

// Expose for property-based testing without a DOM.
Object.assign(window.App, {
  formatClock,
  formatDate,
  greetingForHour,
  formatTimer,
});

// Node/require support for running the pure functions under test runners.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { window, App: window.App };
}
/* ---------------------------------------------------------------------------
 * Focus Timer — pure state machine (Requirements 2.3, 2.4, 2.5, 2.6, 2.7)
 *
 * State shape: { status: 'idle' | 'running' | 'paused', remaining: 0..1500 }
 * Initial:     { status: 'idle', remaining: 1500 }  (25:00, Req 2.1)
 *
 * START  idle/paused -> running, resumes from the paused remaining (Req 2.5)
 * STOP   running     -> paused at the current remaining (Req 2.4)
 * RESET  any         -> idle / 1500, stops any countdown (Req 2.6)
 * TICK   running     -> remaining - 1; auto-stops (idle) at 00:00 (Req 2.3, 2.7)
 * Pure: no DOM, no timers, no side effects.
 * ------------------------------------------------------------------------- */

const TIMER_INITIAL_REMAINING = 1500;

function initialTimerState() {
  return { status: 'idle', remaining: TIMER_INITIAL_REMAINING };
}

function timerTransition(state, action) {
  switch (action) {
    case 'START':
      if (state.status === 'running') return state; // already running: no-op
      if (state.remaining <= 0) return { status: 'idle', remaining: 0 }; // finished: cannot restart
      return { status: 'running', remaining: state.remaining }; // resume (Req 2.5)

    case 'STOP':
      if (state.status === 'running') {
        return { status: 'paused', remaining: state.remaining }; // pause (Req 2.4)
      }
      return state; // not running: no-op

    case 'RESET':
      return initialTimerState(); // back to 25:00, stopped (Req 2.6)

    case 'TICK':
      if (state.status !== 'running') return state; // only ticks fire while running
      if (state.remaining <= 0) return { status: 'idle', remaining: 0 };
      const next = state.remaining - 1;
      // Auto-stop at 00:00 (Req 2.7)
      return { status: next === 0 ? 'idle' : 'running', remaining: next };

    default:
      return state; // unknown action: state unchanged
  }
}

// Expose for property-based testing (Property 5) and the timer module (3.2).
window.App.TIMER_INITIAL_REMAINING = TIMER_INITIAL_REMAINING;
window.App.initialTimerState = initialTimerState;
window.App.timerTransition = timerTransition;

/* ---------------------------------------------------------------------------
 * Greeting module (Requirements 1.1–1.6, Task 3.1)
 *
 * - Renders the clock ("HH:MM:SS"), the date ("DayName, D MonthName YYYY")
 *   and the greeting ("Good Morning, My Dear" / "Good Afternoon, My Dear" / "Good Evening, My Dear")
 *   into #clock, #date and #greeting-text.
 * - Renders immediately on load (first paint without waiting a second),
 *   then keeps the clock ticking every 1000ms (Requirement 1.6).
 * - Initialized on DOM ready. Greeting state is not persisted.
 * ------------------------------------------------------------------------- */

const Greeting = (() => {
  const refs = {
    clock: null,
    date: null,
    greetingText: null,
  };

  const cacheElements = () => {
    refs.clock = document.getElementById('clock');
    refs.date = document.getElementById('date');
    refs.greetingText = document.getElementById('greeting-text');
  };

  // Single render pass driven by the shared formatters (Task 2.1).
  const render = (now) => {
    const date = now instanceof Date ? now : new Date();
    if (refs.clock) refs.clock.textContent = formatClock(date); // Req 1.1
    if (refs.date) refs.date.textContent = formatDate(date); // Req 1.2
    if (refs.greetingText) {
      refs.greetingText.textContent = greetingForHour(date.getHours()); // Req 1.3–1.5
    }
  };

  const start = () => {
    render(new Date()); // immediate first paint, no 1s delay
    setInterval(() => render(new Date()), 1000); // tick every second (Req 1.6)
  };

  // Called by the shared DOM-load bootstrap (Task 6.1); DOM is guaranteed ready.
  const init = () => {
    cacheElements();
    start();
  };

  return { init, render };
})();

// Expose for potential testing / manual re-render.
window.App.Greeting = Greeting;
/* ---------------------------------------------------------------------------
 * Module wiring — Task 6.1 (Requirements 6.1, 6.2, 7.3)
 *
 * Initialization order: utilities → storage → greeting → timer → todo →
 * links. The shared utilities and the storage helper are defined above in
 * that order; the four feature modules are initialized here on DOM load
 * (script.js sits at the end of <body>, so the DOM is already parsed, but
 * DOMContentLoaded is still handled for robustness). Every interaction
 * updates the display in place — no full page reload anywhere.
 * ------------------------------------------------------------------------- */

/* ---------------------------------------------------------------------------
 * Focus Timer — DOM module (Task 3.2, Requirements 2.1–2.8)
 *
 * Wires the Start/Stop/Reset buttons to the pure timerTransition machine.
 * - One setInterval (1000ms) dispatching TICK, started on the first START
 *   and cleared on STOP, RESET, or auto-stop at 00:00.
 * - Timer state is memory-only: nothing is persisted (Req 2.8).
 * - Wrapped in an IIFE; initializes on DOM ready.
 * ------------------------------------------------------------------------- */

const FocusTimer = (() => {
  let state = window.App.initialTimerState();
  let intervalId = null; // single interval, guarded against duplicates

  const displayEl = () => document.getElementById('timer-display');
  const startBtn = () => document.getElementById('timer-start');
  const stopBtn = () => document.getElementById('timer-stop');
  const resetBtn = () => document.getElementById('timer-reset');

  const render = () => {
    const el = displayEl();
    if (el) el.textContent = window.App.formatTimer(state.remaining);
  };

  const clearTick = () => {
    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
  };

  const ensureTick = () => {
    if (intervalId === null) {
      intervalId = setInterval(() => {
        state = window.App.timerTransition(state, 'TICK');
        render();
        if (state.status === 'idle') clearTick(); // auto-stop at 00:00 (Req 2.7)
      }, 1000);
    }
  };

  const dispatch = (action) => {
    state = window.App.timerTransition(state, action);
    if (action === 'START' && state.status === 'running') ensureTick();
    if (state.status !== 'running') clearTick();
    render();
  };

  const init = () => {
    const start = startBtn();
    const stop = stopBtn();
    const reset = resetBtn();
    if (start) start.addEventListener('click', () => dispatch('START'));
    if (stop) stop.addEventListener('click', () => dispatch('STOP'));
    if (reset) reset.addEventListener('click', () => dispatch('RESET'));
    render(); // show initial 25:00 (Req 2.1)
  };

  return { init, dispatch, render, state: () => state };
})();

window.App.FocusTimer = FocusTimer;
/* ---------------------------------------------------------------------------
 * To-Do List — pure task operations (Task 4.1, Requirements 3.1–3.5)
 *
 * addTask(tasks, text)   — rejects whitespace-only text (Req 3.2), appends
 *                           { id, text: trimmed, done: false } (Req 3.1)
 * updateTask(tasks, id, text) — replaces the target's text (trimmed,
 *                           rejected when whitespace-only) (Req 3.3)
 * toggleTask(tasks, id)  — flips the target's done flag (Req 3.4)
 * deleteTask(tasks, id)   — removes the target (Req 3.5)
 * All are pure: they return a NEW array and never mutate the input.
 * ------------------------------------------------------------------------- */

let uidCounter = 0;
const uid = () =>
  't' + Date.now().toString(36) + '-' + (++uidCounter).toString(36) +
  '-' + Math.random().toString(36).slice(2, 8);

const addTask = (tasks, text) => {
  if (!isNonEmptyString(text)) return tasks; // whitespace-only rejected (Req 3.2)
  const trimmed = text.trim();
  return tasks.concat([{ id: uid(), text: trimmed, done: false }]); // Req 3.1
};

const updateTask = (tasks, id, text) => {
  if (!isNonEmptyString(text)) return tasks; // empty edit is a no-op
  const trimmed = text.trim();
  return tasks.map((t) => (t.id === id ? { ...t, text: trimmed } : t));
};

const toggleTask = (tasks, id) =>
  tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));

const deleteTask = (tasks, id) => tasks.filter((t) => t.id !== id);

Object.assign(window.App, { addTask, updateTask, toggleTask, deleteTask });

/* ---------------------------------------------------------------------------
 * To-Do List — DOM module and persistence (Task 4.2, Req 3.1–3.8)
 *
 * - Loads tasks from storage.read(KEYS.todos, []) (Req 3.6).
 * - Renders the full <ul> from state on every mutation: each li holds a
 *   checkbox, a text span, an edit (✏️) and a delete (🗑️) button, plus the
 *   `done` class for completed tasks. All user data is inserted via
 *   textContent only — no innerHTML for user data.
 * - One event-delegation listener on #todo-list handles toggle / edit /
 *   delete; the add form submits via preventDefault.
 * - Inline edit flow: clicking ✏️ swaps the text span for an input with
 *   confirm (✓) and cancel (✕) buttons; Enter confirms, Escape cancels.
 * - Every mutation re-renders and calls storage.write(KEYS.todos, tasks)
 *   (Req 3.7). Corrupt stored data boots empty via the storage helper
 *   (Req 3.8).
 * ------------------------------------------------------------------------- */

const TodoModule = (() => {
  const KEYS = window.App.STORAGE_KEYS;
  let tasks = []; // current state (loaded in init)
  let editingId = null; // id of the task being inline-edited, if any

  const listEl = () => document.getElementById('todo-list');
  const formEl = () => document.getElementById('todo-form');
  const inputEl = () => document.getElementById('todo-input');

  const persist = () => storage.write(KEYS.todos, tasks); // Req 3.7

  // Build a single <li> for one task; textContent only for user data.
  const buildItem = (task) => {
    const li = document.createElement('li');
    li.dataset.id = task.id;
    if (task.done) li.classList.add('done'); // Req 3.3 done state

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = task.done;
    checkbox.className = 'todo-toggle';
    checkbox.setAttribute('aria-label', 'Toggle task');

    const span = document.createElement('span');
    span.className = 'todo-text';
    span.textContent = task.text; // safe insertion
    span.title = 'Double-click to edit';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn-icon todo-edit';
    editBtn.textContent = '✏️';
    editBtn.setAttribute('aria-label', 'Edit task');

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'btn-icon todo-delete';
    deleteBtn.textContent = '🗑️';
    deleteBtn.setAttribute('aria-label', 'Delete task');

    li.append(checkbox, span, editBtn, deleteBtn);
    return li;
  };

  // Build the editing variant of an <li>: input + confirm/cancel buttons.
  const buildEditingItem = (task) => {
    const li = document.createElement('li');
    li.dataset.id = task.id;
    li.classList.add('editing');

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'todo-edit-input';
    input.value = task.text; // value assignment, not markup
    input.setAttribute('aria-label', 'Edit task text');

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'btn-icon todo-edit-confirm';
    confirmBtn.textContent = '✓';
    confirmBtn.setAttribute('aria-label', 'Confirm edit');

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn-icon todo-edit-cancel';
    cancelBtn.textContent = '✕';
    cancelBtn.setAttribute('aria-label', 'Cancel edit');

    li.append(input, confirmBtn, cancelBtn);
    return li;
  };

  // Full re-render of the <ul> from state (Req 3.6).
  const render = () => {
    const ul = listEl();
    if (!ul) return;
    ul.textContent = ''; // clear
    tasks.forEach((task) => {
      ul.append(
        editingId === task.id ? buildEditingItem(task) : buildItem(task)
      );
    });
    const editInput = ul.querySelector('.todo-edit-input');
    if (editInput) {
      editInput.focus();
      editInput.select();
    }
  };

  // Every mutation: update state, persist, re-render (Req 3.7).
  const commit = (nextTasks) => {
    tasks = nextTasks;
    persist();
    render();
  };

  const confirmEdit = (id, value) => {
    const next = window.App.updateTask(tasks, id, value);
    editingId = null;
    if (next === tasks) {
      // Empty/whitespace edit: cancel instead of clearing the text.
      render();
      return;
    }
    commit(next); // Req 3.3
  };

  const startEdit = (id) => {
    editingId = id;
    render();
  };

  const cancelEdit = () => {
    editingId = null;
    render();
  };

  // Event delegation for clicks and edits on #todo-list.
  const onListClick = (event) => {
    const li = event.target.closest('li');
    if (!li) return;
    const id = li.dataset.id;
    const t = event.target;

    if (t.classList.contains('todo-toggle')) {
      commit(window.App.toggleTask(tasks, id)); // Req 3.4
      return;
    }
    if (t.classList.contains('todo-delete')) {
      if (editingId === id) editingId = null;
      commit(window.App.deleteTask(tasks, id)); // Req 3.5
      return;
    }
    if (t.classList.contains('todo-edit')) {
      startEdit(id); // Req 3.3 edit flow
      return;
    }
    if (t.classList.contains('todo-edit-confirm')) {
      const input = li.querySelector('.todo-edit-input');
      if (input) confirmEdit(id, input.value);
      return;
    }
    if (t.classList.contains('todo-edit-cancel')) {
      cancelEdit();
      return;
    }
    if (t.classList.contains('todo-text')) {
      // Double-click on the text also starts an edit.
      return;
    }
  };

  const onListKeydown = (event) => {
    const li = event.target.closest('li');
    if (!li) return;
    const id = li.dataset.id;
    const input = event.target;
    if (!input.classList.contains('todo-edit-input')) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      confirmEdit(id, input.value); // Enter confirms (Req 3.3)
    } else if (event.key === 'Escape') {
      event.preventDefault();
      cancelEdit();
    }
  };

  const onListDblClick = (event) => {
    if (!event.target.classList.contains('todo-text')) return;
    const li = event.target.closest('li');
    if (li) startEdit(li.dataset.id);
  };

  const onFormSubmit = (event) => {
    event.preventDefault(); // no page reload
    const input = inputEl();
    if (!input) return;
    const next = window.App.addTask(tasks, input.value); // Req 3.1, 3.2
    if (next === tasks) return; // whitespace-only: reject silently
    input.value = '';
    commit(next);
  };

  const init = () => {
    // Load persisted tasks; corrupt data yields [] (Req 3.6, 3.8, 5.3).
    tasks = storage.read(KEYS.todos, []);
    editingId = null;

    const ul = listEl();
    if (ul) {
      ul.addEventListener('click', onListClick);
      ul.addEventListener('keydown', onListKeydown);
      ul.addEventListener('dblclick', onListDblClick);
    }
    const form = formEl();
    if (form) form.addEventListener('submit', onFormSubmit);

    render();
  };

  return { init, state: () => tasks, render };
})();

window.App.Todo = TodoModule;
/* ---------------------------------------------------------------------------
 * Quick Links — pure link operations (Task 5.1, Requirements 4.3, 4.4, 4.5)
 *
 * addLink(links, name, url) — rejects whitespace-only name or URL
 *   (returns the list unchanged, Req 4.4), otherwise appends
 *   { id: uid(), name: trimmed, url: trimmed } (Req 4.3).
 * removeLink(links, id) — removes exactly the link with that id (Req 4.5).
 * Both are pure: they return a NEW array and never mutate the input.
 * ------------------------------------------------------------------------- */

const addLink = (links, name, url) => {
  if (!isNonEmptyString(name) || !isNonEmptyString(url)) {
    return links; // empty/whitespace-only fields rejected (Req 4.4)
  }
  const link = { id: uid(), name: name.trim(), url: url.trim() }; // Req 4.3
  return links.concat([link]);
};

const removeLink = (links, id) => links.filter((l) => l.id !== id); // Req 4.5

Object.assign(window.App, { addLink, removeLink });

/* ---------------------------------------------------------------------------
 * Quick Links — DOM module and persistence (Task 5.2, Req 4.1–4.8)
 *
 * - Loads links via storage.read(KEYS.links, []) (Req 4.7, 4.8).
 * - Renders one anchor per link into #link-list: href = url,
 *   target="_blank", rel="noopener noreferrer", label = name (Req 4.1,
 *   4.2), plus a remove ✕ button per link (Req 4.5).
 * - The add form is always visible; submits call preventDefault(), then
 *   add via addLink, re-render, and storage.write (Req 4.3, 4.4, 4.6).
 * - Event delegation on #link-list handles removal; every mutation
 *   re-renders and persists (Req 4.5, 4.6).
 * - DOM built with createElement/textContent only — no innerHTML.
 * ------------------------------------------------------------------------- */

const QuickLinksModule = (() => {
  const KEYS = window.App.STORAGE_KEYS;
  let links = []; // current state (loaded in init)

  const listEl = () => document.getElementById('link-list');
  const formEl = () => document.getElementById('link-form');
  const nameInputEl = () => document.getElementById('link-name');
  const urlInputEl = () => document.getElementById('link-url');

  const persist = () => storage.write(KEYS.links, links); // Req 4.6

  // Build one <li> holding the anchor and the remove button (Req 4.1, 4.2).
  const buildItem = (link) => {
    const li = document.createElement('li');
    li.dataset.id = link.id;
    li.className = 'link-item';

    const anchor = document.createElement('a');
    anchor.href = link.url; // opens the target URL (Req 4.2)
    anchor.target = '_blank'; // new browser tab (Req 4.2)
    anchor.rel = 'noopener noreferrer'; // safety for new-tab navigation
    anchor.className = 'link-anchor';
    anchor.textContent = link.name; // label = name (Req 4.1), safe insertion

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'btn-icon link-remove';
    removeBtn.textContent = '✕';
    removeBtn.setAttribute('aria-label', 'Remove link');

    li.append(anchor, removeBtn);
    return li;
  };

  // Full re-render of #link-list from state.
  const render = () => {
    const ul = listEl();
    if (!ul) return;
    ul.textContent = ''; // clear
    links.forEach((link) => ul.append(buildItem(link)));
  };

  // Every mutation: update state, persist, re-render (Req 4.5, 4.6).
  const commit = (nextLinks) => {
    links = nextLinks;
    persist();
    render();
  };

  // Event delegation on #link-list for the remove control (Req 4.5).
  const onListClick = (event) => {
    const btn = event.target.closest('.link-remove');
    if (!btn) return; // clicks on the anchor itself navigate normally
    const li = btn.closest('li');
    if (!li) return;
    commit(window.App.removeLink(links, li.dataset.id)); // Req 4.5
  };

  // Add form is always visible; submit never reloads the page (Req 4.3, 4.4).
  const onFormSubmit = (event) => {
    event.preventDefault(); // no page reload
    const nameInput = nameInputEl();
    const urlInput = urlInputEl();
    if (!nameInput || !urlInput) return;
    const next = window.App.addLink(links, nameInput.value, urlInput.value);
    if (next === links) return; // empty/whitespace fields: reject (Req 4.4)
    nameInput.value = '';
    urlInput.value = '';
    commit(next); // add + display + persist (Req 4.3, 4.6)
  };

  const init = () => {
    // Load persisted links; corrupt data yields [] (Req 4.7, 4.8, 5.3).
    links = storage.read(KEYS.links, []);

    const ul = listEl();
    if (ul) ul.addEventListener('click', onListClick);
    const form = formEl();
    if (form) form.addEventListener('submit', onFormSubmit);

    render();
  };

  return { init, state: () => links, render };
})();

window.App.QuickLinks = QuickLinksModule;

/* ---------------------------------------------------------------------------
 * DOM-load bootstrap (Task 6.1, Requirements 6.1, 6.2, 7.3)
 *
 * Runs the feature-module init() calls in the fixed order required by the
 * design: greeting → timer → todo → links (utilities and storage are
 * already defined above them in this file). Each init() attaches its
 * listeners and renders its initial state; all later interactions update
 * the display in place without a page reload.
 * ------------------------------------------------------------------------- */

const initApp = () => {
  Greeting.init();      // 1. greeting (clock, date, greeting text)
  FocusTimer.init();    // 2. focus timer (buttons + display)
  TodoModule.init();    // 3. to-do list (form, list, persistence)
  QuickLinksModule.init(); // 4. quick links (form, list, persistence)
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp, { once: true });
} else {
  initApp();
}

// --- CUSTOM NAME IN GREETING ---
const nameForm = document.getElementById("name-form");
const nameInput = document.getElementById("name-input");
const greetingText = document.getElementById("greeting-text");

function applyCustomName() {
  const savedName = localStorage.getItem("customName");
  if (savedName && greetingText) {
    // Keeps "Good Morning/Afternoon/Evening," and replaces the name after the comma
    const currentPrefix = greetingText.innerText.split(",")[0];
    greetingText.innerText = `${currentPrefix}, ${savedName}`;
  }
}

if (nameForm) {
  nameForm.addEventListener("submit", function (e) {
    e.preventDefault();
    const newName = nameInput.value.trim();
    if (newName) {
      localStorage.setItem("customName", newName);
      applyCustomName();
      nameInput.value = "";
    }
  });
}

// --- DAY / NIGHT MODE ---
const themeBtn = document.getElementById("theme-btn");

if (themeBtn) {
  themeBtn.addEventListener("click", function () {
    document.body.classList.toggle("dark-mode");
    const isDark = document.body.classList.contains("dark-mode");
    
    localStorage.setItem("theme", isDark ? "dark" : "light");
    themeBtn.innerText = isDark ? "Day Mode" : "Night Mode";
  });
}

// --- LOAD SAVED PREFERENCES ON STARTUP ---
window.addEventListener("DOMContentLoaded", function () {
  // Load theme
  if (localStorage.getItem("theme") === "dark") {
    document.body.classList.add("dark-mode");
    if (themeBtn) themeBtn.innerText = "Day Mode";
  }
  
  // Load custom name (slight delay ensures your clock script sets the time greeting first)
  setTimeout(applyCustomName, 50);
});

// --- FOCUS SOUNDS (PURE WEB AUDIO - NO EXTERNAL FILES) ---
let audioCtx = null;
let activeNodes = [];
let masterGain = null;

function stopAllSounds() {
  activeNodes.forEach(node => {
    try {
      if (node.stop) node.stop();
      node.disconnect();
    } catch (e) {}
  });
  activeNodes = [];
}

function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  masterGain = audioCtx.createGain();
  const volSlider = document.getElementById("sound-volume");
  masterGain.gain.value = volSlider ? parseFloat(volSlider.value) : 0.3;
  masterGain.connect(audioCtx.destination);
}

function playSound(type) {
  stopAllSounds();
  initAudio();

  // 1. WARM MUSICAL HUM (Cozy Chord Pad)
  if (type === "warm") {
    const freqs = [130.81, 164.81, 196.00, 246.94]; // Warm C Major 7th chord
    freqs.forEach(freq => {
      const osc = audioCtx.createOscillator();
      const oscGain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      oscGain.gain.value = 0.08; // Soft, gentle volume
      osc.connect(oscGain);
      oscGain.connect(masterGain);
      osc.start();
      activeNodes.push(osc, oscGain);
    });
    return;
  }

  // 2. NOISE-BASED SOUNDS (White, Pink, Brown, Fireplace)
  const bufferSize = 3 * audioCtx.sampleRate;
  const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const output = noiseBuffer.getChannelData(0);

  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  let lastOut = 0.0;

  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;

    if (type === "white") {
      output[i] = white * 0.15;
    } else if (type === "pink") {
      // Paul Kellet's pink noise filter (sounds like soft rain)
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
      b6 = white * 0.115926;
    } else if (type === "brown") {
      output[i] = (lastOut + (0.02 * white)) / 1.02;
      lastOut = output[i];
      output[i] *= 0.8;
    } else if (type === "fireplace") {
      // Deep warm rumble + random cozy wood pops
      output[i] = (lastOut + (0.015 * white)) / 1.015;
      lastOut = output[i];
      output[i] *= 0.6;
      if (Math.random() < 0.0004) {
        output[i] += (Math.random() * 2 - 1) * 0.45; // Wood crackle
      }
    }
  }

  const noiseNode = audioCtx.createBufferSource();
  noiseNode.buffer = noiseBuffer;
  noiseNode.loop = true;
  noiseNode.connect(masterGain);
  noiseNode.start(0);
  activeNodes.push(noiseNode);
}

// Button listeners
document.getElementById("btn-white")?.addEventListener("click", () => playSound("white"));
document.getElementById("btn-pink")?.addEventListener("click", () => playSound("pink"));
document.getElementById("btn-brown")?.addEventListener("click", () => playSound("brown"));
document.getElementById("btn-fireplace")?.addEventListener("click", () => playSound("fireplace"));
document.getElementById("btn-warm")?.addEventListener("click", () => playSound("warm"));
document.getElementById("btn-stop-sound")?.addEventListener("click", stopAllSounds);

// Live volume control
document.getElementById("sound-volume")?.addEventListener("input", (e) => {
  if (masterGain) {
    masterGain.gain.value = parseFloat(e.target.value);
  }
});

