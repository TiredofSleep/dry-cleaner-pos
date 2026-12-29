# Setting up a shop

Written for a Claude to follow with the shop's owner. A person who knows a little about servers can follow it too.

**Rules for the helper.** Ask the owner for what only they know. Never type, print or repeat a PIN, a password, a card number or a key; the owner enters those. Do one step, check it, then the next. If a check fails, stop and fix that first.

## 1. Look at it on this computer

```
node setup/try.js
```

Open the address it prints, name the tablet `Counter1` and tap **Enroll on this test hub**. Let the owner fill in the first day and click around with a made-up customer. Press Ctrl+C when done.

## 2. Make it their shop

Open `core/shop.js`. Ask the owner for each line and change it: the name, the stores and their phones, the weekdays each store is closed, the days clothes are pressed, the time zone, the state, the web addresses, and the "Your rights" words for staff (check them against the state's labor department).

- The first store is number 1. It is the plant, or the only store.
- `HUB_URL` and `CUSTOMER_URL` are the address from step 3, like `https://hub.yourshop.com`.
- **Your own money rules** are lines there too: whether cash is rounded to the nickel, what a drawer starts with, holiday pay, unused vacation, the credit for a review. Holiday pay and the vacation payout start turned off. Have the owner decide each with their accountant.
- A picture for tickets: put a `.jpg` or `.png` in `station/` and name it in `LOGO`.
- The icon on the tablets: replace `station/dcpos-icon-192.png`, `station/dcpos-icon-512.png` and `hub/public/dcpos-mark.jpg` with pictures of the same size.

Then run the check. Everything must pass:

```
node tools/bundle.js
node tools/check.js
```

## 3. A server and an address

The owner signs up and pays for both.

1. A small **Ubuntu 24.04** server with at least 1 GB of memory, used for nothing else. Sign in with a key, not a password.
2. A web address for it, like `hub.yourshop.com`: an A record that points at the server's IP address.

Copy this folder to the server (for example to `/root/dry-cleaner-pos`). Then, on the server:

```
cd /root/dry-cleaner-pos
bash setup/server.sh hub.yourshop.com
```

It installs Node and Caddy, makes the shop's keys, starts the hub and gives it an https address. The last lines say whether that address answers. Run it again after fixing what it names; it keeps the keys and the records.

**The keys are in `/opt/dcpos/dcpos.env`.** Have the owner copy that file to a safe place that is not this server, now. Without `DCPOS_V2_BACKUP_KEY` no backup can be opened.

## 4. The first tablet

On the server:

```
/opt/dcpos/node/bin/node /opt/dcpos/app/setup/setup-code.js
```

On the tablet, open `https://hub.yourshop.com/station/` in Chrome, give the tablet a name (like `Counter1`; a name with `Assembly` in it sees every store's work), and type the code. The first-day screen opens: the owner types their name, a PIN, the sales tax and the price list (one item a line: `Shirt, Laundered Shirts, 3.50`).

Then in **Admin**: the staff and their PINs, opening hours, the price book. Every other tablet: **Admin → Devices → Set up a phone** makes its code.

## 4b. Your customers from the old system

In the old system, export the customer list as a **CSV** file (from an Excel file: Save As → CSV). On a tablet: **Admin → Customers → 📥 Bring in from a file**. Pick the store and the file, look at the columns it guessed, read the list of who is left out and why, then the owner's PIN.

- **Nobody is texted** unless you tick that they agreed, or the file has a yes-or-no column that says so. A column of people who said no ("Do Not Text") always wins. The first time each one comes in, the counter is asked to check their details and to ask about texts.
- **Money does not come over.** What a customer owed, or their store credit, is a note the counter sees once. Keep the old list, and settle those in the old system or put them in by hand. Cards on file, past tickets and photos do not come over either.
- The same file twice adds nobody twice. Two lines about one person (the same name and phone) become one.
- Card numbers and social security numbers found in the notes are left out.
- Wrong file? **↩ Take them back** on the same page takes out everyone the shop has not used or changed since. Do it while every tablet is online: a ticket still waiting on one would belong to somebody taken out. Nothing is erased, and the right file can go in after it.

Try it with ten customers first. If your old system's file is an odd one, a Claude can turn it into a plain CSV for you: keep it on your own computer, because it is your customers' private information.

## 5. Paper

Without anything more, tickets print through Chrome's print box. For printing with no box, and for two printers on one computer, set up the print helper: [setup/PRINTING.md](setup/PRINTING.md).

## 6. Backups, before the first real ticket

The hub writes one encrypted copy of its records to `/opt/dcpos/data/offsite/` about once an hour, and each garment photo once to the `photos` folder in it. **They must also leave the server.** From a computer at the shop, every night:

```
scp root@hub.yourshop.com:/opt/dcpos/data/offsite/dcpos-hub.enc dcpos-hub-DATE.enc
scp -r root@hub.yourshop.com:/opt/dcpos/data/offsite/photos .
```

Set this up as a scheduled task that keeps at least 30 days of the first file and every photo. **Not in the copy:** files put on the message board and on the Signs and forms shelf. Keep the originals of those.

Prove it once: on any computer with this code and `DCPOS_V2_BACKUP_KEY` set in the environment,

```
node hub/restore.js --check dcpos-hub-DATE.enc
```

**To rebuild a lost shop:** do step 3 on a new server, then put the `dcpos.env` you kept in a safe place back over the new `/opt/dcpos/dcpos.env` (only the old key opens the copy). Copy the newest `.enc` file and the photos to `/root/copy`, and on the server, as root:

```
systemctl stop dcpos-hub
mv /opt/dcpos/data /opt/dcpos/data-old
cd /opt/dcpos/app
set -a; . /opt/dcpos/dcpos.env; set +a
/opt/dcpos/node/bin/node hub/restore.js --from /root/copy/dcpos-hub-DATE.enc --to /opt/dcpos/data --photos /root/copy/photos
chown -R dcpos:dcpos /opt/dcpos/data
systemctl start dcpos-hub
```

The restore says how many records it put back. The tablets get back in by themselves when the address is the same.

## 7. A practice day

Before customers: make one ticket of each kind the shop takes, detail it, rack it, open the drawer, take cash, a check and a card for a dollar, refund one, close the drawer, and look at the day's report and the sales tax. Every number must match what the owner works out by hand. Void the practice tickets.

## 8. Later, one at a time

Each is off until its line in `/opt/dcpos/dcpos.env` says `on`. After a change: `systemctl restart dcpos-hub`. The hub says at its start what is missing (`journalctl -u dcpos-hub -n 30`).

| What | Lines | Needs |
|---|---|---|
| Texts | `DCPOS_V2_SMS=on`, `DCPOS_V2_TWILIO_SID`, `DCPOS_V2_TWILIO_TOKEN`, `DCPOS_V2_TWILIO_FROM` | A Twilio account and a registered number. At Twilio, set the number's "A message comes in" to `https://hub.yourshop.com/api/sms/inbound` (HTTP POST). Without it no reply, and no STOP, ever reaches the shop |
| The page where customers look up their order (`/track.html`), and pickup requests and reviews from the shop's web site | `DCPOS_V2_PUBLIC_FORMS=on` | For the requests, a web site that sends them. With `PUBLIC_BOOKS: true` in `core/shop.js` this also shows the month's sales to anyone; it starts false |
| E-mail | `DCPOS_V2_EMAIL=on`, `DCPOS_SMTP_HOST`, `DCPOS_SMTP_PORT`, `DCPOS_SMTP_USER`, `DCPOS_SMTP_PASS`, `DCPOS_SMTP_FROM`, `DCPOS_SMTP_BCC` (the owner's own address, for alarms) | A mailbox |
| The hub's daily work (reminders, statements, month end) | `DCPOS_V2_AUTOMATION=on` | E-mail on |
| A card reader the hub runs itself | the helper below writes them | A CardPointe merchant account, and a reader at every counter |
| QuickBooks (the hub only reads it) | `DCPOS_QBO_CLIENT_ID`, `DCPOS_QBO_CLIENT_SECRET`, `DCPOS_QBO_REDIRECT` | An app of your own at Intuit's developer site |

`ADDRESS_LOOKUP: true` in `core/shop.js` suggests street addresses as they are typed. It sends what is typed to OpenStreetMap's public server, so it starts false: read their usage policy first.

Turn texts on only after the ready-text words read right on a test phone.

### A card reader the hub runs itself

The shop needs a CardPointe merchant account and a CardPointe reader for each counter. Another company's reader cannot be connected; keep running it by hand and typing the approval code.

**Card numbers never reach this system.** The reader sends the number to the card company, which gives back a stand-in for it (a token) and the last four digits. When a card is typed into the company's secure box to be saved, its security code passes through the hub once and is not kept. The shop still answers for its own card agreement, disputed charges, the yearly card-security (PCI) form and its keys.

**Ask the card company for,** in the shop's own name: the site name, the merchant ID, the API user name and password, the reader's web address and its key, all for the *live* side. Ask whether they must test and approve the set-up first: until they do, the live side refuses every login, and it looks just like a wrong password. ([How the first shop got through it, page by page](https://github.com/TiredofSleep/Custom-POS/blob/main/docs/CARDPOINTE-ONBOARDING.md).) The reader must be on the same merchant ID as the account. The serial number is on the reader's back.

**The owner does this alone,** in their own window on the server (the server company's web page has a Console button). It asks for each thing, has the card company check it, charges nothing, and then turns it on:

```
cd /root/dry-cleaner-pos
/opt/dcpos/node/bin/node setup/card-reader.js
```

**For the helper, a person or a Claude:** never run it yourself, and never ask for, read, or keep a key, a password or a merchant statement. It will not take answers from a program. If a line is refused, it says in words what is wrong; that sentence is all you need to help. If going live fails, what the server said is in `/opt/dcpos/reader-setup.log`; it holds no keys.

Then a sale of one dollar on the owner's own card, its refund, and both found on the card company's web site.

**Who to call.** Declined cards, deposits, disputed charges or a broken reader: the card company's own support (a ticket inside CardPointe, or the line on [cardconnect.com](https://cardconnect.com/)). It can see the shop's account. Help with connecting the reader to this system: [custompos.org/contact.html](https://custompos.org/contact.html).

**If a reader breaks,** `setup/card-reader.js --own-machine` puts the shop back on a card machine of its own in about a minute. Sales the reader took can still be refunded. A new reader: ask the card company to put it on the account, then run the helper again; Enter keeps every other answer.

## Changing the code later

Change it in the folder you edit, never in `/opt/dcpos/app`. Then `node tools/bundle.js`, `node tools/check.js`, and `bash setup/server.sh hub.yourshop.com` again, after closing time. If the new code does not start, the script puts the old code back.
