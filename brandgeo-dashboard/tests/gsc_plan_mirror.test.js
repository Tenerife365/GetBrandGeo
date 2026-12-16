// The client gate src/lib/gscPlan.ts mirrors netlify/functions/_gsc_plan.js
// (ruling D1, Growth and up). A min plan changed on one side only fails here.
'use strict'
const assert = require('assert')
const fs = require('fs')
const path = require('path')
const server = require('../netlify/functions/_gsc_plan')

const ts = fs.readFileSync(path.join(__dirname, '..', 'src', 'lib', 'gscPlan.ts'), 'utf8')
const m = ts.match(/export const GSC_MIN_PLAN = '([a-z_]+)'/)
assert.ok(m, 'gscPlan.ts declares GSC_MIN_PLAN')
assert.strictEqual(m[1], server.GSC_MIN_PLAN)
assert.ok(/planRank\(plan\) >= planRank\(GSC_MIN_PLAN\)/.test(ts), 'gscPlan.ts compares ranks the same way')
assert.strictEqual(server.gscAllowedFor('essentials'), false)
assert.strictEqual(server.gscAllowedFor('growth'), true)
console.log('4 checks passed')
