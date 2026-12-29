# dry-cleaner-pos: for the Claude working on it

This runs a shop that takes real money. Setting up a new shop: follow [SETUP.md](SETUP.md).

## Rules

1. **Money is exact to the cent**, kept as whole cents. Never round a stored amount, never forgive a penny.
2. **Records are never changed or erased.** Everything is a fact in one log (`aggregates/`). A mistake is corrected with another fact, under a person's name.
3. **Never change a live shop's records by hand** or with a script against its database. Use the app's own screens.
4. **Refunds, voids and write-offs are the owner's**, with their PIN. Never charge or refund from a guess.
5. **Never print, store or repeat** a PIN, a key, a card number or a customer's details.
6. After any change: `node tools/bundle.js` (it joins the pieces and builds the tablets' file), then `node tools/check.js` and `node tools/import-check.js`. Put it live after closing, with `setup/server.sh`. Look at the shop the next morning.
7. Everything a person typed goes through `esc()` before it reaches a page.

## Working without reading everything

This is a big program kept in small files, so that a small Claude plan can work on it too.

1. **Find the place:** `node tools/find.js refund card` prints every function about both, with its file and line. Or use the table below.
2. **Open that one file.** Pieces in `src/` are under 25 KB, other files under 45 KB. To read less, read around the line.
3. **Never open whole:** `station/v2.bundle.js`, and the 23 files joined from `src/` (`station/app.js`, `hub/server.js`, `core/ar.js` and the others
   listed in `tools/parts.js`). Change their pieces. A change made in a joined file is not lost: `node tools/parts.js --take`.
4. **One change in one conversation.** Commit it, then start a new one: an old conversation is read again with every message.

| To change | Start in |
|---|---|
| The shop's own name, stores, addresses | `core/shop.js`, the one file every shop changes |
| What each role may do | `core/abilities.js`; the hub's own look: `src/authority/` |
| Taking bags in, the quick drop | `src/app/17-quick-drop.js`, `core/intake.js`, `core/quick.js` |
| Detailing, prices on a ticket | `src/app/22` to `29`, `src/detailedit/`, `core/pricing.js` |
| Assembly, racking | `src/app/30` to `33`, `src/asmextras/`, `core/assembly.js`, `core/rack.js` |
| Pickup and payment | `src/app/13` to `16`, `src/pickup/` |
| Cards | `src/cardpointe/`, `src/cardonfile/`, `src/server/04-card-watch.js`, `src/server/05-card-doors.js` |
| Turning on a card reader | `setup/card-reader.js` (the owner runs it, never you); its check: `node tools/reader-check.js` |
| House accounts and statements | `src/ar/`, `src/app/11-money-owed.js` |
| The route and the driver | `src/app/34`, `35`, `src/routedoor/`, `src/route/`, `src/vanscan/` |
| Tickets, tags, receipts | `core/print.js`, `src/app/36-printing.js` |
| Customers | `src/custform/`, `src/app/12-customers.js`, `aggregates/customers.js` |
| Bringing in customers from a file | `core/custimport.js`, `hub/customersin.js`, `src/app/40a-customer-import.js`; its check: `node tools/import-check.js` |
| Texts and e-mail | `hub/smsgate.js`, `core/texts.js`, `src/server/02` and `03`, `src/services/02-reminders.js` |
| The office screens | `src/app/37` to `46` |
| Payroll and the time clock | `src/payroll/`, `src/app/06-time-clock.js`, `aggregates/timeclock.js` |
| What the hub answers | `src/server/08-routes-1.js`, `09-routes-2.js` |
| The books: what a payment does | `src/money/`, `src/orders/` |
| How tablets and hub trade facts | `sync/`, `store/`, `src/station/`, `src/hub/` |
| How the hub keeps its records and reads them back | `hub/factlog.js`, `hub/hubfollow.js`, `hub/readings.js`, `hub/sqlite-store.js` |

`core/` holds rules and parts of screens, and runs on the tablet and on the hub. `aggregates/` holds the facts and what they add up to. `hub/` is the
server. No packages are used. Node 22 or newer has everything it needs.

A new function gets a label right above it, `/* @tags — what it does */`. A new piece goes right after `12-…` as `12a-new-name.js`, with a first line
like the others'.

The tags are always the same words:

- money: `@money @card @ar` (accounts and statements) `@collections @drawer @credit @refund @price @tax @payroll`
- the floor: `@intake @quick @detail @assemble @rack @pickup @quote @garment @order @bag @split @press @route`
- people: `@customer @employee @permission @timeclock @owner @sms @email @print @portal @receipt`
- the machinery: `@sync @hub @storage @fact @fold @backup @startup @watchdog @audit @settings @report @screen`

## A few things that surprise people

- A tablet decides nothing about money alone: the hub checks each fact again and may refuse it.
- The hub's timers (reminders, statements, backups) run in `hub/server.js`. Texts, e-mail, cards and automatic work each have an on/off line in `dcpos.env`.
- Some comments and names speak of an "older system" or `v1`: this began as one shop's second version. That code only reads old records and never runs in a new shop.
- The hub does not hold every record in memory: the database does, and a small server lasts because of it. In `hub/`, ask `hub.view('orders')` for
  what the records add up to, and `hub.readings.each(0, null, fn)` to walk them one at a time. `hub.facts()` loads all of them: only in a test.
- Heat-seal tag numbers are called `hsl`.
