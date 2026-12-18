/**
 * wallet_rollback.test.js - the rollback puts everything back, and refuses once
 * a wallet exists. Start wallet-test-pg as in wallet.test.js, then
 *   node tests/db/wallet_rollback.test.js
 */
const assert = require('assert')
const fs = require('fs')
const path = require('path')
const { ROOT, SHAPE, shapeBefore, psql, q, account, setup, teardown } = require('./harness')
const sql = fs.readFileSync(path.join(ROOT, 'db', 'supabase-wallet-2026-12-18-rollback.sql'), 'utf8')

async function main() {
  await setup({ topups: false })
  assert.notStrictEqual(await q(SHAPE), shapeBefore(), 'the migration changed something')
  const a = await account({ open: false })
  await q(sql)
  assert.deepStrictEqual(JSON.parse(await q(SHAPE)), JSON.parse(shapeBefore()))
  console.log('ok 1 - functions, columns, indexes, triggers and caps are back as they were')

  await q(fs.readFileSync(path.join(ROOT, 'db', 'supabase-wallet-2026-12-18.sql'), 'utf8'))
  await q(`select wallet_open(${a.acc})`)
  const r = await psql(sql)
  assert.match(JSON.stringify(r) + String(r.err || r.stderr || ''), /A wallet exists/)
  assert.strictEqual(await q('select count(*) from wallets'), '1')
  console.log('ok 2 - applied again; with a wallet open the rollback refuses and changes nothing')
}
main().catch((e) => { console.error('FAIL', e.message || e); process.exitCode = 1 }).finally(teardown)
