const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',').map(s => s.trim()).filter(Boolean);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_NOTES_PER_WORKSPACE = 50;
const MAX_REQUESTS_PER_MINUTE = 30;
const hits = new Map(); // best-effort only: resets when the function instance recycles

function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > MAX_REQUESTS_PER_MINUTE;
}

function setCors(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-workspace-id');
}

function supabase(path, init = {}) {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      ...init.headers,
    },
  });
}

function parseContent(body) {
  const content = String(body?.content ?? '').trim();
  if (content.length < 1 || content.length > 500) {
    return null;
  }
  return content;
}

module.exports = async function handler(req, res) {
  setCors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (rateLimited(ip)) return res.status(429).json({ error: 'Too many requests' });

  const workspaceId = req.headers['x-workspace-id'];
  if (!workspaceId || !UUID_RE.test(workspaceId)) {
    return res.status(400).json({ error: 'Invalid workspace id' });
  }

  try {
    if (req.method === 'GET') {
      const r = await supabase(
        `notes?workspace_id=eq.${workspaceId}&select=id,content,created_at,updated_at&order=created_at.desc&limit=${MAX_NOTES_PER_WORKSPACE}`
      );
      if (!r.ok) throw new Error(`Supabase ${r.status}`);
      return res.status(200).json(await r.json());
    }

    if (req.method === 'POST') {
      const content = parseContent(req.body);
      if (!content) {
        return res.status(400).json({ error: 'Content must be 1-500 characters' });
      }

      const countRes = await supabase(
        `notes?workspace_id=eq.${workspaceId}&select=id&limit=1`,
        { headers: { Prefer: 'count=exact' } }
      );
      const total = Number((countRes.headers.get('content-range') || '').split('/')[1] || 0);
      if (total >= MAX_NOTES_PER_WORKSPACE) {
        return res.status(409).json({ error: 'Note limit reached. Delete one first.' });
      }

      const r = await supabase('notes?select=id,content,created_at,updated_at', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ workspace_id: workspaceId, content }),
      });
      if (!r.ok) throw new Error(`Supabase ${r.status}`);
      const [created] = await r.json();
      return res.status(201).json(created);
    }

    if (req.method === 'PATCH') {
      const id = String(req.query?.id ?? req.body?.id ?? '');
      if (!UUID_RE.test(id)) {
        return res.status(400).json({ error: 'Invalid note id' });
      }

      const content = parseContent(req.body);
      if (!content) {
        return res.status(400).json({ error: 'Content must be 1-500 characters' });
      }

      const r = await supabase(
        `notes?id=eq.${id}&workspace_id=eq.${workspaceId}&select=id,content,created_at,updated_at`,
        {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify({ content }),
        }
      );
      if (!r.ok) throw new Error(`Supabase ${r.status}`);
      const [updated] = await r.json();
      if (!updated) {
        return res.status(404).json({ error: 'Note not found' });
      }
      return res.status(200).json(updated);
    }

    if (req.method === 'DELETE') {
      const id = String(req.query?.id ?? '');
      if (!UUID_RE.test(id)) return res.status(400).json({ error: 'Invalid note id' });
      const r = await supabase(`notes?id=eq.${id}&workspace_id=eq.${workspaceId}`, { method: 'DELETE' });
      if (!r.ok) throw new Error(`Supabase ${r.status}`);
      return res.status(204).end();
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('notes api error', err);
    return res.status(500).json({ error: 'Server error' });
  }
};
