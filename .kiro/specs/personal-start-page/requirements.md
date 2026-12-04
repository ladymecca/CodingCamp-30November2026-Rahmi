# Requirements Document

## Introduction

The Personal Start Page is a single-page personal dashboard web app built with HTML, CSS, and Vanilla JavaScript. It aggregates four components: a Greeting (clock, date, and time-of-day greeting), a Focus Timer (25-minute timer with Start, Stop, and Reset), a To-Do List (create, edit, complete, delete tasks with Local Storage persistence), and Quick Links (user-managed favorite website shortcuts persisted in Local Storage). All data is stored client-side via the browser Local Storage API; no backend server is required.

## Glossary

- **App**: The Personal Start Page web application, comprising the Greeting, Focus Timer, To-Do List, and Quick Links components.
- **Greeting**: The component that displays the current time, current date, and a greeting message based on the time of day.
- **Focus Timer**: The countdown timer component defaulting to 25 minutes, controlled by Start, Stop, and Reset buttons.
- **To-Do List**: The task list component supporting add, edit, mark-as-done, and delete operations on tasks.
- **Task**: A single to-do item consisting of a text label and a done/undone status.
- **Quick Links**: The component that displays user-managed shortcut buttons that open favorite websites in new browser tabs.
- **Link**: A single Quick Links entry consisting of a display name and a target URL.
- **Local Storage**: The browser Web Storage API used to persist Tasks and Links client-side under the keys defined in the Design document.
- **Modern Browser**: Chrome, Firefox, or Edge, in their current stable versions.

- **User**: The person using the App as a standalone web page or browser extension start page.

## Requirements

### Requirement 1: Greeting (Clock and Date)

**User Story:** As a User, I want to see the current time, date, and a time-of-day greeting, so that I feel oriented whenever I open my start page.

#### Acceptance Criteria

1. THE Greeting SHALL display the current time, updating every second, in the format HH:MM:SS (24-hour clock).
2. THE Greeting SHALL display the current date including the day name, day, month name, and year (e.g., "Monday, 5 January 2026").
3. WHEN the current hour is in the range 04:00–11:59, THE Greeting SHALL display "Good Morning".
4. WHEN the current hour is in the range 12:00–17:59, THE Greeting SHALL display "Good Afternoon".
5. WHEN the current hour is in the range 18:00–03:59, THE Greeting SHALL display "Good Evening".
6. WHEN the time or date changes, THE Greeting SHALL update its display within 1 second.

### Requirement 2: Focus Timer

**User Story:** As a User, I want a 25-minute focus timer with Start, Stop, and Reset controls, so that I can manage focused work sessions.

#### Acceptance Criteria

1. THE Focus Timer SHALL initialize to a countdown duration of 25:00 (25 minutes).
2. THE Focus Timer SHALL display the remaining time in MM:SS format.
3. WHEN the Start button is clicked, THE Focus Timer SHALL begin counting down in 1-second decrements.
4. WHEN the Stop button is clicked while the timer is running, THE Focus Timer SHALL pause at the current remaining time.
5. WHEN the Start button is clicked after a Stop, THE Focus Timer SHALL resume counting down from the paused remaining time.
6. WHEN the Reset button is clicked, THE Focus Timer SHALL restore the display to 25:00 and stop any running countdown.
7. WHEN the remaining time reaches 00:00, THE Focus Timer SHALL stop counting and display 00:00.
8. IF the user reloads the page while the timer is running, THEN THE Focus Timer SHALL reinitialize to 25:00 (no timer persistence required).

### Requirement 3: To-Do List

**User Story:** As a User, I want to add, edit, complete, and delete tasks with my list saved between visits, so that I can track my work across sessions.

#### Acceptance Criteria

