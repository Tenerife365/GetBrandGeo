/**
 * wallet_topup.test.js - top-ups, refunds and disputes on a real Postgres.
 * Start wallet-test-pg as in wallet.test.js, then
 *   node tests/db/wallet_topup.test.js
 */
const assert = require('assert')
const { randomUUID } = require('crypto')
const { ADMIN, psql, q, json, check, runChecks, account, setup, teardown, count } = require('./harness')

const credit = (a, id, paid, bonus = 0) => `select wallet_credit_topup(${a.acc}, 'cs_${id}', 'pi_${id}', 'in_${id}', 'p', ${paid}, ${bonus}, 0, '${a.user}')`
const refund = (id, refunded, charged) => `select wallet_refund_topup('pi_${id}', ${refunded}, ${charged})`
const state = (a) => q(`select w.balance_cents || ' ' || w.paid_cents || ' ' || (w.frozen_at is not null) || ' ' || (select string_agg(c.plan || '/' || c.category, ',' order by c.id) from clients c where c.account_id = w.account_id) from wallets w where w.account_id = ${a.acc}`)
const id = () => randomUUID().slice(0, 12)

async function main() {
  await setup()

  check('one payment told ten times at once is one credit; the first one opens the features', async () => {
    const a = await account({ cents: 100 }); const t = id()
    await q(`update clients set category = 'free' where id = ${a.id}`)
    const rs = await Promise.all(Array.from({ length: 10 }, () => json(credit(a, t, 5000, 500))))
    assert.deepStrictEqual([rs.filter((r) => r.credited).length, rs.filter((r) => r.first).length], [1, 1])
    assert.strictEqual(await state(a), '5600 5000 false wallet/active')
    assert.strictEqual((await json(credit(a, id(), 1500))).first, false)
    assert.strictEqual(await state(a), '7100 6500 false wallet/active')
  })

  check('refunds take back the paid part and its share of the bonus, in any order and only once', async () => {
    const a = await account(); const t = id()
    await q(credit(a, t, 5000, 500))                              // charged 6050 with 21% VAT
    await q(refund(t, 605, 6050)); assert.strictEqual(await state(a), '4950 4500 false wallet/active')
    await Promise.all(Array.from({ length: 6 }, () => q(refund(t, 605, 6050))))
    assert.strictEqual(await state(a), '4950 4500 false wallet/active', 'the same total again changes nothing')
    await q(refund(t, 6050, 6050)); assert.strictEqual(await state(a), '0 0 false wallet_trial/active', 'all back: the features close')
    await q(refund(t, 605, 6050)); assert.strictEqual(await state(a), '0 0 false wallet_trial/active', 'an old event arriving late')
    assert.strictEqual((await json(refund('unknown', 1, 1))).found, false)
    const odd = await account(); const u = id()
    await q(credit(odd, u, 1500, 100))
    for (const part of [333, 777, 1001, 1815]) await q(refund(u, part, 1815))
    assert.strictEqual(await state(odd), '0 0 false wallet_trial/active', 'rounding leaves nothing over')
  })

  check('a refund of used credit leaves a debt, and nothing runs on it', async () => {
    const a = await account({ prompts: 1 }); const t = id()
    await q(credit(a, t, 1500))
    await q(`select wallet_adjust(${a.acc}, -1400, 'used', '${ADMIN}', '${randomUUID()}')`)
    await q(refund(t, 1815, 1815))
    assert.strictEqual(await state(a), '-1400 0 false wallet_trial/active')
  })

  check('a dispute stops the wallet; won starts it, unless another is open; lost takes the money', async () => {
    const a = await account({ prompts: 1 }); const t = id(), u = id()
    await q(credit(a, t, 1500) + ';' + credit(a, u, 5000, 500))
    await q(`select wallet_dispute('pi_${t}', 'open')`); await q(`select wallet_dispute('pi_${u}', 'open')`); await q(`select wallet_dispute('pi_${t}', 'open')`)
    assert.match(await state(a), / true /)
    const run = await json(`select wallet_enqueue_run(${a.id}, 'manual', '${a.user}', '${randomUUID()}', 29, '[{"prompt_id": ${a.promptIds[0]}, "prompt_text": "question number 1", "engines": ["gemini"]}]')`)
    assert.strictEqual(run.reason, 'wallet_frozen')
    await q(`select wallet_dispute('pi_${t}', 'won')`); assert.match(await state(a), / true /, 'the other one is still open')
    await q(`select wallet_dispute('pi_${u}', 'lost')`); await q(`select wallet_dispute('pi_${u}', 'lost')`)
    assert.strictEqual(await state(a), '1500 1500 true wallet/active')
    await q(`select wallet_dispute('pi_${u}', 'won')`); assert.strictEqual(await state(a), '1500 1500 false wallet/active', 'a person can start it again this way')
    assert.strictEqual((await json(`select wallet_dispute('pi_nope', 'open')`)).found, false)
  })

  check('after joining an agency, a late payment, a refund and a dispute all reach the agency', async () => {
    const agency = await account({ cents: 10 })
    await q(`select convert_to_agency(${agency.acc}, array['${agency.user}']::uuid[], '${ADMIN}')`)
    const b = await account(); const t = id(), late = id()
    await q(credit(b, t, 1500))
    await q(`select account_attach_brand(${agency.acc}, ${b.id}, array['${b.user}']::uuid[], '${ADMIN}')`)
    assert.strictEqual((await json(credit(b, late, 5000, 500))).account_id, agency.acc)
    assert.match(await state(agency), /^7010 6500 false/)
    await q(refund(t, 1815, 1815)); assert.match(await state(agency), /^5510 5000 false/)
    await q(`select wallet_dispute('pi_${late}', 'open')`); assert.match(await state(agency), / true /)
    await q(`select wallet_dispute('pi_${late}', 'won')`); assert.match(await state(agency), / false /)
  })

  check('a plan that ends returns to the wallet when there is one, else to Free', async () => {
    const none = await account({ plan: 'growth', open: false }); const trial = await account(); const paid = await account()
    await q(credit(paid, id(), 1500))
    for (const x of [trial, paid]) await q(`update clients set plan = 'growth' where id = ${x.id}`)
    const back = (x) => q(`select wallet_fallback_plan(${x.id})`)
    assert.deepStrictEqual([await back(none), await back(trial), await back(paid)], ['free', 'wallet_trial', 'wallet'])
  })

  check('disputes and refunds wait for each other and for a brand that joins an agency', async () => {
    const dispute = (x, s) => `select wallet_dispute('pi_${x}', '${s}')`
    for (let i = 0; i < 12; i++) {
      const a = await account(); const t = id(), u = id()
      await q([credit(a, t, 1500), credit(a, u, 1500), dispute(t, 'open'), dispute(u, 'open')].join(';'))
      await Promise.all([q(dispute(t, 'won')), q(dispute(u, 'won'))])
      assert.match(await state(a), / false /, 'both won: it runs again')
    }
    // The first transaction stays open while the second one starts.
    const overlap = (one, two) => Promise.all([q(`begin; ${one}; select pg_sleep(0.6); commit`), new Promise((r) => setTimeout(r, 300)).then(() => q(two))])
    const b = await account(); const t = id(), u = id()
    await q([credit(b, t, 1500), credit(b, u, 1500), dispute(t, 'open')].join(';'))
    await overlap(dispute(u, 'open'), dispute(t, 'won')); assert.match(await state(b), / true /, 'one is still open')
    for (let i = 0; i < 4; i++) {
      const agency = await account({ cents: 10 }); const c = await account(); const v = id(), w = id()
      await q(`select convert_to_agency(${agency.acc}, array['${agency.user}']::uuid[], '${ADMIN}')`)
      await q([credit(c, v, 1500), credit(c, w, 1500)].join(';'))
      const attach = `select account_attach_brand(${agency.acc}, ${c.id}, array['${c.user}']::uuid[], '${ADMIN}')`
      if (i === 0) { await overlap(attach, dispute(v, 'open')); assert.match(await state(agency), /^3010 3000 true /); continue }
      const [joined] = await Promise.all([psql(attach), q(refund(w, 1, 1)), q(dispute(v, 'open'))])
      // A stopped wallet may not join, so either order is right. Never half of it.
      if (joined.code === 0) assert.match(await state(agency), /^1510 1500 true /, 'the stop and the money are on the agency')
      else {
        assert.match(joined.err, /wallet_frozen/)
        assert.match(await state(agency), /^10 0 false /); assert.match(await state(c), /^1500 1500 true /, 'all of it stayed')
      }
    }
  })

  check('winning a dispute does not lift a stop that a person set; a top-up takes Free brands along', async () => {
    const a = await account(); const t = id()
    await q(`update clients set plan = 'free' where id = ${a.id}`)
    await q(credit(a, t, 1500)); assert.strictEqual(await state(a), '1500 1500 false wallet/active')
    await q(`update wallets set frozen_at = now() where account_id = ${a.acc}`)
    await q(`select wallet_dispute('pi_${t}', 'won')`); assert.match(await state(a), / true /)
    await q(`select wallet_dispute('pi_${t}', 'open')`); await q(`select wallet_dispute('pi_${t}', 'won')`)
    assert.match(await state(a), / true /, 'set before the dispute')
    await q(`select wallet_dispute('pi_${t}', 'open')`); await q(`select wallet_dispute('pi_${t}', 'lost')`); await q(`select wallet_dispute('pi_${t}', 'won')`)
    assert.match(await state(a), / true /, 'not even after a lost one')
  })

  check('a lost dispute that a person settled does not come back; one nobody settled keeps the stop', async () => {
    const a = await account(); const [t, u, v] = [id(), id(), id()]
    const d = (x, s) => q(`select wallet_dispute('pi_${x}', '${s}')`)
    await q([t, u, v].map((x) => credit(a, x, 1500)).join(';'))
    await d(t, 'open'); await d(t, 'lost')
    await q(`update wallets set frozen_at = null where account_id = ${a.acc}`)
    await d(t, 'lost'); assert.match(await state(a), /^3000 3000 false /, 'lost told again')
    await d(u, 'open'); assert.match(await state(a), / true /)
    await d(u, 'won'); assert.match(await state(a), / false /, 'only the settled one is left')
    await d(u, 'open'); await d(v, 'open'); await d(v, 'lost'); await d(u, 'won')
    assert.match(await state(a), /^1500 1500 true /, 'the lost one still waits for a person')
  })

  await runChecks()

  check('the sweep names an engine that costs more than half the price', async () => {
    const clean = await json('select wallet_sweep()')
    assert.deepStrictEqual([clean.balances_wrong, clean.costly_engines], [0, undefined])
    await q(`insert into ai_results (llm, status, cost_eur) select 'grok', 'ok', 0.15 from generate_series(1, 20); insert into ai_results (llm, status, cost_eur) select 'gemini', 'ok', 0.03 from generate_series(1, 20)`)
    assert.deepStrictEqual((await json('select wallet_sweep()')).costly_engines, { grok: 15 })
    assert.strictEqual(await q(`select ok from job_runs where job = 'wallet-sweep' order by id desc limit 1`), 'f')
    assert.match((await psql('set role authenticated; select * from wallet_topups')).err, /permission denied/)
  })
  await runChecks(1)
  console.log(`\n${count()} checks passed`)
}
main().catch((e) => { console.error('FAIL', e.message || e); process.exitCode = 1 }).finally(teardown)
