/**
 * harness.js - a throwaway database on the local wallet-test-pg container, with
 * the agency and wallet migrations applied. See wallet.test.js for how to start it.
 */
const fs = require('fs')
const path = require('path')
const { spawn } = require('child_process')
const { randomUUID } = require('crypto')

const CONTAINER = 'wallet-test-pg'
const DB = `wallet_${Date.now()}`
const ROOT = path.join(__dirname, '..', '..', '..')

/** One psql session. Resolves { out, err, code }; several at once are several connections. */
function psql(sql, { db = DB, user = 'postgres' } = {}) {
  return new Promise((resolve) => {
    const p = spawn('docker', ['exec', '-i', '-e', 'PGPASSWORD=local_test_only', CONTAINER, 'psql', '-h', '127.0.0.1', '-U', user, '-d', db, '-AtqX', '-v', 'ON_ERROR_STOP=1'])
    let out = '', err = ''
    p.stdout.on('data', (d) => { out += d }); p.stderr.on('data', (d) => { err += d })
    p.on('close', (code) => resolve({ out: out.trim(), err: err.trim(), code }))
    p.stdin.end(sql)
  })
}
async function q(sql, opts) {
  const r = await psql(sql, opts)
  if (r.code !== 0) throw new Error(r.err)
  return r.out
}
const json = async (sql) => JSON.parse(await q(sql))
const lit = (v) => (v === null ? 'null' : `'${String(v).replace(/'/g, "''")}'`)

// Every check builds its own accounts, so they run four at a time.
const pending = []
let passed = 0
const check = (name, fn) => { pending.push({ name, fn }) }
async function runChecks(atOnce = 4) {
  const queue = pending.splice(0)
  await Promise.all(Array.from({ length: atOnce }, async () => {
    for (let c; (c = queue.shift());) {
      try { await c.fn() } catch (e) { e.message = `${c.name}: ${e.message}`; queue.length = 0; throw e }
      passed++; console.log(`ok ${passed} - ${c.name}`)
    }
  }))
}

const ADMIN = randomUUID()
/** A direct account with one brand, one login and prompts; returns ids. */
async function account({ plan = 'free', prompts = 5, cents = 0, open = true } = {}) {
  const user = randomUUID()
  const id = Number(await q(`insert into clients (name, plan) values ('brand', ${lit(plan)}) returning id`))
  const acc = Number(await q(`select account_id from clients where id = ${id}`))
  await q(`insert into auth.users (id, email) values ('${user}', '${user}@example.com');
    insert into user_profiles (id, client_id, role) values ('${user}', ${id}, 'viewer');
    insert into prompts (client_id, text, position) select ${id}, 'question number ' || g, g from generate_series(1, ${prompts}) g;`)
  if (open) await q(`select wallet_open(${acc}, '${ADMIN}')`)
  if (cents) await q(`select wallet_adjust(${acc}, ${cents}, 'test credit', '${ADMIN}', '${randomUUID()}')`)
  const promptIds = (await q(`select id from prompts where client_id = ${id} order by position`)).split('\n').map(Number)
  return { id, acc, user, promptIds }
}
/** Everything the wallet migration touches, to compare before and after. */
const SHAPE = `select jsonb_build_object(
  'functions', (select jsonb_object_agg(p.oid::regprocedure::text, md5(replace(pg_get_functiondef(p.oid), E'\\r', ''))) from pg_proc p where p.pronamespace = 'public'::regnamespace),
  'columns', (select jsonb_agg(c.table_name || '.' || c.column_name order by c.table_name, c.column_name) from information_schema.columns c where c.table_schema = 'public'),
  'indexes', (select jsonb_agg(i.indexname order by i.indexname) from pg_indexes i where i.schemaname = 'public'),
  'triggers', (select jsonb_agg(t.tgrelid::regclass::text || '.' || t.tgname order by t.tgrelid::regclass::text, t.tgname) from pg_trigger t where not t.tgisinternal),
  'caps', (select jsonb_agg(plan order by plan) from public.plan_prompt_caps))`
let shapeBefore

async function setup({ topups = true, expiry = topups } = {}) {
  await q(`create database ${DB} template template0`, { db: 'postgres', user: 'supabase_admin' })
  // A new database has no auth schema and none of the project's default grants.
  await q(`create schema auth; grant usage on schema auth to anon, authenticated, service_role, postgres;
    grant all on schema public to postgres; grant usage on schema public to anon, authenticated, service_role;
    create table auth.users (id uuid primary key, email text, banned_until timestamptz); grant all on auth.users to postgres;
    create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
    alter default privileges for role postgres in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges for role postgres in schema public grant execute on functions to anon, authenticated, service_role;
    alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated, service_role;`, { user: 'supabase_admin' })
  await q(fs.readFileSync(path.join(__dirname, 'base.sql'), 'utf8'))
  await q(fs.readFileSync(path.join(ROOT, 'db', 'supabase-agency-accounts-2026-11-16.sql'), 'utf8'))
  shapeBefore = await q(SHAPE)
  await q(fs.readFileSync(path.join(ROOT, 'db', 'supabase-wallet-2026-12-18.sql'), 'utf8'))
  if (topups) await q(fs.readFileSync(path.join(ROOT, 'db', 'supabase-wallet-topup-2026-12-18.sql'), 'utf8'))
  if (expiry) await q(fs.readFileSync(path.join(ROOT, 'db', 'supabase-wallet-expiry-2026-12-22.sql'), 'utf8'))
  await q(`insert into auth.users (id, email) values ('${ADMIN}', 'admin@example.com')`)
}
const teardown = () => psql(`drop database if exists ${DB} with (force)`, { db: 'postgres', user: 'supabase_admin' })

module.exports = { DB, ROOT, ADMIN, psql, q, json, lit, check, runChecks, account, setup, teardown, count: () => passed, SHAPE, shapeBefore: () => shapeBefore }
