# dry-cleaner-pos: for the Claude working on it

This runs a shop that takes real money. Setting up a new shop: follow [SETUP.md](SETUP.md).

## Rules

1. **Money is exact to the cent**, kept as whole cents. Never round a stored amount, never forgive a penny.
2. **Records are never changed or erased.** Everything is a fact in one log (`aggregates/`). A mistake is corrected with another fact, under a person's name.
3. **Never change a live shop's records by hand** or with a script against its database. Use the app's own screens.
4. **Refunds, voids and write-offs are the owner's**, with their PIN. Never charge or refund from a guess.
5. **Never print, store or repeat** a PIN, a key, a card number or a customer's details.
6. After any change: `node tools/bundle.js`, then `node tools/check.js`. Put it live after closing, with `setup/server.sh`. Look at the shop the next morning.
7. Everything a person typed goes through `esc()` before it reaches a page.

## Where things are

| Folder | What |
|---|---|
| `core/shop.js` | The shop's own details. The one file every shop changes |
| `core/abilities.js` | What each role may do |
| `aggregates/` | The facts and what they add up to: orders, money, customers, price book, staff |
| `core/` | The rules and screens' parts: pricing, tickets, pickup, route, reports. Runs on the tablet and on the hub |
| `station/app.js` | The screens. `station/v2.bundle.js` is built from the rest: never edit it |
| `hub/` | The server: takes facts, serves tablets, texts, e-mail, cards, backups, timed work |
| `sync/`, `store/` | How a tablet and the hub trade facts, and how a tablet keeps them |

No packages are used. Node 22 or newer has everything it needs.

## Finding code

Every function has a label, `/* @tags — what it does */`. Search them instead of reading files:

```
grep -rn "@refund" core hub station/app.js
grep -rn "@ar" core hub
```

The tags are always the same words:

- money: `@money @card @ar` (accounts and statements) `@collections @drawer @credit @refund @price @tax @payroll`
- the floor: `@intake @quick @detail @assemble @rack @pickup @quote @garment @order @bag @split @press @route`
- people: `@customer @employee @permission @timeclock @owner @sms @email @print @portal @receipt`
- the machinery: `@sync @hub @storage @fact @fold @backup @startup @watchdog @audit @settings @report @screen`

## A few things that surprise people

- A tablet decides nothing about money alone: the hub checks each fact again and may refuse it.
- The hub's timers (reminders, statements, backups) run in `hub/server.js`. Texts, e-mail, cards and automatic work each have an on/off line in `dcpos.env`.
- Some comments and names speak of an "older system" or `v1`: this began as one shop's second version. That code only reads old records and never runs in a new shop.
- Heat-seal tag numbers are called `hsl`.
