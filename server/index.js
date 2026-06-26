// Nexus API server.
// Express app exposing a REST API over the JSON store, plus serving the static
// single-page frontend from /public.

import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, save, reset, uid, now } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILES_DIR = path.join(__dirname, '..', 'data', 'files');
fs.mkdirSync(FILES_DIR, { recursive: true });

const app = express();
app.use(express.json({ limit: '8mb' }));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const byId = (arr, id) => arr.find((x) => x.id === id);
const currentUser = () => byId(db().users, db().meta.currentUserId) || null;
const isAdmin = (u) => !!(u && u.admin); // global instance administrator
const todayStr = () => new Date().toISOString().slice(0, 10);

function memberRole(workspaceId, userId) {
  const m = db().members.find((m) => m.workspaceId === workspaceId && m.userId === userId);
  return m ? m.role : null;
}
function isWorkspaceMember(wsId, userId) { return !!memberRole(wsId, userId); }
function workspaceHead(wsId) { return (byId(db().workspaces, wsId) || {}).headId; }
// Department custom-role helpers. Roles are designed by the admin/head and
// assigned to each member (stored as deptRoleId on the membership record).
function deptRoleName(ws, roleId) { return (ws?.roles || []).find((r) => r.id === roleId)?.name || null; }
const canManageDept = (wsId, userId) => isAdmin(byId(db().users, userId)) || workspaceHead(wsId) === userId;

function visibleWorkspaces(userId) {
  if (isAdmin(byId(db().users, userId))) return db().workspaces.slice(); // admin sees all
  const ids = new Set(db().members.filter((m) => m.userId === userId).map((m) => m.workspaceId));
  return db().workspaces.filter((w) => ids.has(w.id));
}

const projectOf = (issue) => byId(db().projects, issue.projectId);
const projectMembers = (pId) => db().projectMembers.filter((m) => m.projectId === pId);
const isProjectMember = (pId, uId) => projectMembers(pId).some((m) => m.userId === uId);
const isProjectHead = (pId, uId) => isAdmin(byId(db().users, uId)) // admin acts as head everywhere
  || projectMembers(pId).some((m) => m.userId === uId && m.role === 'head')
  || (byId(db().projects, pId) || {}).headId === uId;
// A "lead" is the head OR a vice head — both can manage the project and sign off Done.
const isProjectLead = (pId, uId) => isProjectHead(pId, uId)
  || projectMembers(pId).some((m) => m.userId === uId && m.role === 'vice');
const myProjectRole = (pId, uId) => isAdmin(byId(db().users, uId)) ? 'head'
  : ((projectMembers(pId).find((m) => m.userId === uId) || {}).role || 'viewer');

// Streak: consecutive weekdays (Mon–Fri) ending today/most-recent that have activity.
function computeStreak(user) {
  if (!user?.activeDays?.length) return 0;
  const set = new Set(user.activeDays);
  const d = new Date();
  let streak = 0;
  // Skip weekend at the start so a Sat/Sun visit doesn't break a Fri streak.
  for (let i = 0; i < 400; i++) {
    const day = d.getDay();
    if (day !== 0 && day !== 6) {
      const ds = d.toISOString().slice(0, 10);
      if (set.has(ds)) streak++;
      else if (streak > 0 || ds < (user.joinedAt || '').slice(0, 10)) break;
      else break;
    }
    d.setDate(d.getDate() - 1);
  }
  return streak;
}
// Record that a user was active today (grows streaks as the app is used).
function touchActive(userId) {
  const u = byId(db().users, userId);
  if (!u) return;
  u.activeDays = u.activeDays || [];
  if (!u.activeDays.includes(todayStr())) u.activeDays.push(todayStr());
}

const publicUser = (u) => u && {
  id: u.id, name: u.name, email: u.email, color: u.color, title: u.title,
  department: u.department, streak: computeStreak(u), admin: !!u.admin,
};

function logActivity(issueId, type, field = null, from = null, to = null, actorId = null) {
  const actor = actorId || db().meta.currentUserId;
  const entry = { id: uid(), issueId, actorId: actor, type, field, from, to, createdAt: now() };
  db().activity.push(entry);
  touchActive(actor);
  return entry;
}
function notify(userId, o) {
  if (!userId) return;
  if (userId === db().meta.currentUserId && o.allowSelf !== true) return; // don't notify yourself
  db().notifications.push({ id: uid(), userId, read: false, createdAt: now(), actorId: o.actorId ?? db().meta.currentUserId, type: o.type, text: o.text, issueId: o.issueId || null, projectId: o.projectId || null });
}

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const requireAuth = (req, res, next) => { if (!currentUser()) return res.status(401).json({ error: 'Not signed in' }); next(); };

// ---------------------------------------------------------------------------
// Auth & session
// ---------------------------------------------------------------------------
app.post('/api/auth/login', wrap((req, res) => {
  const { email, password } = req.body;
  const u = db().users.find((x) => x.email.toLowerCase() === (email || '').toLowerCase().trim());
  if (!u || u.password !== password) return res.status(401).json({ error: 'Wrong email or password.' });
  db().meta.currentUserId = u.id;
  touchActive(u.id);
  acceptPendingInvites(u);
  save();
  res.json({ me: publicUser(u) });
}));

app.post('/api/auth/signup', wrap((req, res) => {
  const { name, email, password, departmentId } = req.body;
  if (!name?.trim() || !email?.trim() || !password) return res.status(400).json({ error: 'Name, email and password are required.' });
  if (db().users.some((x) => x.email.toLowerCase() === email.toLowerCase().trim())) return res.status(409).json({ error: 'An account with that email already exists.' });
  const colors = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6', '#ef4444'];
  const u = {
    id: uid(), name: name.trim(), email: email.toLowerCase().trim(), password,
    color: colors[db().users.length % colors.length], title: 'Member',
    department: null, bio: '', joinedAt: now(), activeDays: [todayStr()],
  };
  db().users.push(u);
  db().meta.currentUserId = u.id;

  // Department choice: open → join now; restricted → create a request to the head.
  const dept = byId(db().workspaces, departmentId);
  let pending = false;
  if (dept) {
    if (dept.openJoin) {
      db().members.push({ workspaceId: dept.id, userId: u.id, role: 'Member' });
      u.department = dept.id;
    } else {
      const reqId = uid();
      db().joinRequests.push({ id: reqId, scope: 'department', targetId: dept.id, userId: u.id, message: 'New signup requesting access', status: 'pending', createdAt: now() });
      notify(workspaceHead(dept.id), { type: 'join_request', actorId: u.id, text: `${u.name} requested to join ${dept.name}`, projectId: null });
      pending = true;
    }
  }
  acceptPendingInvites(u);
  save();
  res.status(201).json({ me: publicUser(u), pendingDepartment: pending ? dept.name : null });
}));

app.post('/api/auth/logout', wrap((req, res) => { db().meta.currentUserId = null; save(); res.json({ ok: true }); }));

