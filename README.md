# Nexus — a Jira-style project tracker

A working clone of the core of **Jira**, built from the *Nexus* spec documents. It covers
workspaces → projects → issues, with a Kanban board, list view, sprint backlog, an issue
detail panel, reporting, global search, and more.

It runs with **no build step and no database to install** — just Node.js. Data is stored in
a plain JSON file so it survives restarts.

---

## How to run it (step by step)

You only need **Node.js 18 or newer**. To check, open a terminal and run `node -v`.

1. Open a terminal in this folder (`nexus`).
2. Install the one dependency (Express, the web server):
   ```
   npm install
   ```
3. Start the app:
   ```
   npm start
   ```
4. Open your browser to **http://localhost:4000**
5. **Log in** with the demo account: `ada@nexus.dev` / `nexus`
   (or try `grace@`, `maya@`, `tariq@` — all use the password `nexus`). You can also
   **Sign up** as a new person and pick a department.
   - **Admin account:** `admin@nexus.dev` / `admin` — a global instance administrator
     who sees every department, can act as head on any project (mark Done, invite, approve),
     and gets the **🛡️ Admin** panel (manage all users/projects, grant or revoke admin).

That's it. The first launch creates a `data/data.json` file with realistic sample data
(three departments, four projects, sprints, ~25 issues, members and notifications) so the
app isn't empty. Uploaded files are stored under `data/files/`.

> **Security note:** this is a local demo. Passwords are stored in plain text and the
> "session" is a single server-side value. Don't deploy it as-is — swap in password hashing
> and real per-request sessions first. Likewise, invites/requests are surfaced in-app instead
> of emailed; wiring real email is a one-function change where the code says so.

### Handy commands
- `npm run dev` — same as start, but auto-restarts when you edit server code.
- `npm run reset-data` — wipe everything and rebuild the fresh sample data.
- You can also click your name (bottom-left) → **Reset demo data** inside the app.

---

## What you can do

| Feature | Where |
|---|---|
| **Dashboard** — your open work, overdue items, recent activity | Home / sidebar |
| **Kanban board** with drag-and-drop between columns | Project → Board |
| **List view** grouped by status | Project → List |
| **Sprint backlog** — drag issues into sprints, start/complete sprints | Project → Backlog |
| **Reports** — status/priority breakdowns, workload per person | Project → Reports |
| **Issue detail drawer** — edit everything inline, comments, subtasks, full history | Click any issue |
| **Create issue** | "+ New issue" button, or press `c` |
| **Global search / command palette** | Press `Cmd/Ctrl + K` or `/` |
| **Departments** (isolated workspaces) — join open ones, request restricted ones | Sidebar → Departments |
| **Sign up / log in**, pick a department on signup | First screen |
| **Notifications inbox** — comments on your tasks, overdue, mentions, approvals | Sidebar → Inbox |
| **Project files** — upload/download/delete shared files per project | Project → Files |
| **Project people** — see members, invite by email, approve join requests (head only) | Project → People |
| **My Department roster** — all profiles in your department, with streaks | Sidebar → My Department |
| **Profile** — streaks, info, tasks, activity, what you lead | Click your name (bottom-left) |
| **Task tools** — department-specific helpers inside each task | Open any issue → Tools |
| **Settings** — sidebar mode (pinned/hover) + width, theme | Sidebar → ⚙️ |

### Roles & workflow rules
- Every project has a **head** (the creator, or whoever the head invites).
- **Members** can move a task forward up to **In Review**. Only the **head** can move it to **Done**.
- Moving a task to **In Review** notifies the head; marking it **Done** auto-generates a short
  completion **summary** and notifies the people involved.

### Streaks
- A 🔥 streak counts **consecutive weekdays (Mon–Fri)** you were active — weekends don't break it.
- Shown next to your name, on profiles, and in people lists.

### Keyboard shortcuts
- `Cmd/Ctrl + K` or `/` — open search · `c` — create an issue

---

## How it's built (a quick tour)

```
nexus/
├─ server/
│  ├─ index.js     ← the web server + all API endpoints (read this first)
│  ├─ db.js        ← tiny JSON-file data store
│  └─ seed.js      ← the sample data that loads on first run
├─ public/         ← the frontend (runs in the browser, no build step)
│  ├─ index.html
│  ├─ styles.css   ← the whole design system (light + dark themes)
│  └─ js/
│     ├─ app.js            ← starts everything; the router lives here
│     ├─ api.js            ← talks to the server
│     ├─ store.js          ← shared app state
│     ├─ util.js           ← small helpers (avatars, dates, etc.)
│     ├─ components/        ← sidebar, top bar, search, modals, issue drawer, task tools
│     └─ views/             ← one file per screen (auth, board, files, people, profile, settings…)
├─ data/data.json  ← created automatically; your data
└─ data/files/     ← uploaded project files
```

**The flow:** the browser loads `index.html` → `app.js` asks the server for your data →
it draws the sidebar + the current screen. Clicking around just changes the URL (the part
after `#`), and the router swaps in the right screen. Every change you make is sent to the
server, saved to `data.json`, and recorded in the issue's history.

---

## What's included vs. what's next

The original spec is huge (17 screen sections + a long feature backlog). This build now
covers the **core project-tracking spine plus departments, accounts, people management,
notifications, files, and a permissioned workflow**. Things still left as next steps: SSO,
the collaborative document editor, meetings, approvals chains, forms/intake, time tracking,
and goals/OKRs. The code is structured so each is a new `view` + a few API endpoints.

### Added in v2 (this round)
- **Accounts & departments** — sign up, log in, pick a department; open departments join
  instantly, restricted ones send a request to the department head to approve/decline.
- **Real notifications inbox** — you're notified about comments on tasks you're in, overdue
  tasks, @mentions, assignments, review hand-offs and approvals; live unread badge.
- **Permissioned workflow** — members move tasks up to *In Review*; only the project head
  marks *Done*, which auto-writes a completion summary and notifies everyone involved.
- **People management** — project People tab (invite by email, approve requests, remove),
  plus a department roster reachable from the sidebar.
- **Per-project files** — drag-and-drop upload, download and delete.
- **Profiles with weekday streaks** — 🔥 Mon–Fri streaks shown on profiles and people lists.
- **Department-specific task tools** — e.g. a git branch-name generator and estimate poker
  for Engineering, a UTM builder and copy-length checker for Marketing, a colour-contrast
  checker for Design.
- **Pie/donut chart** for "Tasks by status" in Reports.
- **Sidebar modes** — pinned (with width slider) or hover-to-open, set in Settings, where the
  light/dark toggle now also lives.

### Extra features I added (beyond a basic Jira)
- **Command palette** (`Cmd/Ctrl+K`) for fast search and navigation.
- **"Act as" user switcher** so you can see how assignment and "my work" behave for different people.
- **Dark mode** with a remembered preference.
- **@mention highlighting** in comments.
- **Activity / audit history** on every issue (who changed what, when).
- **Overdue flagging** on cards and in the dashboard.
- **Department-specific issue types** (e.g. Marketing uses *Campaign* / *Content* instead of *Story* / *Bug*) — straight from the spec's idea of per-team terminology.
- **Responsive layout** — the sidebar becomes an off-canvas drawer on small screens.
```
