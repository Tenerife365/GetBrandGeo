/**
 * rest.js - what the flow tests share: PostgREST in front of the test database,
 * a way to replace one function file, and signed service keys. Local only.
 */
const http = require('http')
const path = require('path')
const Module = require('module')
const { createHmac } = require('crypto')
const { execFileSync, spawn } = require('child_process')
const { DB } = require('./harness')

const FN = path.join(__dirname, '..', '..', 'netlify', 'functions')
const SECRET = 'local_test_only_secret_of_32_characters_or_more'
// Each test file picks its own slot, so they can run side by side.
let proxy, PGRST
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
function token(claims) {
  const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ exp: Math.floor(Date.now() / 1000) + 3600, ...claims })}`
  return `${body}.${createHmac('sha256', SECRET).update(body).digest('base64url')}`
}
function stub(name, over) {
  const file = path.join(FN, name)
  const real = require(file)
  const m = new Module(file, null); m.filename = file; m.loaded = true; m.exports = { ...real, ...over }
  require.cache[file] = m
}

async function startRest(slot = 0) {
  const PROXY_PORT = 55441 + slot, PORT = 3999 + slot
  PGRST = `wallet-test-rest-${slot}`
  execFileSync('docker', ['exec', '-e', 'PGPASSWORD=local_test_only', 'wallet-test-pg', 'psql', '-h', '127.0.0.1', '-U', 'supabase_admin', '-d', 'postgres', '-qc', "alter role authenticator with login password 'local_test_only'"])
  execFileSync('docker', ['run', '-d', '--rm', '--name', PGRST, '--network', 'container:wallet-test-pg', '-e', `PGRST_DB_URI=postgres://authenticator:local_test_only@127.0.0.1:5432/${DB}`,
    '-e', 'PGRST_DB_SCHEMAS=public', '-e', 'PGRST_DB_ANON_ROLE=anon', '-e', `PGRST_JWT_SECRET=${SECRET}`, '-e', `PGRST_SERVER_PORT=${PORT}`, '-e', `PGRST_ADMIN_SERVER_PORT=${PORT + 100}`, 'public.ecr.aws/supabase/postgrest:v16.7'])
  // supabase-js speaks to <url>/rest/v1. The container shares the database's
  // network and publishes no port, so each request goes in through docker exec.
  proxy = http.createServer((req, res) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c)).on('end', () => {
      const args = ['exec', '-i', 'wallet-test-pg', 'curl', '-s', '-i', '-X', req.method, '--data-binary', '@-']
      for (const h of ['authorization', 'content-type', 'prefer', 'accept']) if (req.headers[h]) args.push('-H', `${h}: ${req.headers[h]}`)
      args.push(`http://127.0.0.1:${PORT}${req.url.replace('/rest/v1', '')}`)
      const p = spawn('docker', args); const out = []
      p.stdout.on('data', (d) => out.push(d))
      p.on('close', () => {
        const raw = Buffer.concat(out).toString('utf8'); const cut = raw.indexOf('\r\n\r\n')
        const [status, ...hs] = raw.slice(0, cut).split('\r\n')
        for (const h of hs) { const i = h.indexOf(':'); if (/^(content-type|content-range)$/i.test(h.slice(0, i))) res.setHeader(h.slice(0, i), h.slice(i + 1).trim()) }
        res.statusCode = Number(status.split(' ')[1]) || 502; res.end(raw.slice(cut + 4))
      })
      p.stdin.end(Buffer.concat(chunks))
    })
  }).listen(PROXY_PORT)
  process.env.SUPABASE_URL = `http://127.0.0.1:${PROXY_PORT}`
  process.env.SUPABASE_SERVICE_KEY = token({ role: 'service_role' })
  const { createClient } = require('@supabase/supabase-js')
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } })
  for (let i = 0; i < 40 && (await db.from('wallets').select('account_id').limit(1)).error; i++) await new Promise((r) => setTimeout(r, 500))
  return db
}
function stopRest() {
  if (proxy) { proxy.close(); proxy.closeAllConnections() }
  try { execFileSync('docker', ['stop', '-t', '1', PGRST], { stdio: 'ignore' }) } catch { /* not started */ }
}

module.exports = { FN, stub, startRest, stopRest }
