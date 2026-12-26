#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
src=$PWD
out=$(mktemp -d "$PWD/results.XXXXXX")
node --test *.test.mjs
python3 -B test_python.py
npm pack --offline --ignore-scripts --silent --pack-destination "$out"
cd "$out"
node "$src/bench.mjs"
mkdir -p node_modules/@orestech/guard
tar -xzf orestech-guard-0.4.0.tgz -C node_modules/@orestech/guard --strip-components=1
node --input-type=module <<'JS'
import {Fleet} from '@orestech/guard/fleet'
import {Guard} from '@orestech/guard'
import {audit} from '@orestech/guard/audit'
import {localCall} from '@orestech/guard/ollama'
import assert from 'node:assert/strict'
import report from './summary.json' with {type:'json'}
for(const f of [Guard,Fleet,audit,localCall])assert.equal(typeof f,'function')
assert.equal(report.comparisons.length,20)
for(const r of report.comparisons){
 assert.equal(r.deltaServed,0)
 assert.equal(r.served+r.blocked,r.agents*4)
 assert.ok(r.ores<=r.singleflight)
}
JS
echo "Checks complete. Dashboard at $out/dashboard.html"
