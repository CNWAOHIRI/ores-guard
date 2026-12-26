# Ores Tech | Guard 0.4 local pilot
Node 22.15+, npm, Python 3.9+. No npm dependencies. Install the local tarball with npm install ./orestech-guard-0.4.0.tgz --offline --ignore-scripts. For Python keep ores_guard.py beside bridge.mjs and guard.mjs. Python uses Node, no pip install. The bridge is sequential. Do not call it recursively from callbacks.

## Start here

Run `bash release.sh` from sdk. This checks Node and Python, packs the SDK offline, replays 20 simulated workloads and tests package imports. Look inside the printed results directory for the tarball, summary.json and dashboard.html. No keys or running models required.

Wrap the tool dispatcher once so the model need not discover or select Guard. Begin in shadow mode. See [measurements and rollout](CASE-STUDY.md).

## Node
```js
import {Guard} from './guard.mjs'
const guard=new Guard()
const request={scope:'tenant1',action:'read',state:'revision1',maxMicros:10,cacheable:true}
const decision=await guard.run(request,()=>({ok:true,verified:true,costMicros:5,value:42}))
console.log(decision.status,guard.report())
guard.close()
```
## Python
```python
from ores_guard import Guard
with Guard() as g:
    print(g.run(dict(scope='a',action='read',state='v1',maxMicros=10),lambda:dict(ok=True,costMicros=5,value=42)))
```
Default shadow executes valid calls. Enforce explicitly via mode set to enforce. Handle blocked status before accessing result. Cache only verified read-only results. Scope must include tenant and permissions. State must include all inputs and dependencies. Use opaque IDs. Permanent failures can block valid retries if state is incomplete. Temporary retries warn after three retries. Set independent time and turn limits. Memory expires for reuse after 60s, up to 1024 keys. Daily budget defaults to $10 per instance. Use file option with private SQLite path for persistent UTC reservations. Unknown charges retain full reservation. Callbacks can exceed declared bounds. Guard runs concurrent duplicates independently. Fleet from ./fleet.mjs uses the same API and can join matching concurrent cacheable reads on one instance in enforce mode. Handle joined like reused. A retry status requires a fresh decision after an unverified leader. Exceptions propagate. Wait for all calls before closing. Python passes callback results to a local Node process. Avoid sensitive data.

## Optional audit
Pass audit(file) from audit.mjs an absolute path for one regular chronological JSONL file up to 32 MiB. One event per line, ts in epoch milliseconds, nonnegative costMicros in millionths USD. Example
```json
{"ts":1700000000000,"scope":"tenant1","state":"input-v1","action":"read","costMicros":70,"ok":true,"verified":true,"permanent":false,"cacheable":true,"resultId":"output1"}
```
Use stable opaque resultId for verified cacheable outputs. Omit prompts and credentials. Use the same ID only for equivalent outputs. No automatic log search. Only aggregates enter reports. Replay ignores budgets. Candidate costs exclude observed conflicting outputs and successful calls that would be blocked. Later actions are held fixed. No causal savings claim.

## Limits
Local Ollama receives only synthetic prompts during the batch. Prices assume $3 input and $15 output per million tokens without cache discounts. No actual spend measured. Ollama module accepts a developer verifier. Include model digest and verifier version in revision for real use. Local tests do not establish production reliability or security. The npm package is private. The MIT license covers this SDK directory only.
