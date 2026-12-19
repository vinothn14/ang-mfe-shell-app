const { test } = require('node:test');
const assert = require('node:assert/strict');
const httpFetch = globalThis.fetch;

test('scopes reads and mutations to the requesting workspace', async (t) => {
  process.env.SUPABASE_URL = 'http://supabase.test';
  process.env.ALLOWED_ORIGINS = 'http://localhost:4200,http://localhost:4201';
  const { createNotesServer } = require('../scripts/notes-dev.cjs');
  const server = createNotesServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const endpoint = `http://127.0.0.1:${server.address().port}/api/notes`;
  const owner = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const other = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const rows = [];
  // Model the PostgREST filters sent by the handler. An omitted filter matches all rows.
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const params = new URL(url, 'http://localhost').searchParams;
    if (init.method !== 'DELETE' && !init.headers.Prefer?.includes('count=exact')) {
      assert.equal(params.get('select'), 'id,content,created_at,updated_at');
    }
    const matches = rows.filter(row => ['workspace_id', 'id'].every(key =>
      !params.has(key) || params.get(key) === 'eq.' + row[key]));
    const data = init.body && JSON.parse(init.body);
    if (init.method === 'POST') {
      const row = { ...data, id, created_at: '2026-12-12T14:12:00Z', updated_at: null };
      rows.push(row);
      return Response.json([row]);
    }
    if (init.method === 'PATCH') matches.forEach(row => {
      assert.deepEqual(Object.keys(data), ['content']);
      Object.assign(row, data, { updated_at: '2026-12-19T18:45:00Z' });
    });
    if (init.method === 'DELETE') matches.forEach(row => rows.splice(rows.indexOf(row), 1));
    return Response.json(matches);
  });

  async function request(method, workspace, body) {
    const url = ['PATCH', 'DELETE'].includes(method) ? endpoint + '?id=' + id : endpoint;
    const res = await httpFetch(url, {
      method,
      headers: { 'x-workspace-id': workspace, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { code: res.status, value: res.status === 204 ? null : await res.json() };
  }

  for (const origin of ['http://localhost:4200', 'http://localhost:4201']) {
    const preflight = await httpFetch(endpoint, { method: 'OPTIONS', headers: {
      Origin: origin, 'Access-Control-Request-Method': 'PATCH',
      'Access-Control-Request-Headers': 'content-type,x-workspace-id',
    } });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin);
    assert.match(preflight.headers.get('Access-Control-Allow-Headers'), /x-workspace-id/);
  }
  const created = await request('POST', owner, { content: 'Original' });
  assert.equal(created.code, 201);
  assert.equal(created.value.updated_at, null);
  assert.deepEqual((await request('GET', other)).value, []);
  assert.equal((await request('PATCH', other, { content: 'Wrong workspace' })).code, 404);
  assert.equal((await request('DELETE', other)).code, 204);
  assert.equal((await request('GET', owner)).value[0].content, 'Original');
  const edited = await request('PATCH', owner, { content: 'Edited' });
  assert.equal(edited.value.content, 'Edited');
  assert.equal(edited.value.created_at, created.value.created_at);
  assert.equal(edited.value.updated_at, '2026-12-19T18:45:00Z');
  assert.deepEqual((await request('GET', owner)).value, [edited.value]);
  assert.equal((await request('DELETE', owner)).code, 204);
  assert.deepEqual((await request('GET', owner)).value, []);
});
