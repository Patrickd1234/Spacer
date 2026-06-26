// Builds a realistic starter dataset so the app is populated on first launch.
// Departments (= workspaces) with heads, project membership, notifications,
// streak history, and login credentials — enough to exercise every screen.

const isoDaysFromNow = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
};
const dateOnly = (days) => isoDaysFromNow(days).slice(0, 10);

// The last N weekday (Mon–Fri) date strings, most-recent first.
function lastWeekdays(n) {
  const out = [];
  const d = new Date();
  while (out.length < n) {
    const day = d.getDay();
    if (day !== 0 && day !== 6) out.push(d.toISOString().slice(0, 10));
    d.setDate(d.getDate() - 1);
  }
  return out;
}

let counter = 1;
const id = (prefix) => `${prefix}_${counter++}`;
const now = () => new Date().toISOString();

export function buildSeed() {
  // ---- Users -------------------------------------------------------------
  // password is plaintext for the demo only (see README — swap for hashing in prod).
  const users = [
    { id: 'u_ada',   name: 'Ada Lovelace',  email: 'ada@nexus.dev',   password: 'nexus', color: '#6366f1', title: 'Engineering Lead', department: 'ws_eng', bio: 'Leads the platform team. Loves clean abstractions.', joinedAt: isoDaysFromNow(-220), activeDays: lastWeekdays(5) },
    { id: 'u_grace', name: 'Grace Hopper',  email: 'grace@nexus.dev', password: 'nexus', color: '#0ea5e9', title: 'Senior Engineer', department: 'ws_eng', bio: 'Compiler nerd. Ships the hard stuff.', joinedAt: isoDaysFromNow(-200), activeDays: lastWeekdays(3) },
    { id: 'u_alan',  name: 'Alan Turing',   email: 'alan@nexus.dev',  password: 'nexus', color: '#10b981', title: 'Engineer', department: 'ws_eng', bio: 'Backend + a bit of everything.', joinedAt: isoDaysFromNow(-120), activeDays: lastWeekdays(8) },
    { id: 'u_katherine', name: 'Katherine Johnson', email: 'kat@nexus.dev', password: 'nexus', color: '#f59e0b', title: 'Engineer', department: 'ws_eng', bio: 'Precision matters.', joinedAt: isoDaysFromNow(-90), activeDays: lastWeekdays(2) },
    { id: 'u_maya',  name: 'Maya Patel',    email: 'maya@nexus.dev',  password: 'nexus', color: '#ec4899', title: 'Marketing Manager', department: 'ws_mkt', bio: 'Storyteller and campaign builder.', joinedAt: isoDaysFromNow(-150), activeDays: lastWeekdays(4) },
    { id: 'u_leo',   name: 'Leo Nguyen',    email: 'leo@nexus.dev',   password: 'nexus', color: '#8b5cf6', title: 'Content Strategist', department: 'ws_mkt', bio: 'Words that convert.', joinedAt: isoDaysFromNow(-80), activeDays: lastWeekdays(1) },
    { id: 'u_tariq', name: 'Tariq Aziz',    email: 'tariq@nexus.dev', password: 'nexus', color: '#14b8a6', title: 'Design Lead', department: 'ws_dsn', bio: 'Systems thinker, pixel perfectionist.', joinedAt: isoDaysFromNow(-110), activeDays: lastWeekdays(6) },
    { id: 'u_devon', name: 'Devon Park',    email: 'devon@nexus.dev', password: 'nexus', color: '#f43f5e', title: 'Engineer', department: 'ws_eng', bio: 'UI engineer, accessibility advocate.', joinedAt: isoDaysFromNow(-70), activeDays: lastWeekdays(3) },
    { id: 'u_priya', name: 'Priya Rao',     email: 'priya@nexus.dev', password: 'nexus', color: '#22c55e', title: 'Engineer', department: 'ws_eng', bio: 'Loves chasing down the gnarly bugs.', joinedAt: isoDaysFromNow(-60), activeDays: lastWeekdays(4) },
    { id: 'u_admin', name: 'System Admin',  email: 'admin@nexus.dev', password: 'admin', color: '#0f172a', title: 'Instance Administrator', department: null, admin: true, bio: 'Manages the whole Nexus instance.', joinedAt: isoDaysFromNow(-300), activeDays: lastWeekdays(5) },
  ];

  // ---- Workspaces (departments) -----------------------------------------
  // openJoin: anyone can join instantly. Otherwise joining needs head approval.
  const workspaces = [
    // `roles` are the department's custom roles, designed by the admin/head and
    // assigned to members (see `deptRoleId` on each membership below).
    { id: 'ws_eng', name: 'Engineering', key: 'ENG', color: '#6366f1', icon: '⚙️', headId: 'u_ada',  openJoin: false, description: 'Product engineering — services, web app and platform.',
      roles: [{ id: 'role_debug', name: 'Debugger' }, { id: 'role_fe', name: 'Frontend' }, { id: 'role_be', name: 'Backend' }] },
    { id: 'ws_mkt', name: 'Marketing',   key: 'MKT', color: '#ec4899', icon: '📣', headId: 'u_maya', openJoin: true,  description: 'Campaigns, content and brand.', roles: [] },
    { id: 'ws_dsn', name: 'Design',      key: 'DSN', color: '#14b8a6', icon: '🎨', headId: 'u_tariq', openJoin: true,  description: 'Product design and the design system.', roles: [] },
  ];

  const members = [
    { workspaceId: 'ws_eng', userId: 'u_ada',   role: 'Owner',  deptRoleId: 'role_be' },
    { workspaceId: 'ws_eng', userId: 'u_grace', role: 'Admin',  deptRoleId: 'role_be' },
    { workspaceId: 'ws_eng', userId: 'u_alan',  role: 'Member', deptRoleId: 'role_debug' },
    { workspaceId: 'ws_eng', userId: 'u_katherine', role: 'Member', deptRoleId: 'role_fe' },
    { workspaceId: 'ws_eng', userId: 'u_devon', role: 'Member', deptRoleId: 'role_fe' },
    { workspaceId: 'ws_eng', userId: 'u_priya', role: 'Member', deptRoleId: 'role_debug' },
    { workspaceId: 'ws_mkt', userId: 'u_maya',  role: 'Owner' },
    { workspaceId: 'ws_mkt', userId: 'u_leo',   role: 'Member' },
    { workspaceId: 'ws_mkt', userId: 'u_ada',   role: 'Guest' },
    { workspaceId: 'ws_dsn', userId: 'u_tariq', role: 'Owner' },
  ];

  const labels = [
    { id: 'lb_bug', name: 'bug', color: '#ef4444' },
    { id: 'lb_feature', name: 'feature', color: '#3b82f6' },
    { id: 'lb_chore', name: 'chore', color: '#6b7280' },
    { id: 'lb_design', name: 'design', color: '#ec4899' },
    { id: 'lb_urgent', name: 'urgent', color: '#f97316' },
    { id: 'lb_research', name: 'research', color: '#14b8a6' },
  ];

  // ---- Projects ----------------------------------------------------------
  const projects = [
    { id: 'pr_web', workspaceId: 'ws_eng', name: 'Web App', key: 'WEB', leadId: 'u_ada', headId: 'u_ada',
      description: 'The customer-facing single page application.', status: 'active', starred: true, issueTypes: ['Story', 'Bug', 'Task', 'Epic'] },
    { id: 'pr_api', workspaceId: 'ws_eng', name: 'Platform API', key: 'API', leadId: 'u_grace', headId: 'u_grace',
      description: 'Core backend services and public API.', status: 'active', starred: false, issueTypes: ['Story', 'Bug', 'Task', 'Epic'] },
    { id: 'pr_camp', workspaceId: 'ws_mkt', name: 'Q3 Launch Campaign', key: 'CAMP', leadId: 'u_maya', headId: 'u_maya',
      description: 'Go-to-market for the autumn product launch.', status: 'active', starred: true, issueTypes: ['Campaign', 'Content', 'Task', 'Epic'] },
    { id: 'pr_ds', workspaceId: 'ws_dsn', name: 'Design System', key: 'DS', leadId: 'u_tariq', headId: 'u_tariq',
      description: 'Shared components, tokens and guidelines.', status: 'active', starred: false, issueTypes: ['Component', 'Task', 'Epic'] },
  ];

  const defaultStatuses = [
    { id: 'backlog', name: 'Backlog', category: 'todo' },
    { id: 'todo', name: 'To Do', category: 'todo' },
    { id: 'inprogress', name: 'In Progress', category: 'inprogress' },
    { id: 'review', name: 'In Review', category: 'inprogress' },
    { id: 'done', name: 'Done', category: 'done' },
  ];
  projects.forEach((p) => (p.statuses = defaultStatuses.map((s) => ({ ...s }))));
  // Extra project detail for the new tabs.
  projects.forEach((p) => { p.summary = ''; p.repoUrl = null; p.customTabs = []; });
  const web = projects.find((p) => p.id === 'pr_web');
  web.summary = 'The Nexus web client — a zero-build single-page app.\n\nGoals this quarter:\n- Ship the new Kanban board\n- Notifications inbox\n- Dark mode + accessibility pass';
  web.repoUrl = 'https://github.com/nexus/web-app';
  projects.find((p) => p.id === 'pr_api').repoUrl = 'https://github.com/nexus/platform-api';

  // Explicit project membership (with one head each).
  const projectMembers = [
    { projectId: 'pr_web', userId: 'u_ada', role: 'head' },
    { projectId: 'pr_web', userId: 'u_grace', role: 'vice' },
    { projectId: 'pr_web', userId: 'u_alan', role: 'member' },
    { projectId: 'pr_web', userId: 'u_katherine', role: 'member' },
    { projectId: 'pr_api', userId: 'u_grace', role: 'head' },
    { projectId: 'pr_api', userId: 'u_ada', role: 'member' },
    { projectId: 'pr_api', userId: 'u_alan', role: 'member' },
    { projectId: 'pr_camp', userId: 'u_maya', role: 'head' },
    { projectId: 'pr_camp', userId: 'u_leo', role: 'member' },
    { projectId: 'pr_ds', userId: 'u_tariq', role: 'head' },
  ];

  // ---- Sprints -----------------------------------------------------------
  const sprints = [
    { id: 'sp_web_7', projectId: 'pr_web', name: 'WEB Sprint 7', goal: 'Ship the new board view', status: 'active', startDate: dateOnly(-4), endDate: dateOnly(10) },
    { id: 'sp_web_8', projectId: 'pr_web', name: 'WEB Sprint 8', goal: '', status: 'planned', startDate: dateOnly(11), endDate: dateOnly(25) },
    { id: 'sp_api_3', projectId: 'pr_api', name: 'API Sprint 3', goal: 'Rate limiting + audit log', status: 'active', startDate: dateOnly(-2), endDate: dateOnly(12) },
    { id: 'sp_camp_1', projectId: 'pr_camp', name: 'Launch Week', goal: 'Everything live by launch', status: 'active', startDate: dateOnly(-1), endDate: dateOnly(13) },
  ];

  // ---- Issues ------------------------------------------------------------
  const issues = [];
  const comments = [];
  const activity = [];
  const notifications = [];
  const files = [];
  const invites = [];
  const joinRequests = [];
  const seqByProject = {};

  function makeIssue(o) {
    seqByProject[o.projectId] = (seqByProject[o.projectId] || 0) + 1;
    const project = projects.find((p) => p.id === o.projectId);
    const key = `${project.key}-${seqByProject[o.projectId]}`;
    const issue = {
      id: id('is'), key, projectId: o.projectId, title: o.title, description: o.description || '',
      type: o.type || project.issueTypes[0], status: o.status || 'todo', priority: o.priority || 'medium',
      assigneeId: o.assigneeId || null, reporterId: o.reporterId || project.headId,
      labels: o.labels || [], storyPoints: o.storyPoints ?? null, sprintId: o.sprintId || null,
      parentId: o.parentId || null, dueDate: o.dueDate || null, summary: null,
      order: issues.filter((i) => i.projectId === o.projectId && i.status === (o.status || 'todo')).length,
      createdAt: o.createdAt || isoDaysFromNow(-Math.floor(Math.random() * 20) - 1), updatedAt: now(),
    };
    issues.push(issue);
    activity.push({ id: id('ac'), issueId: issue.id, actorId: issue.reporterId, type: 'created', field: null, from: null, to: null, createdAt: issue.createdAt });
    return issue;
  }
  function addComment(issueId, authorId, body, daysAgo = 1) {
    const c = { id: id('cm'), issueId, authorId, body, createdAt: isoDaysFromNow(-daysAgo) };
    comments.push(c);
    activity.push({ id: id('ac'), issueId, actorId: authorId, type: 'commented', field: null, from: null, to: null, createdAt: c.createdAt });
    return c;
  }
  function notify(userId, o) {
    if (!userId) return;
    notifications.push({ id: id('nt'), userId, read: false, createdAt: o.createdAt || now(), actorId: o.actorId || null, type: o.type, text: o.text, issueId: o.issueId || null, projectId: o.projectId || null });
  }

  // WEB project
  const web1 = makeIssue({ projectId: 'pr_web', title: 'Build Kanban board with drag-and-drop', type: 'Story', status: 'inprogress', priority: 'high', assigneeId: 'u_alan', reporterId: 'u_ada', labels: ['lb_feature'], storyPoints: 8, sprintId: 'sp_web_7', dueDate: dateOnly(6), description: 'Users should be able to drag issue cards between status columns. Persist the new status and order on drop.' });
  const web2 = makeIssue({ projectId: 'pr_web', title: 'Issue detail panel opens as a side drawer', type: 'Story', status: 'review', priority: 'medium', assigneeId: 'u_katherine', reporterId: 'u_ada', labels: ['lb_feature'], storyPoints: 5, sprintId: 'sp_web_7' });
  makeIssue({ projectId: 'pr_web', title: 'Login page rejects valid password after autofill', type: 'Bug', status: 'todo', priority: 'urgent', assigneeId: 'u_ada', reporterId: 'u_alan', labels: ['lb_bug', 'lb_urgent'], storyPoints: 3, sprintId: 'sp_web_7', dueDate: dateOnly(-2), description: 'Browser autofill leaves a trailing space in the password field. Trim input before submit.' });
  makeIssue({ projectId: 'pr_web', title: 'Global command palette (Cmd/Ctrl+K)', type: 'Story', status: 'todo', priority: 'medium', assigneeId: 'u_alan', reporterId: 'u_ada', labels: ['lb_feature'], storyPoints: 5, sprintId: 'sp_web_7' });
  makeIssue({ projectId: 'pr_web', title: 'Empty states for every list and widget', type: 'Task', status: 'backlog', priority: 'low', reporterId: 'u_ada', labels: ['lb_design'], storyPoints: 3 });
  makeIssue({ projectId: 'pr_web', title: 'Dark mode theme toggle', type: 'Story', status: 'done', priority: 'low', assigneeId: 'u_katherine', reporterId: 'u_ada', labels: ['lb_feature'], storyPoints: 2, sprintId: 'sp_web_7' });
  makeIssue({ projectId: 'pr_web', title: 'Sidebar should remember collapsed state', type: 'Task', status: 'done', priority: 'low', assigneeId: 'u_alan', reporterId: 'u_grace', labels: ['lb_chore'], storyPoints: 1, sprintId: 'sp_web_7' });
  makeIssue({ projectId: 'pr_web', title: 'Notification inbox with unread badge', type: 'Story', status: 'inprogress', priority: 'medium', assigneeId: 'u_ada', reporterId: 'u_ada', labels: ['lb_feature'], storyPoints: 5, sprintId: 'sp_web_7' });
  makeIssue({ projectId: 'pr_web', title: 'Mobile: sidebar becomes off-canvas drawer', type: 'Task', status: 'backlog', priority: 'medium', reporterId: 'u_ada', labels: ['lb_design'], storyPoints: 3, sprintId: 'sp_web_8' });

  // API project
  makeIssue({ projectId: 'pr_api', title: 'Add per-workspace rate limiting', type: 'Story', status: 'inprogress', priority: 'high', assigneeId: 'u_grace', reporterId: 'u_grace', labels: ['lb_feature'], storyPoints: 8, sprintId: 'sp_api_3', dueDate: dateOnly(5) });
  makeIssue({ projectId: 'pr_api', title: 'Audit log for permission changes', type: 'Story', status: 'todo', priority: 'high', assigneeId: 'u_ada', reporterId: 'u_grace', labels: ['lb_feature'], storyPoints: 5, sprintId: 'sp_api_3' });
  makeIssue({ projectId: 'pr_api', title: 'Webhook delivery retries with backoff', type: 'Task', status: 'backlog', priority: 'medium', reporterId: 'u_grace', labels: ['lb_chore'], storyPoints: 5 });
  makeIssue({ projectId: 'pr_api', title: 'CSV import endpoint for Jira migration', type: 'Story', status: 'review', priority: 'medium', assigneeId: 'u_grace', reporterId: 'u_ada', labels: ['lb_feature'], storyPoints: 8, sprintId: 'sp_api_3' });
  makeIssue({ projectId: 'pr_api', title: '500 error when due date is before workspace creation', type: 'Bug', status: 'todo', priority: 'high', assigneeId: 'u_grace', reporterId: 'u_alan', labels: ['lb_bug'], storyPoints: 2, sprintId: 'sp_api_3' });

  // CAMP project
  makeIssue({ projectId: 'pr_camp', title: 'Launch landing page copy', type: 'Content', status: 'inprogress', priority: 'high', assigneeId: 'u_leo', reporterId: 'u_maya', labels: ['lb_urgent'], storyPoints: 5, sprintId: 'sp_camp_1', dueDate: dateOnly(3) });
  makeIssue({ projectId: 'pr_camp', title: 'Email announcement sequence (3 emails)', type: 'Campaign', status: 'todo', priority: 'high', assigneeId: 'u_leo', reporterId: 'u_maya', storyPoints: 5, sprintId: 'sp_camp_1' });
  makeIssue({ projectId: 'pr_camp', title: 'Social teaser assets', type: 'Content', status: 'review', priority: 'medium', assigneeId: 'u_maya', reporterId: 'u_maya', labels: ['lb_design'], storyPoints: 3, sprintId: 'sp_camp_1' });
  makeIssue({ projectId: 'pr_camp', title: 'Competitor positioning research', type: 'Task', status: 'done', priority: 'low', assigneeId: 'u_leo', reporterId: 'u_maya', labels: ['lb_research'], storyPoints: 3, sprintId: 'sp_camp_1' });
  makeIssue({ projectId: 'pr_camp', title: 'Press kit and media list', type: 'Task', status: 'backlog', priority: 'medium', reporterId: 'u_maya', storyPoints: 3 });

  // DS project
  makeIssue({ projectId: 'pr_ds', title: 'Button component tokens', type: 'Component', status: 'inprogress', priority: 'medium', assigneeId: 'u_tariq', reporterId: 'u_tariq', labels: ['lb_design'], storyPoints: 3 });
  makeIssue({ projectId: 'pr_ds', title: 'Color contrast audit (WCAG AA)', type: 'Task', status: 'todo', priority: 'high', assigneeId: 'u_tariq', reporterId: 'u_tariq', labels: ['lb_design'], storyPoints: 5 });

  // Subtasks
  makeIssue({ projectId: 'pr_web', parentId: web1.id, title: 'Persist column order on drop', type: 'Task', status: 'inprogress', priority: 'medium', assigneeId: 'u_alan', reporterId: 'u_ada', storyPoints: 2, sprintId: 'sp_web_7' });
  makeIssue({ projectId: 'pr_web', parentId: web1.id, title: 'Keyboard-accessible drag alternative', type: 'Task', status: 'todo', priority: 'low', assigneeId: 'u_katherine', reporterId: 'u_ada', storyPoints: 2, sprintId: 'sp_web_7' });

  // Comments + the notifications they generate (to assignee + reporter, not the author).
  addComment(web1.id, 'u_grace', 'Are we using the HTML5 drag API or a library? Lean towards native to avoid a dependency. @Alan Turing', 2);
  notify('u_ada', { type: 'comment', actorId: 'u_grace', text: 'Grace Hopper commented on', issueId: web1.id, projectId: 'pr_web', createdAt: isoDaysFromNow(-2) });
  notify('u_alan', { type: 'mention', actorId: 'u_grace', text: 'Grace Hopper mentioned you on', issueId: web1.id, projectId: 'pr_web', createdAt: isoDaysFromNow(-2) });
  addComment(web1.id, 'u_alan', 'Going native. Have the columns dropping, working on persisting order now.', 1);
  notify('u_ada', { type: 'comment', actorId: 'u_alan', text: 'Alan Turing commented on', issueId: web1.id, projectId: 'pr_web', createdAt: isoDaysFromNow(-1) });

  // A "moved to review" notification to the project head (Ada).
  notify('u_ada', { type: 'review', actorId: 'u_katherine', text: 'Katherine Johnson moved to review', issueId: web2.id, projectId: 'pr_web', createdAt: isoDaysFromNow(-1) });

  // ---- Docs (per-project pages) -----------------------------------------
  const docs = [
    { id: 'doc_web_arch', projectId: 'pr_web', title: 'Architecture overview', authorId: 'u_ada', createdAt: isoDaysFromNow(-30), updatedAt: isoDaysFromNow(-3),
      body: '# Architecture\n\nThe web client is a zero-build single-page app (vanilla JS + ES modules) talking to an Express API.\n\n## Layers\n- views/ — one file per screen\n- components/ — sidebar, drawer, tabs\n- api.js — the REST client\n\nState lives in store.js and the router is in app.js.' },
    { id: 'doc_web_release', projectId: 'pr_web', title: 'Release checklist', authorId: 'u_grace', createdAt: isoDaysFromNow(-12), updatedAt: isoDaysFromNow(-1),
      body: '# Release checklist\n\n- All tests pass\n- Changelog updated\n- Dark mode checked\n- Accessibility pass (WCAG AA)\n- Tag the release' },
  ];

  // ---- Forms (intake) ----------------------------------------------------
  const forms = [
    { id: 'form_web_bug', projectId: 'pr_web', title: 'Report a bug', description: 'Spotted something broken? Tell us and it lands in the backlog.', published: true, createdBy: 'u_ada', createdAt: isoDaysFromNow(-20),
      fields: [
        { id: 'fld_sum', label: 'Summary', type: 'text', required: true },
        { id: 'fld_steps', label: 'Steps to reproduce', type: 'textarea', required: false },
        { id: 'fld_sev', label: 'Severity', type: 'select', required: true, options: ['Low', 'Medium', 'High', 'Critical'] },
      ] },
  ];

  return {
    users, workspaces, members, projects, projectMembers, sprints, issues, comments, activity,
    labels, notifications, files, invites, joinRequests, pins: [], messages: [], docs, forms,
    meta: { seededAt: now(), currentUserId: 'u_ada' },
  };
}