1. WHEN the User submits a non-empty task text, THE To-Do List SHALL add a new Task with done status set to false and display the Task in the list.
2. IF the User submits an empty task text, THEN THE To-Do List SHALL reject the input and display no new Task.
3. WHEN the User activates a Task's edit control, THE To-Do List SHALL present the Task text for modification and save the modified text when the User confirms the edit.
4. WHEN the User toggles a Task's done control, THE To-Do List SHALL switch the Task's done status between true and false and visually distinguish done Tasks from undone Tasks.
5. WHEN the User activates a Task's delete control, THE To-Do List SHALL remove the Task from the list display and from persisted storage.
6. WHEN a Task is added, edited, marked done, or deleted, THE To-Do List SHALL persist the complete Task list to Local Storage within 1 second.
7. WHEN the App is loaded and Local Storage contains a saved Task list, THE To-Do List SHALL restore and display all Tasks with their done statuses.
8. IF Local Storage contains no saved Task list, THEN THE To-Do List SHALL display an empty list.

### Requirement 4: Quick Links

**User Story:** As a User, I want buttons that open my favorite websites and persist between visits, so that I can navigate to my usual destinations with one click.

#### Acceptance Criteria

1. THE Quick Links SHALL render one button per saved Link, where each button displays the Link's name.
2. WHEN a Link button is clicked, THE Quick Links SHALL open the Link's target URL in a new browser tab.
3. WHEN the User submits a new Link with a non-empty name and a non-empty URL, THE Quick Links SHALL add and display the Link.
4. IF the User submits a Link with an empty name or an empty URL, THEN THE Quick Links SHALL reject the input and display no new Link.
5. WHEN the User activates a Link's remove control, THE Quick Links SHALL remove that Link from the display and from persisted storage.
6. WHEN a Link is added or removed, THE Quick Links SHALL persist the complete Link list to Local Storage within 1 second.
7. WHEN the App is loaded and Local Storage contains saved Links, THE Quick Links SHALL restore and display all saved Links.
8. IF Local Storage contains no saved Links, THEN THE Quick Links SHALL display the link input form with an empty Link list.

### Requirement 5: Data Persistence

**User Story:** As a User, I want my Tasks and Links stored on my own device, so that my data survives page reloads without a backend server.

#### Acceptance Criteria

1. THE App SHALL persist Tasks and Links to Local Storage as JSON strings.
2. THE App SHALL store all data client-side only, with no network requests to any backend server for data storage.
3. IF Local Storage contains data in an invalid or corrupted format, THEN THE App SHALL treat the data as absent and initialize empty defaults without crashing.

### Requirement 6: Technology and Structure Constraints

**User Story:** As a developer, I want the App built with plain HTML, CSS, and Vanilla JavaScript in a fixed file structure, so that the project is simple to maintain and deploy.

#### Acceptance Criteria

1. THE App SHALL implement all structure in HTML, all styling in a single CSS file at css/style.css, and all behavior in a single JavaScript file at js/script.js.
2. THE App SHALL use Vanilla JavaScript only, with no JavaScript frameworks or external runtime dependencies.
3. THE css/ directory SHALL contain exactly one CSS file and the js/ directory SHALL contain exactly one JavaScript file.
4. THE App SHALL run in Chrome, Firefox, and Edge as a standalone web page opened directly in the browser.
5. THE App SHALL remain fully functional when Local Storage is available and degrade gracefully per Requirement 5.3 when it is not.

### Requirement 7: User Interface Quality

**User Story:** As a User, I want a clean, fast, readable dashboard, so that I can use it daily as my start page.

#### Acceptance Criteria

1. THE App SHALL display the Greeting, Focus Timer, To-Do List, and Quick Links in a single page layout with a clear visual hierarchy.
2. THE App SHALL apply a consistent typography family and base font size of at least 16px for body text.
3. WHEN any UI interaction occurs (button click, task update, link add), THE App SHALL update the display without a full page reload.
4. WHEN the App is loaded, THE App SHALL render the initial dashboard using only local resources (no blocking network requests).
5. THE App SHALL present each component (Greeting, Focus Timer, To-Do List, Quick Links) with a distinct visual boundary so the User can identify each region of the dashboard.
