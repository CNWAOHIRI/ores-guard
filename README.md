# Ores Tech · Guard

Reserve tool budgets in SQLite using unique request IDs. Reservations do not transfer funds.

## Local tests

Use Node.js 24 and npm.

```sh
npm ci
npm test
```

Run this example from the repository root in an ES module.

```js
import {guard} from './guard/index.mjs'
process.env.LAB_DB=':memory:'
console.log(await guard({
  "id": "one",
  "amountMicros": 1,
  "tool": "reader"
}))
```

---
Built by **Ores Tech** · Agent Services
