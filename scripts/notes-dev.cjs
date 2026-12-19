const { createServer } = require('node:http');
const handler = require('../api/notes.js');

// Supply the request and response helpers Vercel normally provides.
function createNotesServer() {
  return createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname !== '/api/notes') {
      res.writeHead(404).end();
      return;
    }

    res.status = (code) => {
      res.statusCode = code;
      return res;
    };
    res.json = (value) => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(value));
    };
    req.query = Object.fromEntries(url.searchParams);
    if (req.method === 'POST' || req.method === 'PATCH') {
      try {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        req.body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        res.status(400).json({ error: 'Invalid JSON body' });
        return;
      }
    }
    await handler(req, res);
  });
}

if (require.main === module) {
  for (const name of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'ALLOWED_ORIGINS']) {
    if (!process.env[name]?.trim()) throw new Error(`Missing ${name} in .env.local`);
  }
  createNotesServer().listen(4300, '127.0.0.1', () => {
    console.log('Local Notes API listening at http://127.0.0.1:4300/api/notes');
  });
}

module.exports = { createNotesServer };
