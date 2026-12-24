// scripts/monday-scoreboard.ts on invented data. node tests/monday_scoreboard.test.js
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { pathToFileURL } = require('node:url')

const file = path.join(__dirname, '..', '..', 'scripts', 'monday-scoreboard.ts')
let n = 0
const ok = (name, fn) => { fn(); n++; console.log('  ok  ', name) }

;(async () => {
  const S = await import(pathToFileURL(file).href)
  const now = Date.parse('2027-02-01T08:00:00Z')
  const at = (days, hours = 0) => new Date(now - days * 86_400_000 - hours * 3_600_000).toISOString()
  const job = (id, engines, o = {}) => ({ client_id: 1, prompt_id: id, engines, status: 'done', created_at: at(3), scheduled_for: at(3), ...o })
  const ans = (id, llm, when = at(2, 23)) => ({ prompt_id: id, llm, checked_at: when })
  const db = (jobs, answers) => ({ taken_at: at(0), jobs, answers })
  const head = 'date,kind,who,value,note\n'
  const led = (...l) => S.readLedger(head + ['2027-02-01,checked', '2027-02-01,leads_over_24h,,0', ...l].join('\n'))
  const one = (d) => S.cells(d, now).get(1)

  ok('completion counts planned answers, not stored rows', () => {
    assert.deepStrictEqual(one(db([job(1, ['a', 'b']), job(2, ['a'])], [ans(1, 'a'), ans(2, 'a')])), { planned: 3, answered: 2 })
  })
  ok('a retry fills the gap of the first try and is never counted twice', () => {
    const jobs = [job(1, ['a']), job(1, ['a'], { created_at: at(2), retry: { round: 1 } })]
    assert.deepStrictEqual(one(db(jobs, [])), { planned: 1, answered: 0 })
    assert.deepStrictEqual(one(db(jobs, [ans(1, 'a', at(1, 20))])), { planned: 1, answered: 1 })
  })
  ok('an answer from before the job, or later than two days, does not count', () => {
    assert.strictEqual(one(db([job(1, ['a'])], [ans(1, 'a', at(4))])).answered, 0)
    assert.strictEqual(one(db([job(1, ['a'], { created_at: at(6) })], [ans(1, 'a', at(1))])).answered, 0)
  })
  ok('a job that waits for its time is no failure, one that never started is', () => {
    assert.strictEqual(one(db([job(1, ['a'], { status: 'pending', scheduled_for: at(-1) })], [])), undefined)
    assert.deepStrictEqual(one(db([job(1, ['a'], { status: 'pending' })], [])), { planned: 1, answered: 0 })
  })
  ok('the answer of the next check does not repair the one before', () => {
    const jobs = [job(1, ['a'], { created_at: at(4) }), job(1, ['a'], { created_at: at(3) })]
    assert.deepStrictEqual(one(db(jobs, [ans(1, 'a', at(2, 23))])), { planned: 2, answered: 1 })
  })
  ok('a job at work right now is no failure', () => {
    assert.strictEqual(one(db([job(1, ['a'], { status: 'running', created_at: at(0, 1), scheduled_for: null })], [])), undefined)
    assert.deepStrictEqual(one(db([job(1, ['a'], { status: 'running', created_at: at(0, 3), scheduled_for: null })], [])), { planned: 1, answered: 0 })
  })
  ok('a planned check without a time is a gap with its reason, not a crash', () => {
    assert.match(S.board(db([job(1, ['a'], { created_at: null })], []), led(), now).completion.gap, /no usable time/)
    assert.strictEqual(one(db([job(1, ['a'], { created_at: '2027-01-29 08:00:00+00' })], [ans(1, 'a', '2027-01-29T08:01:00+00:00')])).answered, 1)
  })
  ok('a time without a zone is read as UTC', () => {
    const plain = (t) => t.slice(0, 23)
    assert.strictEqual(one(db([job(1, ['a'], { created_at: plain(at(3)) })], [ans(1, 'a', plain(at(3, -1)).replace('T', ' '))])).answered, 1)
  })
  ok('97.96 percent does not read as 98', () => {
    const jobs = Array.from({ length: 49 }, (_, i) => job(i, ['a']))
    const b = S.board(db(jobs, jobs.slice(1).map((j) => ans(j.prompt_id, 'a'))), led(), now)
    assert.deepStrictEqual(b.completion, { value: 97.9 })
    assert.match(S.text(b, now), /97\.9% \(target 98%, 48 of 49 answers\) {2}BELOW TARGET/)
  })
  ok('no planned check, or an old export, is a gap and never 0 or 100 percent', () => {
    assert.match(S.board(db([], []), led(), now).completion.gap, /schedule/)
    assert.match(S.board({ ...db([job(1, ['a'])], [ans(1, 'a')]), taken_at: at(9) }, led(), now).completion.gap, /export is from/)
  })
  ok('only brands in the ledger count, and only with a clean check', () => {
    const d = db([job(1, ['a']), job(2, ['a'], { client_id: 2 }), job(3, ['a'], { client_id: 9 })], [ans(1, 'a'), ans(3, 'a')])
    const b = S.board(d, led('2027-01-05,brand_on,1', '2027-01-05,brand_on,2', '2027-01-05,brand_on,3', '2027-01-06,brand_on,4', '2027-01-20,brand_off,4'), now)
    assert.deepStrictEqual([b.brandsClean, b.brandsAll], [{ value: 1 }, { value: 3 }])
  })
  ok('seven days are seven days, and one agency counts once', () => {
    const b = S.board('x', led('2027-01-25,agency_call,Old', '2027-01-26,agency_call,North', '2027-01-30,agency_call,north', '2027-01-30,cash_software,North,750', '2027-01-25,cash_service,Old,100', '2027-01-31,cash_software,North,-50.5'), now)
    assert.deepStrictEqual([b.conversations, b.cash7, b.gate.calls, b.gate.cash], [{ value: 1 }, { value: 699.5 }, { value: 2 }, { value: 799.5 }])
  })
  ok('a ledger nobody confirmed this week gives gaps, not zeros', () => {
    const b = S.board('no db', S.readLedger(head + '2027-01-20,checked\n2027-01-19,cash_software,North,750'), now)
    for (const x of [b.completion, b.leadsWaiting, b.conversations, b.cash7, b.brandsClean, b.gate.cash]) assert.ok(x.gap)
    assert.strictEqual(b.gate.verdict, '[DATA_GAP]')
    assert.ok(!/\b0 of|EUR 0\b/.test(S.text(b, now)))
  })
  ok('a ledger line that cannot be read stops the ledger with its number', () => {
    for (const [l, why] of [['2027-02-30,checked', /not a date/], ['2027-02-01,cash,North,5', /known kind/], ['2027-02-01,cash_software,,5', /needs a name/], ['2027-02-01,cash_software,North,"1,000"', /quotation/], ['2027-02-01,cash_software,North,1.000 EUR', /needs a number/], ['2027-02-01,cash_service,North,1,500', /1 or 1,500/], ['2027-02-01,cash_service,North,750,50,paid', /too many commas/], ['2027-02-01,agency_on,North,-5', /negative/], ['2027-02-01,brand_on,North', /account id/]]) {
      assert.throws(() => S.readLedger(`${head}${l}`), (e) => /^line 2: /.test(e.message) && why.test(e.message), l)
    }
    assert.throws(() => S.readLedger('date;kind;who;value;note'), /line 1/)
    assert.match(S.board('x', S.readLedger(`${head}2027-02-01,checked\n2027-03-01,cash_software,North,5`), now).cash7.gap, /after today/)
  })
  ok('the gate: go, pivot, stop, and the case no rule covers', () => {
    const v = (...l) => S.board('x', led(...l), now).gate.verdict
    const five = ['a', 'b', 'c', 'd', 'e'].map((a) => `2027-01-10,agency_on,${a},0`)
    assert.match(v(...five), /^GO.*pilots only/)
    assert.match(S.board('x', led('2027-01-05,agency_call,a'), now).brandsAll.gap, /brand_on/)
    assert.deepStrictEqual(S.board('x', S.readLedger(`${head}2027-05-03,checked\n2027-04-02,cash_service,z,9000`), Date.parse('2027-05-03T08:00:00Z')).gate.cash, { value: 0 })
    assert.doesNotMatch(v(...five, '2027-01-20,off,e'), /^GO/)
    assert.match(v('2027-01-10,agency_on,a,900', '2027-01-10,other_on,z,1100'), /^GO/)
    assert.match(v('2027-01-10,cash_service,z,3000'), /^PIVOT/)
    assert.doesNotMatch(v('2027-01-10,cash_service,z,3000', '2027-01-11,cash_renewal,y,99'), /^PIVOT/)
    assert.match(v('2027-01-10,cash_software,a,1499'), /^STOP/)
    assert.match(v('2027-01-10,cash_software,a,1500'), /^NO RULE/)
    assert.match(v('2026-12-30,cash_service,z,9000'), /^STOP/)
  })
  ok('the database is only ever read', () => {
    const src = fs.readFileSync(file, 'utf8')
    assert.ok(!/method:|writeFile|appendFile|sendMail|\.insert\(|\.update\(|\.delete\(\{/.test(src))
    assert.ok(!/\b(insert|update|delete|alter|drop|create|truncate)\b/i.test(S.SQL))
  })
  ok('the command: no source at all still ends well, and a broken file is named', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bg-board-'))
    const env = { ...process.env, SUPABASE_URL: '', SUPABASE_SERVICE_KEY: '' }
    const run = (...a) => spawnSync(process.execPath, [file, '--now', '2027-02-01T08:00:00Z', ...a], { encoding: 'utf8', env, cwd: dir })
    const none = run()
    assert.strictEqual(none.status, 0)
    assert.match(none.stdout, /no ledger at/)
    fs.writeFileSync(path.join(dir, 'l.csv'), `${head}2027-02-01,checked\n2027-02-01,leads_over_24h,,2\n2027-01-05,brand_on,1\n`)
    fs.writeFileSync(path.join(dir, 'd.json'), JSON.stringify([{ board: db([job(1, ['a'])], [ans(1, 'a')]) }]))
    const full = run('--ledger', 'l.csv', '--in', 'd.json')
    assert.match(full.stdout, /completion, 7 days: 100% \(target 98%, 1 of 1 answers\) {2}ok/)
    assert.match(full.stdout, /over 24 h: {3}2 \(target 0\) {2}BELOW TARGET/)
    assert.match(full.stdout, /weekly check: 1 of 1/)
    assert.ok(!full.stdout.includes('[DATA_GAP]'))
    fs.writeFileSync(path.join(dir, 'd.json'), '{"error":1}')
    const bad = run('--ledger', 'l.csv', '--in', 'd.json')
    assert.strictEqual(bad.status, 0)
    assert.match(bad.stdout, /not the result of --sql/)
    fs.rmSync(dir, { recursive: true, force: true })
  })
  console.log(`monday_scoreboard: ${n} passed`)
})().catch((e) => { console.error(e); process.exit(1) })
