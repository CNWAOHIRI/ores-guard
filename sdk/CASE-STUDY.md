# Does Guard reduce work beyond shared caching?

In the original Mac run, Guard matched shared caching with concurrent duplicate merging (singleflight) on upstream calls and valid replies in all 20 cases. It took longer in every comparison. Teams already using both techniques have no demonstrated call-count reason to switch.

## Results at 100 simulated agents

| Pattern | Private calls | Shared calls | Singleflight calls | Guard calls | Guard served | Singleflight ms | Guard ms |
|---|---:|---:|---:|---:|---:|---:|---:|
| Unique |400|400|400|400|400|0.533|3.768|
| Warm |100|100|100|100|400|0.341|2.256|
| Burst |400|400|80|80|400|0.382|2.049|
| Mixed |100|100|50|50|400|0.335|1.263|
| Limited |25|25|25|25|200|0.221|1.058|

The burst run avoided 320 of 400 calls with either merging implementation. The limited run denied 200 requests under a common cap. Denials are a service tradeoff. Four waves, two scopes, 10/25/50/100 agents, five trials per setting and median elapsed time. The callback yields to Node and returns a deterministic value. All agents share one process. No network latency, customer traffic or invoices were measured. Timing includes local bookkeeping and can vary by machine.

## Pilot decision

1. Select one deterministic read with an independent correctness check. Authorize every caller before lookup. Build scope from trusted tenant and permission versions. Include all inputs, source revision, model settings and verifier version in state. Keep callback inputs immutable.
2. Run shadow alongside existing controls for a week. Record aggregate completions, errors, would-be blocks of successful calls, verified output disagreements, p95 latency and provider charges per completed task. Shadow executes even over budget. Use a separate ledger.
3. Compare against the current cache plus singleflight on matched traffic. Only consider a small opt-in enforcement trial after zero observed conflicts and useful blocks of waste, with an agreed latency limit. Revert to shadow on any incorrect reuse, lost valid response or latency breach. Keep independent provider limits active. Require lower measured cost per correct task before claiming savings.

## Internal review and boundaries

Use trusted callbacks only. Never cache writes or secrets. Permanent failures can suppress subsequent calls even with caching disabled. Keep writes outside this pilot. TTL limits reuse, not memory retention. Close and discard instances after use. Pending work needs external deadlines and concurrency limits. A callback awaiting its own merged key can deadlock.

SQLite stores daily reserved amounts across all scopes sharing a file. Use a private directory per budget, consistent caps and a trusted clock. Sharing a file does not distribute cache or pending reads. Report counters are instance-local. Unknown charges retain reservations. Underestimated costs can exceed the cap. This SDK cannot control calls that bypass it. Keep raw traces, databases and results out of source control. No independent audit has been performed.
