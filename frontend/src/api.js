const BASE = import.meta.env.VITE_API_BASE || "http://localhost:8000";

const json = async (r) => {
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.detail || `${r.status} ${r.statusText}`);
  return body;
};

const post = (path, body) =>
  fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then(json);

export const submit = (raw_text, requester) =>
  post("/api/requests", { raw_text, requester });

export const list = (status) =>
  fetch(`${BASE}/api/requests${status ? `?status=${status}` : ""}`).then(json);

export const detail = (id) => fetch(`${BASE}/api/requests/${id}`).then(json);

export const act = (id, action, actor, note = "") =>
  post(`/api/requests/${id}/${action}`, { actor, note });

export const policy = () => fetch(`${BASE}/api/policy`).then(json);

export const stats = () => fetch(`${BASE}/api/stats`).then(json);

export const events = (limit = 200) =>
  fetch(`${BASE}/api/events?limit=${limit}`).then(json);

export const health = () => fetch(`${BASE}/health`).then(json);