// Auto-join any projects a user was invited to by email.
function acceptPendingInvites(u) {
  const mine = db().invites.filter((i) => i.status === 'pending' && i.email.toLowerCase() === u.email.toLowerCase());
  for (const inv of mine) {
    const project = byId(db().projects, inv.projectId);
    if (!project) { inv.status = 'expired'; continue; }
    if (!isWorkspaceMember(project.workspaceId, u.id)) db().members.push({ workspaceId: project.workspaceId, userId: u.id, role: 'Member' });
    if (!isProjectMember(project.id, u.id)) db().projectMembers.push({ projectId: project.id, userId: u.id, role: inv.role === 'vice' ? 'vice' : 'member' });
    // Apply the title chosen at invite time, but don't overwrite one they already set.
    if (inv.title && inv.title !== 'Member' && (!u.title || u.title === 'Member')) u.title = inv.title;
    if (!u.department) u.department = project.workspaceId;
    inv.status = 'accepted';
    notify(inv.invitedBy, { type: 'invite_accepted', actorId: u.id, text: `${u.name} accepted your invite to ${project.name}`, projectId: project.id });
  }
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------
app.get('/api/bootstrap', wrap((req, res) => {
  const me = currentUser();
  if (!me) return res.json({ me: null, departments: publicDepartments(null) });
  touchActive(me.id);
  res.json({
    me: publicUser(me),
    users: db().users.map(publicUser),
    workspaces: visibleWorkspaces(me.id).map((w) => ({ ...w, role: memberRole(w.id, me.id), isHead: w.headId === me.id, projectCount: db().projects.filter((p) => p.workspaceId === w.id).length })),
    departments: publicDepartments(me.id),
    labels: db().labels,
    unread: unreadCount(me.id),
  });
}));

function publicDepartments(userId) {
  return db().workspaces.map((w) => ({
    id: w.id, name: w.name, icon: w.icon, color: w.color, openJoin: w.openJoin,
    description: w.description, head: publicUser(byId(db().users, w.headId)),
    isMember: userId ? isWorkspaceMember(w.id, userId) : false,
    requested: userId ? db().joinRequests.some((r) => r.scope === 'department' && r.targetId === w.id && r.userId === userId && r.status === 'pending') : false,
    memberCount: db().members.filter((m) => m.workspaceId === w.id).length,
  }));
}

// Demo convenience: switch the acting user without a password.
app.post('/api/session/user', wrap((req, res) => {
  if (!byId(db().users, req.body.userId)) return res.status(404).json({ error: 'No such user' });
  db().meta.currentUserId = req.body.userId;
  touchActive(req.body.userId); save();
  res.json({ me: publicUser(currentUser()) });
}));

app.use('/api', requireAuth); // everything below needs a session

// ---------------------------------------------------------------------------
// Departments
// ---------------------------------------------------------------------------
app.get('/api/departments', wrap((req, res) => res.json(publicDepartments(currentUser().id))));

app.post('/api/departments/:wsId/join', wrap((req, res) => {
  const ws = byId(db().workspaces, req.params.wsId); const me = currentUser();
  if (!ws) return res.status(404).json({ error: 'Department not found' });
  if (isWorkspaceMember(ws.id, me.id)) return res.json({ joined: true });
  if (ws.openJoin) {
    db().members.push({ workspaceId: ws.id, userId: me.id, role: 'Member' });
    if (!me.department) me.department = ws.id;
    save();
    return res.json({ joined: true });
  }
  if (!db().joinRequests.some((r) => r.scope === 'department' && r.targetId === ws.id && r.userId === me.id && r.status === 'pending')) {
    db().joinRequests.push({ id: uid(), scope: 'department', targetId: ws.id, userId: me.id, message: req.body.message || '', status: 'pending', createdAt: now() });
    notify(ws.headId, { type: 'join_request', actorId: me.id, text: `${me.name} requested to join ${ws.name}` });
    save();
  }
  res.json({ requested: true });
}));

// Members of my department(s) — "see all profiles within your department".
app.get('/api/departments/:wsId/people', wrap((req, res) => {
  const ws = byId(db().workspaces, req.params.wsId);
  if (!ws) return res.status(404).json({ error: 'Department not found' });
  const me = currentUser().id;
  const people = db().members.filter((m) => m.workspaceId === ws.id).map((m) => ({
    ...publicUser(byId(db().users, m.userId)), role: m.role, isHead: ws.headId === m.userId,
    deptRoleId: m.deptRoleId || null, deptRole: deptRoleName(ws, m.deptRoleId),
  }));
  res.json({
    department: { id: ws.id, name: ws.name, icon: ws.icon, color: ws.color, isHead: ws.headId === me, canManage: canManageDept(ws.id, me) },
    roles: ws.roles || [], people,
  });
}));

// Department custom roles — designed by the admin/head, then assigned to members.
app.post('/api/departments/:wsId/roles', wrap((req, res) => {
  const ws = byId(db().workspaces, req.params.wsId); const me = currentUser();
  if (!ws) return res.status(404).json({ error: 'Department not found' });
  if (!canManageDept(ws.id, me.id)) return res.status(403).json({ error: 'Only the department head or an admin can manage roles.' });
  const name = (req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Role name is required.' });
  ws.roles = ws.roles || [];
  if (ws.roles.some((r) => r.name.toLowerCase() === name.toLowerCase())) return res.status(409).json({ error: 'That role already exists.' });
  const role = { id: uid(), name };
  ws.roles.push(role); save();
  res.status(201).json(role);
}));

app.delete('/api/departments/:wsId/roles/:roleId', wrap((req, res) => {
  const ws = byId(db().workspaces, req.params.wsId); const me = currentUser();
  if (!ws) return res.status(404).json({ error: 'Department not found' });
  if (!canManageDept(ws.id, me.id)) return res.status(403).json({ error: 'Only the department head or an admin can manage roles.' });
  ws.roles = (ws.roles || []).filter((r) => r.id !== req.params.roleId);
  for (const m of db().members) if (m.workspaceId === ws.id && m.deptRoleId === req.params.roleId) m.deptRoleId = null;
  save();
  res.json({ ok: true });
}));

// Assign (or clear, with roleId=null) a member's department role.
app.post('/api/departments/:wsId/members/:userId/dept-role', wrap((req, res) => {
  const ws = byId(db().workspaces, req.params.wsId); const me = currentUser();
  if (!ws) return res.status(404).json({ error: 'Department not found' });
  if (!canManageDept(ws.id, me.id)) return res.status(403).json({ error: 'Only the department head or an admin can assign roles.' });
  const m = db().members.find((x) => x.workspaceId === ws.id && x.userId === req.params.userId);
  if (!m) return res.status(404).json({ error: 'Not a member of this department.' });
  const roleId = req.body.roleId || null;
  if (roleId && !(ws.roles || []).some((r) => r.id === roleId)) return res.status(400).json({ error: 'Unknown role.' });
  m.deptRoleId = roleId;
  if (roleId) notify(m.userId, { type: 'invite', text: `${me.name} set your role in ${ws.name} to ${deptRoleName(ws, roleId)}` });
  save();
  res.json({ ok: true, deptRole: deptRoleName(ws, roleId) });
}));

// Join requests awaiting a head's decision (department or projects they lead).
app.get('/api/join-requests', wrap((req, res) => {
  const me = currentUser().id;
  const admin = isAdmin(currentUser());
  const out = db().joinRequests.filter((r) => r.status === 'pending').filter((r) => {
    if (admin) return true;
    if (r.scope === 'department') return workspaceHead(r.targetId) === me;
    return isProjectHead(r.targetId, me);
  }).map((r) => ({ ...r, user: publicUser(byId(db().users, r.userId)), target: targetName(r) }));
  res.json(out);
}));
function targetName(r) {
  if (r.scope === 'department') return (byId(db().workspaces, r.targetId) || {}).name;
  return (byId(db().projects, r.targetId) || {}).name;
}
app.post('/api/join-requests/:id/:decision', wrap((req, res) => {
  const r = byId(db().joinRequests, req.params.id); const me = currentUser().id;
  if (!r) return res.status(404).json({ error: 'Request not found' });
  const allowed = isAdmin(currentUser()) || (r.scope === 'department' ? workspaceHead(r.targetId) === me : isProjectLead(r.targetId, me));
  if (!allowed) return res.status(403).json({ error: 'Only the head can decide this.' });
  if (req.params.decision === 'approve') {
    if (r.scope === 'department') {
      if (!isWorkspaceMember(r.targetId, r.userId)) db().members.push({ workspaceId: r.targetId, userId: r.userId, role: 'Member' });
      const u = byId(db().users, r.userId); if (u && !u.department) u.department = r.targetId;
    } else {
      const project = byId(db().projects, r.targetId);
      if (!isWorkspaceMember(project.workspaceId, r.userId)) db().members.push({ workspaceId: project.workspaceId, userId: r.userId, role: 'Member' });
      if (!isProjectMember(project.id, r.userId)) db().projectMembers.push({ projectId: project.id, userId: r.userId, role: 'member' });
    }
    r.status = 'approved';
    notify(r.userId, { type: 'join_result', text: `Your request to join ${targetName(r)} was approved`, projectId: r.scope === 'project' ? r.targetId : null });
  } else {
    r.status = 'declined';
    notify(r.userId, { type: 'join_result', text: `Your request to join ${targetName(r)} was declined` });
  }
  save();
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------------
// Workspaces & projects
// ---------------------------------------------------------------------------
app.get('/api/workspaces/:wsId', wrap((req, res) => {
  const ws = byId(db().workspaces, req.params.wsId);
  if (!ws) return res.status(404).json({ error: 'Workspace not found' });
  res.json({ ...ws, role: memberRole(ws.id, currentUser().id), isHead: ws.headId === currentUser().id });
}));

app.get('/api/workspaces/:wsId/projects', wrap((req, res) => {
  res.json(db().projects.filter((p) => p.workspaceId === req.params.wsId).map(withProjectStats));
}));

app.post('/api/workspaces/:wsId/projects', wrap((req, res) => {
  const ws = byId(db().workspaces, req.params.wsId); const me = currentUser();
  if (!ws) return res.status(404).json({ error: 'Workspace not found' });
  const { name, key, description } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Project name is required' });
  const project = {
    id: uid(), workspaceId: ws.id, name: name.trim(),
    key: (key || name).replace(/[^a-zA-Z]/g, '').slice(0, 4).toUpperCase() || 'PROJ',
    description: description || '', leadId: me.id, headId: me.id, status: 'active', starred: false,
    issueTypes: ['Story', 'Bug', 'Task', 'Epic'],
    statuses: [{ id: 'backlog', name: 'Backlog', category: 'todo' }, { id: 'todo', name: 'To Do', category: 'todo' }, { id: 'inprogress', name: 'In Progress', category: 'inprogress' }, { id: 'review', name: 'In Review', category: 'inprogress' }, { id: 'done', name: 'Done', category: 'done' }],
  };
  db().projects.push(project);
  db().projectMembers.push({ projectId: project.id, userId: me.id, role: 'head' });
  save();
  res.status(201).json(withProjectStats(project));
}));

function withProjectStats(p) {
  const issues = db().issues.filter((i) => i.projectId === p.id && !i.parentId);
  const done = issues.filter((i) => statusCategory(p, i.status) === 'done').length;
  const me = currentUser();
  // Hide private sections from everyone except their creator (and admin).
  const customTabs = (p.customTabs || []).filter((t) => t.visibility !== 'private' || t.createdBy === me?.id || isAdmin(me));
  return { ...p, customTabs, lead: publicUser(byId(db().users, p.leadId)), head: publicUser(byId(db().users, p.headId)),
    memberCount: projectMembers(p.id).length, stats: { total: issues.length, done, open: issues.length - done } };
}
function statusCategory(project, statusId) { const s = (project.statuses || []).find((s) => s.id === statusId); return s ? s.category : 'todo'; }

app.get('/api/projects/:pId', wrap((req, res) => {
  const p = byId(db().projects, req.params.pId);
  if (!p) return res.status(404).json({ error: 'Project not found' });
  const me = currentUser().id;
  res.json({ ...withProjectStats(p), myRole: myProjectRole(p.id, me), iAmLead: isProjectLead(p.id, me) });
}));

app.get('/api/projects/:pId/issues', wrap((req, res) => {
  const p = byId(db().projects, req.params.pId);
  if (!p) return res.status(404).json({ error: 'Project not found' });
  res.json(db().issues.filter((i) => i.projectId === p.id).map(expandIssue));
}));

// ---- Project members & invites -------------------------------------------
app.get('/api/projects/:pId/members', wrap((req, res) => {
  const p = byId(db().projects, req.params.pId);
  if (!p) return res.status(404).json({ error: 'Project not found' });
  const me = currentUser().id;
  const order = { head: 0, vice: 1, member: 2 };
  res.json({
    iAmHead: isProjectHead(p.id, me), iAmLead: isProjectLead(p.id, me),
    members: projectMembers(p.id).map((m) => ({ ...publicUser(byId(db().users, m.userId)), role: m.role })).sort((a, b) => (order[a.role] ?? 9) - (order[b.role] ?? 9)),
    invites: db().invites.filter((i) => i.projectId === p.id && i.status === 'pending'),
    requests: db().joinRequests.filter((r) => r.scope === 'project' && r.targetId === p.id && r.status === 'pending').map((r) => ({ ...r, user: publicUser(byId(db().users, r.userId)) })),
  });
}));

// The project head assigns roles: head (transfers headship), vice head, or colleague.
app.post('/api/projects/:pId/members/:userId/role', wrap((req, res) => {
  const p = byId(db().projects, req.params.pId); const me = currentUser();
  if (!p) return res.status(404).json({ error: 'Project not found' });
  if (!isProjectHead(p.id, me.id)) return res.status(403).json({ error: 'Only the project head can change roles.' });
  const role = req.body.role;
  if (!['head', 'vice', 'member'].includes(role)) return res.status(400).json({ error: 'Invalid role' });
  const target = projectMembers(p.id).find((m) => m.userId === req.params.userId);
  if (!target) return res.status(404).json({ error: 'Not a project member' });
  if (req.params.userId === p.headId && role !== 'head') return res.status(400).json({ error: 'Make someone else head first to step down.' });
  if (role === 'head') {
    const cur = projectMembers(p.id).find((m) => m.role === 'head'); if (cur) cur.role = 'vice';
    target.role = 'head'; p.headId = target.userId; p.leadId = target.userId;
    notify(target.userId, { type: 'invite', text: `${me.name} made you head of ${p.name}`, projectId: p.id });
  } else {
    target.role = role;
    notify(target.userId, { type: 'invite', text: `${me.name} set your role in ${p.name} to ${role === 'vice' ? 'vice head' : 'colleague'}`, projectId: p.id });
  }
  save();
  res.json({ ok: true });
}));

app.post('/api/projects/:pId/invite', wrap((req, res) => {
  const p = byId(db().projects, req.params.pId); const me = currentUser();
  if (!p) return res.status(404).json({ error: 'Project not found' });
  if (!isProjectLead(p.id, me.id)) return res.status(403).json({ error: 'Only the project head or vice head can invite people.' });
  const email = (req.body.email || '').toLowerCase().trim();
  if (!email) return res.status(400).json({ error: 'Email is required' });
  // You can invite as a colleague or vice head; headship is transferred separately
  // (via the role endpoint) so the old head is properly demoted.
  const validRoles = ['vice', 'member'];
  const role = validRoles.includes(req.body.role) ? req.body.role : 'member';
  // Optional job title (what they *are*, separate from the permission role).
  const title = (req.body.title || '').toString().trim() || null;
  const existing = db().users.find((u) => u.email.toLowerCase() === email);
  if (existing) {
    if (!isWorkspaceMember(p.workspaceId, existing.id)) db().members.push({ workspaceId: p.workspaceId, userId: existing.id, role: 'Member' });
    if (!isProjectMember(p.id, existing.id)) db().projectMembers.push({ projectId: p.id, userId: existing.id, role });
    // Only set a title if they haven't given themselves one — never clobber a real profile.
    if (title && title !== 'Member' && (!existing.title || existing.title === 'Member')) existing.title = title;
    notify(existing.id, { type: 'invite', text: `${me.name} added you to ${p.name}`, projectId: p.id });
    save();
    return res.json({ added: true, user: publicUser(existing) });
  }
  // No account yet → store invite (with the chosen title); it's claimed automatically when they sign up.
  db().invites.push({ id: uid(), projectId: p.id, email, role, title, invitedBy: me.id, status: 'pending', createdAt: now() });
  save();
  res.json({ invited: true, email });
}));

app.post('/api/projects/:pId/request-join', wrap((req, res) => {
  const p = byId(db().projects, req.params.pId); const me = currentUser();
  if (!p) return res.status(404).json({ error: 'Project not found' });
  if (isProjectMember(p.id, me.id)) return res.json({ alreadyMember: true });
  if (!db().joinRequests.some((r) => r.scope === 'project' && r.targetId === p.id && r.userId === me.id && r.status === 'pending')) {
    db().joinRequests.push({ id: uid(), scope: 'project', targetId: p.id, userId: me.id, message: req.body.message || '', status: 'pending', createdAt: now() });
    notify(p.headId, { type: 'join_request', actorId: me.id, text: `${me.name} requested to join ${p.name}`, projectId: p.id });
    save();
  }
  res.json({ requested: true });
}));

app.post('/api/projects/:pId/members/:userId/remove', wrap((req, res) => {
  const p = byId(db().projects, req.params.pId); const me = currentUser();
  if (!p) return res.status(404).json({ error: 'Project not found' });
  if (!isProjectLead(p.id, me.id)) return res.status(403).json({ error: 'Only project leads can remove members.' });
  if (req.params.userId === p.headId) return res.status(400).json({ error: 'You cannot remove the project head.' });
  const target = projectMembers(p.id).find((m) => m.userId === req.params.userId);
  if (target && target.role === 'vice' && !isProjectHead(p.id, me.id)) return res.status(403).json({ error: 'Only the project head can remove a vice head.' });
  db().projectMembers = db().projectMembers.filter((m) => !(m.projectId === p.id && m.userId === req.params.userId));
  save();
  res.json({ ok: true });
}));

// ---- Sprints & reports ----------------------------------------------------
app.get('/api/projects/:pId/sprints', wrap((req, res) => res.json(db().sprints.filter((s) => s.projectId === req.params.pId))));
app.post('/api/projects/:pId/sprints', wrap((req, res) => {
  const p = byId(db().projects, req.params.pId);
  if (!p) return res.status(404).json({ error: 'Project not found' });
  const s = { id: uid(), projectId: p.id, name: req.body.name || `${p.key} Sprint`, goal: req.body.goal || '', status: 'planned', startDate: req.body.startDate || null, endDate: req.body.endDate || null };
  db().sprints.push(s); save(); res.status(201).json(s);
}));
app.patch('/api/sprints/:sId', wrap((req, res) => {
  const s = byId(db().sprints, req.params.sId);
  if (!s) return res.status(404).json({ error: 'Sprint not found' });
  Object.assign(s, req.body); save(); res.json(s);
}));

app.get('/api/projects/:pId/reports', wrap((req, res) => {
  const p = byId(db().projects, req.params.pId);
  if (!p) return res.status(404).json({ error: 'Project not found' });
  const issues = db().issues.filter((i) => i.projectId === p.id);
  const byStatus = {}; for (const s of p.statuses) byStatus[s.id] = 0;
  const byPriority = { urgent: 0, high: 0, medium: 0, low: 0 };
  const byAssignee = {}; let points = { total: 0, done: 0 };
  for (const i of issues) {
    byStatus[i.status] = (byStatus[i.status] || 0) + 1;
    byPriority[i.priority] = (byPriority[i.priority] || 0) + 1;
    const aId = i.assigneeId || 'unassigned';
    byAssignee[aId] = byAssignee[aId] || { open: 0, done: 0 };
    statusCategory(p, i.status) === 'done' ? byAssignee[aId].done++ : byAssignee[aId].open++;
    points.total += i.storyPoints || 0;
    if (statusCategory(p, i.status) === 'done') points.done += i.storyPoints || 0;
  }
  res.json({ project: { id: p.id, name: p.name, key: p.key, statuses: p.statuses }, total: issues.length, byStatus, byPriority, points,
    workload: Object.entries(byAssignee).map(([id, v]) => ({ user: id === 'unassigned' ? null : publicUser(byId(db().users, id)), ...v })) });
}));

// ---------------------------------------------------------------------------
// Project detail: edit, custom tabs, docs, forms (powers the project tab bar)
// ---------------------------------------------------------------------------
const docsArr = () => db().docs || (db().docs = []);
const formsArr = () => db().forms || (db().forms = []);
function ensureExtras(p) { if (!p.customTabs) p.customTabs = []; if (p.summary == null) p.summary = ''; if (p.repoUrl === undefined) p.repoUrl = null; return p; }

app.patch('/api/projects/:pId', wrap((req, res) => {
  const p = byId(db().projects, req.params.pId);
  if (!p) return res.status(404).json({ error: 'Project not found' });
  if (!isProjectLead(p.id, currentUser().id)) return res.status(403).json({ error: 'Only the project head or vice head can edit project details.' });
  for (const k of ['name', 'description', 'summary', 'repoUrl']) if (k in req.body) p[k] = req.body[k];
  save();
  res.json(withProjectStats(p));
}));

// Recent activity across all of a project's issues (powers the Summary feed).
app.get('/api/projects/:pId/activity', wrap((req, res) => {
  const p = byId(db().projects, req.params.pId);
  if (!p) return res.status(404).json({ error: 'Project not found' });
  const issueIds = new Set(db().issues.filter((i) => i.projectId === p.id).map((i) => i.id));
  const acts = db().activity.filter((a) => issueIds.has(a.issueId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 40)
    .map((a) => { const iss = byId(db().issues, a.issueId); return { ...a, actor: publicUser(byId(db().users, a.actorId)), issue: iss ? { id: iss.id, key: iss.key, title: iss.title, status: iss.status, type: iss.type } : null }; });
  res.json(acts);
}));

app.post('/api/projects/:pId/tabs', wrap((req, res) => {
  const p = byId(db().projects, req.params.pId); const me = currentUser();
  if (!p) return res.status(404).json({ error: 'Project not found' });
  if (!isProjectMember(p.id, me.id) && !isAdmin(me)) return res.status(403).json({ error: 'Join the project to add a section.' });
  ensureExtras(p);
  const tab = { id: uid(), name: (req.body.name || 'New section').slice(0, 30), icon: req.body.icon || '📄', body: '',
    visibility: req.body.visibility === 'private' ? 'private' : 'public', createdBy: me.id, widgets: [] };
  p.customTabs.push(tab); save();
  res.status(201).json(tab);
}));
const canEditTab = (p, tab, uId) => tab.createdBy === uId || isProjectLead(p.id, uId);
app.patch('/api/projects/:pId/tabs/:tabId', wrap((req, res) => {
  const p = byId(db().projects, req.params.pId); if (!p) return res.status(404).json({ error: 'Project not found' });
  ensureExtras(p); const tab = p.customTabs.find((t) => t.id === req.params.tabId);
  if (!tab) return res.status(404).json({ error: 'Section not found' });
  if (!canEditTab(p, tab, currentUser().id)) return res.status(403).json({ error: 'You cannot edit this section.' });
  for (const k of ['name', 'icon', 'body', 'widgets', 'visibility']) if (k in req.body) tab[k] = req.body[k];
  save(); res.json(tab);
}));
app.delete('/api/projects/:pId/tabs/:tabId', wrap((req, res) => {
  const p = byId(db().projects, req.params.pId); if (!p) return res.status(404).json({ error: 'Project not found' });
  ensureExtras(p); const tab = p.customTabs.find((t) => t.id === req.params.tabId);
  if (tab && !canEditTab(p, tab, currentUser().id)) return res.status(403).json({ error: 'You cannot delete this section.' });
  p.customTabs = p.customTabs.filter((t) => t.id !== req.params.tabId); save(); res.json({ ok: true });
}));

// ---- Docs (per-project pages) ----
const publicDoc = (d) => ({ ...d, author: publicUser(byId(db().users, d.authorId)) });
app.get('/api/projects/:pId/docs', wrap((req, res) => res.json(docsArr().filter((d) => d.projectId === req.params.pId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(publicDoc))));
app.post('/api/projects/:pId/docs', wrap((req, res) => {
  const p = byId(db().projects, req.params.pId); if (!p) return res.status(404).json({ error: 'Project not found' });
  const d = { id: uid(), projectId: p.id, title: (req.body.title || 'Untitled').trim(), body: req.body.body || '', authorId: currentUser().id, createdAt: now(), updatedAt: now() };
  docsArr().push(d); save(); res.status(201).json(publicDoc(d));
}));
app.get('/api/docs/:id', wrap((req, res) => { const d = byId(docsArr(), req.params.id); if (!d) return res.status(404).json({ error: 'Doc not found' }); res.json(publicDoc(d)); }));
app.patch('/api/docs/:id', wrap((req, res) => { const d = byId(docsArr(), req.params.id); if (!d) return res.status(404).json({ error: 'Doc not found' }); for (const k of ['title', 'body']) if (k in req.body) d[k] = req.body[k]; d.updatedAt = now(); save(); res.json(publicDoc(d)); }));
app.delete('/api/docs/:id', wrap((req, res) => { db().docs = docsArr().filter((d) => d.id !== req.params.id); save(); res.json({ ok: true }); }));

// ---- Forms (intake → issues) ----
const publicForm = (f) => ({ ...f, creator: publicUser(byId(db().users, f.createdBy)), submissions: db().issues.filter((i) => i.formId === f.id).length });
app.get('/api/projects/:pId/forms', wrap((req, res) => res.json(formsArr().filter((f) => f.projectId === req.params.pId).map(publicForm))));
app.post('/api/projects/:pId/forms', wrap((req, res) => {
  const p = byId(db().projects, req.params.pId); if (!p) return res.status(404).json({ error: 'Project not found' });
  const f = { id: uid(), projectId: p.id, title: (req.body.title || 'New form').trim(), description: req.body.description || '', fields: req.body.fields || [], published: !!req.body.published, createdBy: currentUser().id, createdAt: now() };
  formsArr().push(f); save(); res.status(201).json(publicForm(f));
}));
app.get('/api/forms/:id', wrap((req, res) => { const f = byId(formsArr(), req.params.id); if (!f) return res.status(404).json({ error: 'Form not found' }); res.json(publicForm(f)); }));
app.patch('/api/forms/:id', wrap((req, res) => { const f = byId(formsArr(), req.params.id); if (!f) return res.status(404).json({ error: 'Form not found' }); for (const k of ['title', 'description', 'fields', 'published']) if (k in req.body) f[k] = req.body[k]; save(); res.json(publicForm(f)); }));
app.delete('/api/forms/:id', wrap((req, res) => { db().forms = formsArr().filter((f) => f.id !== req.params.id); save(); res.json({ ok: true }); }));
app.post('/api/forms/:id/submit', wrap((req, res) => {
  const f = byId(formsArr(), req.params.id); if (!f) return res.status(404).json({ error: 'Form not found' });
  const p = byId(db().projects, f.projectId); if (!p) return res.status(404).json({ error: 'Project not found' });
  const answers = req.body.answers || {};
  for (const fld of f.fields) if (fld.required && !(answers[fld.id] || '').toString().trim()) return res.status(400).json({ error: `"${fld.label}" is required` });
  const title = (answers[f.fields[0]?.id] || f.title).toString().slice(0, 140);
  const desc = f.fields.map((fld) => `${fld.label}: ${answers[fld.id] || '—'}`).join('\n');
  const nums = db().issues.filter((i) => i.projectId === p.id).map((i) => parseInt(i.key.split('-')[1], 10) || 0);
  const issue = { id: uid(), key: `${p.key}-${(nums.length ? Math.max(...nums) : 0) + 1}`, projectId: p.id, title, description: desc, type: p.issueTypes[0], status: 'backlog', priority: 'medium', assigneeId: null, reporterId: currentUser().id, labels: [], storyPoints: null, sprintId: null, parentId: null, dueDate: null, summary: null, formId: f.id, order: 0, createdAt: now(), updatedAt: now() };
  db().issues.push(issue); logActivity(issue.id, 'created'); save();
  res.status(201).json({ ok: true, issueKey: issue.key, issueId: issue.id });
}));

// ---------------------------------------------------------------------------
// Issues
// ---------------------------------------------------------------------------
function expandIssue(i) {
  return { ...i,
    assignee: publicUser(byId(db().users, i.assigneeId)), reporter: publicUser(byId(db().users, i.reporterId)),
    labelObjs: (i.labels || []).map((id) => byId(db().labels, id)).filter(Boolean),
    subtaskCount: db().issues.filter((c) => c.parentId === i.id).length,
    commentCount: db().comments.filter((c) => c.issueId === i.id).length };
}

app.get('/api/issues/:id', wrap((req, res) => {
  const i = byId(db().issues, req.params.id);
  if (!i) return res.status(404).json({ error: 'Issue not found' });
  const p = projectOf(i);
  const subtasks = db().issues.filter((c) => c.parentId === i.id).map(expandIssue);
  const comments = db().comments.filter((c) => c.issueId === i.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((c) => ({ ...c, author: publicUser(byId(db().users, c.authorId)) }));
  const activity = db().activity.filter((a) => a.issueId === i.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((a) => ({ ...a, actor: publicUser(byId(db().users, a.actorId)) }));
  const parent = i.parentId ? expandIssue(byId(db().issues, i.parentId)) : null;
  res.json({ ...expandIssue(i),
    project: { id: p.id, name: p.name, key: p.key, statuses: p.statuses, issueTypes: p.issueTypes, headId: p.headId, workspaceId: p.workspaceId },
    iAmHead: isProjectHead(p.id, currentUser().id), iAmLead: isProjectLead(p.id, currentUser().id), parent, subtasks, comments, activity,
    files: db().files.filter((f) => f.issueId === i.id).map(publicFile) });
}));

app.post('/api/projects/:pId/issues', wrap((req, res) => {
  const p = byId(db().projects, req.params.pId);
  if (!p) return res.status(404).json({ error: 'Project not found' });
  const b = req.body;
  if (!b.title?.trim()) return res.status(400).json({ error: 'Title is required' });
  const nums = db().issues.filter((i) => i.projectId === p.id).map((i) => parseInt(i.key.split('-')[1], 10) || 0);
  const issue = { id: uid(), key: `${p.key}-${(nums.length ? Math.max(...nums) : 0) + 1}`, projectId: p.id,
    title: b.title.trim(), description: b.description || '', type: b.type || p.issueTypes[0], status: b.status || 'todo',
    priority: b.priority || 'medium', assigneeId: b.assigneeId || null, reporterId: currentUser().id,
    labels: b.labels || [], storyPoints: b.storyPoints ?? null, sprintId: b.sprintId || null, parentId: b.parentId || null,
    dueDate: b.dueDate || null, summary: null, order: db().issues.filter((i) => i.projectId === p.id && i.status === (b.status || 'todo')).length,
    startedAt: null, completedAt: null, createdAt: now(), updatedAt: now() };
  db().issues.push(issue);
  logActivity(issue.id, 'created');
  if (issue.assigneeId) notify(issue.assigneeId, { type: 'assigned', text: `${currentUser().name} assigned you`, issueId: issue.id, projectId: p.id });
  save();
  res.status(201).json(expandIssue(issue));
}));

const EDITABLE = ['title', 'description', 'type', 'priority', 'assigneeId', 'labels', 'storyPoints', 'sprintId', 'dueDate', 'order', 'parentId'];

app.patch('/api/issues/:id', wrap((req, res) => {
  const i = byId(db().issues, req.params.id); const me = currentUser();
  if (!i) return res.status(404).json({ error: 'Issue not found' });
  const p = projectOf(i);

  // --- Status changes carry workflow rules ---
  if ('status' in req.body && req.body.status !== i.status) {
    const target = req.body.status;
    const targetCat = statusCategory(p, target);
    const lead = isProjectLead(p.id, me.id);
    // Only the project head or vice head may move an issue into a "done" status.
    if (targetCat === 'done' && !lead) return res.status(403).json({ error: 'Only the project head or vice head can mark a task Done.' });
    const from = i.status;
    const fromCat = statusCategory(p, from);
    i.status = target;
    logActivity(i.id, 'status', 'status', from, target);
    // Track when work actually started and finished, for the calendar.
    // First move into an in-progress status stamps startedAt; reaching done
    // stamps completedAt (and backfills startedAt if it skipped straight there).
    if (targetCat === 'inprogress' && !i.startedAt) i.startedAt = now();
    if (targetCat === 'done') {
      if (!i.startedAt) i.startedAt = now();
      i.completedAt = now();
    } else if (fromCat === 'done') {
      i.completedAt = null; // reopened — it's no longer finished
    }
    if (target === 'review') {
      notify(p.headId, { type: 'review', text: `${me.name} moved to review`, issueId: i.id, projectId: p.id });
    }
    if (targetCat === 'done') {
      i.summary = buildSummary(i, p);
      logActivity(i.id, 'summary');
      notify(i.assigneeId, { type: 'task_summary', text: `Task completed — summary ready`, issueId: i.id, projectId: p.id });
      notify(i.reporterId, { type: 'task_summary', text: `${me.name} completed`, issueId: i.id, projectId: p.id });
    }
  }

  for (const [k, v] of Object.entries(req.body)) {
    if (!EDITABLE.includes(k)) continue;
    if (JSON.stringify(i[k]) === JSON.stringify(v)) continue;
    if (['assigneeId', 'priority', 'type', 'sprintId'].includes(k)) logActivity(i.id, 'updated', k, i[k], v);
    if (k === 'assigneeId' && v) notify(v, { type: 'assigned', text: `${me.name} assigned you`, issueId: i.id, projectId: p.id });
    i[k] = v;
  }
  i.updatedAt = now();
  save();
  res.json(expandIssue(i));
}));

// A short auto-generated completion summary when a task is marked Done.
function buildSummary(i, p) {
  const assignee = byId(db().users, i.assigneeId);
  const days = Math.max(1, Math.round((Date.now() - new Date(i.createdAt)) / 86400000));
  const subtasks = db().issues.filter((s) => s.parentId === i.id);
  const subDone = subtasks.filter((s) => statusCategory(p, s.status) === 'done').length;
  const comments = db().comments.filter((c) => c.issueId === i.id).length;
  const parts = [
    `“${i.title}” (${i.key}) was completed by ${assignee ? assignee.name : 'an unassigned member'}.`,
    `It was a ${i.priority}-priority ${i.type}${i.storyPoints ? ` worth ${i.storyPoints} points` : ''}, open for ${days} day${days === 1 ? '' : 's'}.`,
  ];
  if (subtasks.length) parts.push(`${subDone}/${subtasks.length} subtasks were finished.`);
  if (comments) parts.push(`${comments} comment${comments === 1 ? '' : 's'} were left during the work.`);
  return parts.join(' ');
}

app.delete('/api/issues/:id', wrap((req, res) => {
  const i = byId(db().issues, req.params.id);
  if (!i) return res.status(404).json({ error: 'Issue not found' });
  db().issues = db().issues.filter((x) => x.id !== i.id && x.parentId !== i.id);
  db().comments = db().comments.filter((c) => c.issueId !== i.id);
  db().activity = db().activity.filter((a) => a.issueId !== i.id);
  save(); res.json({ ok: true });
}));

app.post('/api/issues/:id/comments', wrap((req, res) => {
  const i = byId(db().issues, req.params.id); const me = currentUser(); const p = projectOf(i);
  if (!i) return res.status(404).json({ error: 'Issue not found' });
  if (!req.body.body?.trim()) return res.status(400).json({ error: 'Comment cannot be empty' });
  const c = { id: uid(), issueId: i.id, authorId: me.id, body: req.body.body.trim(), createdAt: now() };
  db().comments.push(c);
  logActivity(i.id, 'commented');
  // Notify the people "in" this task: assignee, reporter and prior commenters.
  const participants = new Set([i.assigneeId, i.reporterId, ...db().comments.filter((x) => x.issueId === i.id).map((x) => x.authorId)]);
  participants.delete(me.id);
  for (const uid2 of participants) notify(uid2, { type: 'comment', text: `${me.name} commented on`, issueId: i.id, projectId: p.id });
  // @mentions
  for (const u of db().users) if (c.body.includes('@' + u.name) && u.id !== me.id) notify(u.id, { type: 'mention', text: `${me.name} mentioned you on`, issueId: i.id, projectId: p.id });
  save();
  res.status(201).json({ ...c, author: publicUser(me) });
}));

// ---------------------------------------------------------------------------
// Files (project file holder + issue attachments)
// ---------------------------------------------------------------------------
function publicFile(f) {
  const iss = f.issueId ? byId(db().issues, f.issueId) : null;
  return { id: f.id, name: f.name, type: f.type, size: f.size, issueId: f.issueId || null,
    issue: iss ? { id: iss.id, key: iss.key, title: iss.title } : null,
    projectId: f.projectId, createdAt: f.createdAt, uploader: publicUser(byId(db().users, f.uploaderId)) };
}

// All files for a project — project-level AND task attachments (one storage).
app.get('/api/projects/:pId/files', wrap((req, res) => res.json(db().files.filter((f) => f.projectId === req.params.pId).map(publicFile))));

app.post('/api/projects/:pId/files', wrap((req, res) => {
  const p = byId(db().projects, req.params.pId); const me = currentUser();
  if (!p) return res.status(404).json({ error: 'Project not found' });
  const { name, type, dataBase64, issueId } = req.body;
  if (!name || !dataBase64) return res.status(400).json({ error: 'A file name and contents are required.' });
  const buf = Buffer.from(dataBase64, 'base64');
  if (buf.length > 3 * 1024 * 1024) return res.status(413).json({ error: 'File is too large (max 3 MB in this demo).' });
  const fid = uid();
  const stored = `${fid}__${name.replace(/[^\w.\-]/g, '_')}`;
  fs.writeFileSync(path.join(FILES_DIR, stored), buf);
  const f = { id: fid, projectId: p.id, issueId: issueId || null, name, type: type || 'application/octet-stream', size: buf.length, uploaderId: me.id, stored, createdAt: now() };
  db().files.push(f); save();
  res.status(201).json(publicFile(f));
}));

app.get('/api/files/:id/download', wrap((req, res) => {
  const f = byId(db().files, req.params.id);
  if (!f) return res.status(404).json({ error: 'File not found' });
  res.setHeader('Content-Disposition', `inline; filename="${f.name.replace(/"/g, '')}"`);
  res.setHeader('Content-Type', f.type || 'application/octet-stream');
  res.sendFile(path.join(FILES_DIR, f.stored));
}));

app.delete('/api/files/:id', wrap((req, res) => {
  const f = byId(db().files, req.params.id); const me = currentUser();
  if (!f) return res.status(404).json({ error: 'File not found' });
  if (f.uploaderId !== me.id && !isProjectLead(f.projectId, me.id)) return res.status(403).json({ error: 'Only the uploader or a project lead can delete this file.' });
  try { fs.unlinkSync(path.join(FILES_DIR, f.stored)); } catch {}
  db().files = db().files.filter((x) => x.id !== f.id); save();
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
function overdueNotifs(userId) {
  return db().issues.filter((i) => i.assigneeId === userId && i.dueDate && new Date(i.dueDate) < new Date(new Date().toDateString()) && statusCategory(projectOf(i), i.status) !== 'done')
    .map((i) => ({ id: 'ov_' + i.id, userId, read: false, computed: true, type: 'overdue', text: 'You are overdue on', issueId: i.id, projectId: i.projectId, actorId: null, createdAt: i.dueDate }));
}
function unreadCount(userId) {
  return db().notifications.filter((n) => n.userId === userId && !n.read).length + overdueNotifs(userId).length;
}

const pinsArr = () => db().pins || (db().pins = []);

app.get('/api/notifications', wrap((req, res) => {
  const me = currentUser().id;
  const pinned = new Set(pinsArr().filter((p) => p.userId === me).map((p) => p.notifId));
  const stored = db().notifications.filter((n) => n.userId === me);
  const all = [...overdueNotifs(me), ...stored].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  res.json(all.map((n) => {
    const iss = n.issueId ? byId(db().issues, n.issueId) : null;
    return { ...n, pinned: pinned.has(n.id), actor: publicUser(byId(db().users, n.actorId)), issue: iss ? { id: iss.id, key: iss.key, title: iss.title } : null };
  }));
}));

// Toggle pin (works for stored notifications and computed "overdue" ones alike).
app.post('/api/notifications/:id/pin', wrap((req, res) => {
  const me = currentUser().id;
  const arr = pinsArr();
  const idx = arr.findIndex((p) => p.userId === me && p.notifId === req.params.id);
  if (idx >= 0) arr.splice(idx, 1); else arr.push({ userId: me, notifId: req.params.id });
  save();
  res.json({ ok: true, pinned: idx < 0 });
}));

app.post('/api/notifications/:id/read', wrap((req, res) => {
  const n = byId(db().notifications, req.params.id);
  if (n && n.userId === currentUser().id) { n.read = true; save(); }
  res.json({ ok: true, unread: unreadCount(currentUser().id) });
}));
app.post('/api/notifications/read-all', wrap((req, res) => {
  db().notifications.forEach((n) => { if (n.userId === currentUser().id) n.read = true; });
  save(); res.json({ ok: true, unread: unreadCount(currentUser().id) });
}));

// ---------------------------------------------------------------------------
// Direct messages (with file attachments — new uploads or shared project files)
// ---------------------------------------------------------------------------
const msgsArr = () => db().messages || (db().messages = []);

function publicMessage(m) {
  const f = m.fileId ? byId(db().files, m.fileId) : null;
  return { id: m.id, fromId: m.fromId, toId: m.toId, body: m.body, createdAt: m.createdAt, read: !!m.read,
    file: f ? { id: f.id, name: f.name, type: f.type, size: f.size } : null };
}

// My conversations, newest first, plus the list of people I can message.
app.get('/api/messages', wrap((req, res) => {
  const me = currentUser().id;
  const threads = {};
  for (const m of msgsArr()) {
    if (m.fromId !== me && m.toId !== me) continue;
    const other = m.fromId === me ? m.toId : m.fromId;
    (threads[other] ||= []).push(publicMessage(m));
  }
  const list = Object.entries(threads).map(([otherId, msgs]) => {
    msgs.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return { user: publicUser(byId(db().users, otherId)), messages: msgs,
      last: msgs[msgs.length - 1], unread: msgs.filter((x) => x.toId === me && !x.read).length };
  }).filter((t) => t.user).sort((a, b) => (b.last?.createdAt || '').localeCompare(a.last?.createdAt || ''));
  res.json({ threads: list, contacts: db().users.filter((u) => u.id !== me).map(publicUser) });
}));

// Send a message. Body: { toId, body, fileId? (share an existing file) | file? (upload new) }
app.post('/api/messages', wrap((req, res) => {
  const me = currentUser();
  const to = byId(db().users, req.body.toId);
  if (!to) return res.status(404).json({ error: 'Recipient not found' });
  if (to.id === me.id) return res.status(400).json({ error: "You can't message yourself." });

  let fileId = null;
  if (req.body.fileId) {
    const f = byId(db().files, req.body.fileId);
    if (!f) return res.status(404).json({ error: 'That file no longer exists.' });
    fileId = f.id; // share a file already stored in a project's Files
  } else if (req.body.file) {
    const { name, type, dataBase64 } = req.body.file;
    if (!name || !dataBase64) return res.status(400).json({ error: 'The attachment is missing a name or contents.' });
    const buf = Buffer.from(dataBase64, 'base64');
    if (buf.length > 3 * 1024 * 1024) return res.status(413).json({ error: 'File is too large (max 3 MB in this demo).' });
    fileId = uid();
    const stored = `${fileId}__${name.replace(/[^\w.\-]/g, '_')}`;
    fs.writeFileSync(path.join(FILES_DIR, stored), buf);
    db().files.push({ id: fileId, projectId: null, issueId: null, name, type: type || 'application/octet-stream', size: buf.length, uploaderId: me.id, stored, kind: 'message', createdAt: now() });
  }

  const body = (req.body.body || '').trim();
  if (!body && !fileId) return res.status(400).json({ error: 'Write a message or attach a file.' });
  const m = { id: uid(), fromId: me.id, toId: to.id, body, fileId, read: false, createdAt: now() };
  msgsArr().push(m);
  notify(to.id, { type: 'message', text: `${me.name} sent you a message`, actorId: me.id });
  save();
  res.status(201).json(publicMessage(m));
}));

// Mark a conversation (everything from one person) as read.
app.post('/api/messages/read', wrap((req, res) => {
  const me = currentUser().id; const withId = req.body.withId;
  for (const m of msgsArr()) if (m.toId === me && m.fromId === withId && !m.read) m.read = true;
  for (const n of db().notifications) if (n.userId === me && n.type === 'message' && n.actorId === withId && !n.read) n.read = true;
  save();
  res.json({ ok: true, unread: unreadCount(me) });
}));

// Files I'm allowed to share — those in projects I belong to (admins see all).
app.get('/api/shareable-files', wrap((req, res) => {
  const me = currentUser().id;
  const admin = isAdmin(byId(db().users, me));
  const mine = new Set(db().projectMembers.filter((pm) => pm.userId === me).map((pm) => pm.projectId));
  const files = db().files.filter((f) => f.projectId && (admin || mine.has(f.projectId)));
  res.json(files.map((f) => {
    const p = byId(db().projects, f.projectId);
    return { ...publicFile(f), projectName: p?.name || '', projectKey: p?.key || '' };
  }));
}));

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------
app.get('/api/users/:id/profile', wrap((req, res) => {
  const u = byId(db().users, req.params.id);
  if (!u) return res.status(404).json({ error: 'User not found' });
  const assigned = db().issues.filter((i) => i.assigneeId === u.id);
  const open = assigned.filter((i) => statusCategory(projectOf(i), i.status) !== 'done');
  const done = assigned.filter((i) => statusCategory(projectOf(i), i.status) === 'done');
  const overdue = open.filter((i) => i.dueDate && new Date(i.dueDate) < new Date(new Date().toDateString()));
  const recent = assigned.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 8).map((i) => ({ ...expandIssue(i), projectKey: (projectOf(i) || {}).key }));
  const activity = db().activity.filter((a) => a.actorId === u.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12)
    .map((a) => { const iss = byId(db().issues, a.issueId); return { ...a, issue: iss ? { id: iss.id, key: iss.key, title: iss.title } : null }; });
  const primaryWs = byId(db().workspaces, u.department);
  const primaryMember = primaryWs && db().members.find((m) => m.workspaceId === primaryWs.id && m.userId === u.id);
  res.json({
    user: { ...publicUser(u), bio: u.bio, joinedAt: u.joinedAt },
    department: primaryWs || null,
    deptRole: primaryMember ? deptRoleName(primaryWs, primaryMember.deptRoleId) : null,
    departmentsHeaded: db().workspaces.filter((w) => w.headId === u.id).map((w) => ({ id: w.id, name: w.name, icon: w.icon })),
    projectsHeaded: db().projects.filter((p) => p.headId === u.id).map((p) => ({ id: p.id, name: p.name, key: p.key, workspaceId: p.workspaceId })),
    streak: computeStreak(u), activeDays: u.activeDays || [],
    stats: { assigned: assigned.length, open: open.length, done: done.length, overdue: overdue.length },
    recent, activity,
  });
}));

// ---------------------------------------------------------------------------
// Dashboard & search
// ---------------------------------------------------------------------------
app.get('/api/workspaces/:wsId/dashboard', wrap((req, res) => {
  const me = currentUser();
  const projectIds = db().projects.filter((p) => p.workspaceId === req.params.wsId).map((p) => p.id);
  const myIssues = db().issues.filter((i) => projectIds.includes(i.projectId) && i.assigneeId === me.id).map(expandIssue);
  const grouped = { todo: [], inprogress: [], done: [] };
  for (const i of myIssues) grouped[statusCategory(byId(db().projects, i.projectId), i.status)].push(i);
  const overdue = myIssues.filter((i) => i.dueDate && new Date(i.dueDate) < new Date() && statusCategory(byId(db().projects, i.projectId), i.status) !== 'done');
  const recent = db().activity.filter((a) => projectIds.includes((byId(db().issues, a.issueId) || {}).projectId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20)
    .map((a) => { const iss = byId(db().issues, a.issueId); return { ...a, actor: publicUser(byId(db().users, a.actorId)), issue: iss && { id: iss.id, key: iss.key, title: iss.title } }; });
  res.json({ myWork: grouped, overdue, recent, counts: { todo: grouped.todo.length, inprogress: grouped.inprogress.length, done: grouped.done.length, overdue: overdue.length } });
}));

app.get('/api/search', wrap((req, res) => {
  const q = (req.query.q || '').toString().trim().toLowerCase();
  const wsId = req.query.workspace;
  if (!q) return res.json({ issues: [], projects: [], people: [] });
  const projectIds = db().projects.filter((p) => !wsId || p.workspaceId === wsId).map((p) => p.id);
  res.json({
    issues: db().issues.filter((i) => projectIds.includes(i.projectId) && (i.title.toLowerCase().includes(q) || i.key.toLowerCase().includes(q))).slice(0, 12).map(expandIssue),
    projects: db().projects.filter((p) => (!wsId || p.workspaceId === wsId) && p.name.toLowerCase().includes(q)).slice(0, 6).map(withProjectStats),
    people: db().members.filter((m) => m.workspaceId === wsId).map((m) => byId(db().users, m.userId)).filter((u) => u && u.name.toLowerCase().includes(q)).slice(0, 6).map(publicUser),
  });
}));

// ---------------------------------------------------------------------------
// Admin (global instance administrator)
// ---------------------------------------------------------------------------
const requireAdmin = (req, res, next) => { if (!isAdmin(currentUser())) return res.status(403).json({ error: 'Administrator access required.' }); next(); };

app.get('/api/admin/overview', requireAdmin, wrap((req, res) => {
  res.json({
    counts: { workspaces: db().workspaces.length, users: db().users.length, projects: db().projects.length, issues: db().issues.length },
    workspaces: db().workspaces.map((w) => ({ id: w.id, name: w.name, icon: w.icon, color: w.color, openJoin: w.openJoin, head: publicUser(byId(db().users, w.headId)), members: db().members.filter((m) => m.workspaceId === w.id).length, projects: db().projects.filter((p) => p.workspaceId === w.id).length })),
    users: db().users.map((u) => ({ ...publicUser(u), projects: db().projectMembers.filter((m) => m.userId === u.id).length, assigned: db().issues.filter((i) => i.assigneeId === u.id).length })),
    projects: db().projects.map((p) => ({ id: p.id, name: p.name, key: p.key, workspaceId: p.workspaceId, head: publicUser(byId(db().users, p.headId)), issues: db().issues.filter((i) => i.projectId === p.id).length, members: projectMembers(p.id).length })),
  });
}));

// Grant or revoke admin on any account.
app.post('/api/admin/users/:id/admin', requireAdmin, wrap((req, res) => {
  const u = byId(db().users, req.params.id);
  if (!u) return res.status(404).json({ error: 'User not found' });
  if (u.id === currentUser().id) return res.status(400).json({ error: "You can't change your own admin status." });
  u.admin = !u.admin; save();
  res.json({ ok: true, admin: !!u.admin });
}));

app.post('/api/dev/reset', wrap((req, res) => { reset(); ensureAdmin(); res.json({ ok: true }); }));

// Make sure a global admin account always exists (added to existing data, no reseed).
function ensureAdmin() {
  if (!db().users.some((u) => u.admin)) {
    db().users.push({ id: 'u_admin', name: 'System Admin', email: 'admin@nexus.dev', password: 'admin', color: '#0f172a', title: 'Instance Administrator', department: null, admin: true, bio: 'Manages the whole Nexus instance.', joinedAt: now(), activeDays: [todayStr()] });
    save();
  }
}

// ---------------------------------------------------------------------------
// Static frontend + SPA fallback
// ---------------------------------------------------------------------------
const PUBLIC = path.join(__dirname, '..', 'public');
app.use(express.static(PUBLIC));
app.get('*', (req, res) => res.sendFile(path.join(PUBLIC, 'index.html')));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Something went wrong on the server.' }); });

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => { db(); ensureAdmin(); console.log(`\n  Nexus running →  http://localhost:${PORT}\n`); });
