// Thin fetch wrapper around the REST API. Every call returns parsed JSON or throws.

async function req(method, url, body) {
  const opts = { method, headers: {} };
  if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  const res = await fetch(url, opts);
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try { msg = (await res.json()).error || msg; } catch {}
    const err = new Error(msg); err.status = res.status; throw err;
  }
  return res.status === 204 ? null : res.json();
}

export const api = {
  // auth / session
  bootstrap: () => req('GET', '/api/bootstrap'),
  login: (email, password) => req('POST', '/api/auth/login', { email, password }),
  signup: (data) => req('POST', '/api/auth/signup', data),
  logout: () => req('POST', '/api/auth/logout'),
  switchUser: (userId) => req('POST', '/api/session/user', { userId }),

  // departments
  departments: () => req('GET', '/api/departments'),
  joinDepartment: (wsId, message) => req('POST', `/api/departments/${wsId}/join`, { message }),
  departmentPeople: (wsId) => req('GET', `/api/departments/${wsId}/people`),
  createDeptRole: (wsId, name) => req('POST', `/api/departments/${wsId}/roles`, { name }),
  deleteDeptRole: (wsId, roleId) => req('DELETE', `/api/departments/${wsId}/roles/${roleId}`),
  assignDeptRole: (wsId, userId, roleId) => req('POST', `/api/departments/${wsId}/members/${userId}/dept-role`, { roleId }),
  joinRequests: () => req('GET', '/api/join-requests'),
  decideRequest: (id, decision) => req('POST', `/api/join-requests/${id}/${decision}`),

  // workspaces / projects
  workspace: (id) => req('GET', `/api/workspaces/${id}`),
  dashboard: (id) => req('GET', `/api/workspaces/${id}/dashboard`),
  projects: (wsId) => req('GET', `/api/workspaces/${wsId}/projects`),
  createProject: (wsId, data) => req('POST', `/api/workspaces/${wsId}/projects`, data),
  project: (id) => req('GET', `/api/projects/${id}`),
  updateProject: (id, data) => req('PATCH', `/api/projects/${id}`, data),
  projectActivity: (id) => req('GET', `/api/projects/${id}/activity`),
  addTab: (pId, data) => req('POST', `/api/projects/${pId}/tabs`, data),
  updateTab: (pId, tabId, data) => req('PATCH', `/api/projects/${pId}/tabs/${tabId}`, data),
  deleteTab: (pId, tabId) => req('DELETE', `/api/projects/${pId}/tabs/${tabId}`),
  docs: (pId) => req('GET', `/api/projects/${pId}/docs`),
  createDoc: (pId, data) => req('POST', `/api/projects/${pId}/docs`, data),
  doc: (id) => req('GET', `/api/docs/${id}`),
  updateDoc: (id, data) => req('PATCH', `/api/docs/${id}`, data),
  deleteDoc: (id) => req('DELETE', `/api/docs/${id}`),
  forms: (pId) => req('GET', `/api/projects/${pId}/forms`),
  createForm: (pId, data) => req('POST', `/api/projects/${pId}/forms`, data),
  form: (id) => req('GET', `/api/forms/${id}`),
  updateForm: (id, data) => req('PATCH', `/api/forms/${id}`, data),
  deleteForm: (id) => req('DELETE', `/api/forms/${id}`),
  submitForm: (id, answers) => req('POST', `/api/forms/${id}/submit`, { answers }),
  members: (pId) => req('GET', `/api/projects/${pId}/members`),
  invite: (pId, email, role, name, title) => req('POST', `/api/projects/${pId}/invite`, { email, role, name, title }),
  requestJoinProject: (pId, message) => req('POST', `/api/projects/${pId}/request-join`, { message }),
  removeMember: (pId, userId) => req('POST', `/api/projects/${pId}/members/${userId}/remove`),
  setMemberRole: (pId, userId, role) => req('POST', `/api/projects/${pId}/members/${userId}/role`, { role }),

  // issues
  issues: (pId) => req('GET', `/api/projects/${pId}/issues`),
  createIssue: (pId, data) => req('POST', `/api/projects/${pId}/issues`, data),
  issue: (id) => req('GET', `/api/issues/${id}`),
  updateIssue: (id, data) => req('PATCH', `/api/issues/${id}`, data),
  deleteIssue: (id) => req('DELETE', `/api/issues/${id}`),
  comment: (id, body) => req('POST', `/api/issues/${id}/comments`, { body }),

  // sprints / reports
  sprints: (pId) => req('GET', `/api/projects/${pId}/sprints`),
  createSprint: (pId, data) => req('POST', `/api/projects/${pId}/sprints`, data),
  updateSprint: (sId, data) => req('PATCH', `/api/sprints/${sId}`, data),
  reports: (pId) => req('GET', `/api/projects/${pId}/reports`),

  // files
  files: (pId) => req('GET', `/api/projects/${pId}/files`),
  uploadFile: (pId, data) => req('POST', `/api/projects/${pId}/files`, data),
  deleteFile: (id) => req('DELETE', `/api/files/${id}`),

  // messages (direct, with attachments)
  messages: () => req('GET', '/api/messages'),
  sendMessage: (toId, body, opts = {}) => req('POST', '/api/messages', { toId, body, ...opts }),
  readMessages: (withId) => req('POST', '/api/messages/read', { withId }),
  shareableFiles: () => req('GET', '/api/shareable-files'),

  // notifications
  notifications: () => req('GET', '/api/notifications'),
  readNotification: (id) => req('POST', `/api/notifications/${id}/read`),
  readAllNotifications: () => req('POST', '/api/notifications/read-all'),
  pinNotification: (id) => req('POST', `/api/notifications/${id}/pin`),

  // admin
  adminOverview: () => req('GET', '/api/admin/overview'),
  toggleUserAdmin: (id) => req('POST', `/api/admin/users/${id}/admin`),

  // profile / search
  profile: (id) => req('GET', `/api/users/${id}/profile`),
  search: (q, workspace) => req('GET', `/api/search?q=${encodeURIComponent(q)}&workspace=${workspace}`),
  reset: () => req('POST', '/api/dev/reset'),
};
