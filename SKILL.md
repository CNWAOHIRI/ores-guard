---
name: ores-guard
description: Check agent spending limits and prevent duplicate tool reservations in SQLite. Use when this task is requested.
---

# Ores Tech · ores-guard

Use a stable request id and integer amountMicros. A successful call reserves budget. Only reserve when authorized.

Use Node.js 24 from the repository root. Review the code and run npm ci and npm test before use. Adapt this ES module example to the requested input.

```js
import {guard} from './guard/index.mjs'
process.env.LAB_DB=':memory:'
console.log(await guard({
  "id": "one",
  "amountMicros": 1,
  "tool": "reader"
}))
```

Source: https://github.com/CNWAOHIRI/ores-guard
