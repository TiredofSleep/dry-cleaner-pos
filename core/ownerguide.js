'use strict';
const SHOP = require('./shop');
const HOST = SHOP.SERVER_AT, SITE = SHOP.SERVER_SITE;

const PAGES = [
  { id: 'down', title: 'No tablet can reach the hub', kinds: [], steps: [
    'Keep working. Every tablet holds its own copy, takes tickets and cash, and catches up by itself later. Cards on the reader, texts and e-mail wait.',
    'First look at the shop\'s internet: does any web page open on that tablet? If not, it is the internet, not the hub. Restart the internet box.',
    'If other pages open, look on your phone (Wi-Fi off) at ' + SHOP.HUB_URL + '/v2/health/live. A line with "ok":true means the hub is fine and the shop\'s internet is the trouble.',
    'If that page does not open: sign in at ' + SITE + ', open the server, press Power, then Power cycle. It is back in about two minutes. Nothing is lost.',
    'Still down after ten minutes: go to "A person who knows servers".'] },
  { id: 'tablet-refused', title: 'A tablet says "The hub refused this tablet", or a new one needs setting up', kinds: ['revoked-use', 'unknown-device', 'setup-codes'], steps: [
    'On any tablet that works: Admin → Devices → [[📱 Set up a phone]]. A manager\'s PIN gives a 6-letter code, good for 15 minutes.',
    'On the tablet with the trouble, press [[📱 Use a setup code]] (a new one: [[📱 Set up this device]]) and type the code. It keeps its name and any work it has not sent.',
    '⚠ If its screen says some records have not reached the hub yet, never clear that browser\'s data. That work is only on that tablet.',
    'A brand-new tablet: open ' + SHOP.HUB_URL + '/station/ in Chrome, give it one word for a name, then type the code. Then Settings: check the store. If it has a printer, see "A printer does not print, or a new counter computer".',
    'An alarm that a cut-off tablet tried to send: nothing it sent was taken. If it is a tablet you still use, give it a code. If it was lost, somebody has it switched on.',
    'An alarm about wrong setup codes: somebody on the internet is guessing. Nothing got in. Wait ten minutes before you make a code.'] },
  { id: 'printer', title: 'A printer does not print, or a new counter computer', kinds: [], steps: [
    'The shop can go on. The ticket is saved whether or not the paper came out. Print it again later: the customer\'s card → 🕘 Order history → tap the ticket\'s line → [[🖨 Reprint]].',
    'The printer first: paper in, lid shut, no red light. Turn it off and on. Then restart the computer. The small print helper on it starts again by itself.',
    'On that computer open Settings. The line under the boxes says whether the print helper is running and names its printers. Press [[🖨 Print a test ticket (real barcode)]].',
    'Still nothing: take the tick off "Local Print Agent on this PC" there, and Save. From then on each ticket opens the browser\'s own print box. Pick the printer and press Print. The barcode still scans.',
    'So that box picks the right printer by itself: Windows Settings → Bluetooth & devices → Printers & scanners. Turn off "Let Windows manage my default printer", tap the ticket printer, then "Set as default".',
    'A new printer in place of an old one: take the old one off first (Printers & scanners → the old one → Remove), for two printers cannot have one name. Let Windows add the new one, then give it the old one\'s name (Printers & scanners → the printer → Printer properties). The print helper finds a printer by its name.',
    'A new counter computer: set it up like a new tablet first (the page just before this one). Then Settings: pick the store, tick "Send tickets to the printer on this PC", leave "Local Print Agent" without a tick, and Save. Make the ticket printer the default one, as above.',
    'Printing with no box to press, or two printers on one computer, needs the print helper. "A person who knows servers" can put it on: it is in the code on GitHub, with setup/PRINTING.md.'] },
  { id: 'tablet-trouble', title: 'One tablet is behind, stuck, or shows an error', kinds: ['tablet-behind', 'tablet-sync', 'tablet-error', 'diag', 'not-allowed', 'unregistered', 'too-large'], steps: [
    'The shop can go on. Use another tablet meanwhile. Nothing on this one is lost: it keeps its work until the hub takes it.',
    'On that tablet: finish what is on the screen, then press ↻ in Chrome. Look at its Wi-Fi: does another web page open?',
    'Still stuck: close Chrome all the way, open it again, and leave it on Home for ten minutes.',
    'Still stuck: restart the tablet or computer. Then Admin → Devices shows whether it has caught up (Behind says 0).',
    '⚠ Never clear that browser\'s data to fix it. Work it has not sent would be gone.',
    'If staff see the same error on every tablet, it is not the tablet: go to "The hub freezes, is slow, or a step of it stopped".'] },
  { id: 'tablet-lost', title: 'A tablet or phone is lost or stolen', kinds: ['pin-door', 'pin-locked', 'text-volume', 'email-volume', 'refund-volume', 'staff-outranked'], steps: [
    'Admin → Devices: find it by name and press [[🚫 Cut it off]]. It can send and read nothing from that moment. (You can set it up again later with a code.)',
    'Change the PIN of anyone who used it: Admin → Payroll & Staff, tap the person, type a new PIN, Save.',
    'An alarm about many texts, refunds or wrong PINs from one tablet: ask who was using it. If nobody can say, cut it off first and ask after.'] },
  { id: 'stop', title: 'Stop texts, e-mail, cards, the automatic work or the website forms right now', kinds: [], steps: [
    'Admin → Integrations: press [[⏸ Stop]] beside Texting, E-mail, Card charges, Automatic work or Website forms. It asks for your PIN. It takes about 15 seconds.',
    'Home shows a red line on every tablet while something is stopped. The same place has [[▶ Turn back on]].',
    'While e-mail is stopped the hub cannot e-mail you its alarms either. Look at Admin → Devices once a day.',
    'A text that was due while texting was stopped does not go by itself later, and neither does one that was waiting for morning. Messages lists them as not sent. Call those customers, or send it again from there.',
    'If it says a card, the statements or a run of texts is under way, wait a few minutes and press it again. Nothing is cut in half.'] },
  { id: 'slow', title: 'The hub freezes, is slow, or a step of it stopped', kinds: ['event-loop', 'hub-step', 'timer', 'uncaught', 'unhandled-rejection', 'crash', 'store-refusing-writes', 'boot-slow', 'money-timer-late', 'invariant'], steps: [
    'The shop can go on. After closing time: Admin → Devices → [[🔄 Restart the hub]] (a manager\'s PIN). It is away for about 15 seconds; the tablets carry on.',
    'Look at the alarm list the next morning. If the same alarm is back, restart once more that night.',
    'Back again the third day: go to "A person who knows servers", and read them the alarm word for word.',
    'An alarm that says a start was slow needs nothing by itself. It means the shop\'s records have grown; a bigger server cures it (see "The server is low on memory or disk").'] },
  { id: 'cutoff', title: 'The hub stopped in the middle of a job', kinds: ['work-cut-off'], steps: [
    'The alarm names the job. What had gone out stays done, and no saved card is charged twice for the same month.',
    'The monthly run: the Money owed tab → [[📑 Account Statements]] → [[📧 Email all statements]]. It leaves out everyone who had theirs this month.',
    'Saved cards: look at the Activity log of that morning. Each card it charged has a "Monthly auto-charge" line. An account that pays by saved card and has no such line still owes: open the customer and charge the card there.',
    'The sales tax e-mail: if your accountant did not get last month\'s, open Admin → Reports, press [[Last month]], then [[Print the sales & tax page]], and send that.',
    'A card refund: do not press refund again. Look on the card company\'s own page, or call them, whether the money went back. If it did, tell the customer; the ticket here can wait for a person to set it right.',
    'Reminder texts: nothing to do. The next reminder comes by itself. For the route, call the customers you were not going to see otherwise.',
    'Then mark the alarm [[✓ Seen]].'] },
  { id: 'memory', title: 'The server is low on memory or disk', kinds: ['memory-high', 'memory-critical', 'memory', 'disk-low', 'disk', 'store-refusing', 'upload-cap', 'website-form-cap'], steps: [
    'Memory: Admin → Devices → [[🔄 Restart the hub]], after closing time. That gives back what it can.',
    'If the alarm returns within a week, the server is too small for the records it holds. A bigger one is a few dollars more a month and loses nothing.',
    'After closing time: sign in at ' + SITE + ', open the server, press Power off and wait until it says off. Then Resize → CPU and RAM only → the next size up → Resize. When it is done, press Power on. The shop is back in about five minutes.',
    'Disk: the same, but choose the size with more disk ("Disk, CPU and RAM"). A disk can grow but never shrink back.',
    'Do this within a week of the first alarm. Within a day if it says critical, names less than 500 MB of disk, or says the hub could not save.',
    'An alarm about too many forms or photos in an hour needs nothing: somebody filled in too many, and the hub stopped listening for a while.'] },
  { id: 'texts', title: 'Texts are not going out', kinds: ['texts-note', 'website-texts'], steps: [
    'Admin → Integrations: Texting must say ON and Twilio keys "set on the hub".',
    'Sign in at console.twilio.com. Look at the balance on the first page: an empty balance stops every text. Turn on auto-recharge there.',
    'One customer only: open their card. A phone with texts off, a landline or a STOP does not get texts. A STOP ends only when they text START from that phone.',
    'To change what a text says: Admin → Stores & rules → [[✏️ Change the words]]. The PIN box shows what a customer would read before you save.',
    'No automatic text goes out while the store is shut or on a closed day. It waits for the next opening. If texts wait on a day you are open, check that store\'s opening hours: Admin → Stores & rules → tap the store.',
    'Twilio says the password or token was changed: see "Change a password the server uses".'] },
  { id: 'email', title: 'E-mail or statements are not going out', kinds: ['alert-email', 'email'], steps: [
    'Admin → Integrations → [[🔌 Check the mail server]]. It says in words whether the mail company let it in.',
    'If it says the sign-in was refused, the mailbox password was changed or ended: see "Change a password the server uses".',
    'A statement that did not go: the Money owed tab → [[📑 Account Statements]] → the account → [[📧 Email]] sends it again. [[🖨 Print]] always works.'] },
  { id: 'cards', title: 'Cards do not work, or a card alarm', kinds: ['money-step', 'money-alarm', 'card-link-lost', 'card-recovered', 'paylink-unbooked', 'paylink-overpaid', 'paylink-needs-allocation', 'paylink-found', 'orphan-capture', 'card-link', 'card-unconfirmed', 'card-unbooked'], steps: [
    '⚠ Never run a card a second time because the first answer did not come. Look first.',
    'Admin → Devices → Card answers being checked: press [[🔎 Look it up]]. It asks the card company what happened and moves no money. Then press the answer it offers: that it charged, or that it did not.',
    'The reader does nothing: unplug it, count to ten, plug it in, wait two minutes. Then try one sale.',
    'The reader is broken and customers are waiting: run cards on another card machine and have the server put back to "your own card machine" (SETUP.md, step 8). It takes about a minute, and what the reader took can still be refunded.',
    'A new reader in place of an old one: ask the card company to put it on your account first. Then tell the hub its serial number, from the label on its back: "Change a password the server uses" has a line for each counter\'s reader. Then try one sale.',
    'The bank sent a customer the same card with a new date: open the customer → 💳 Cards on file → [[✏️ Edit]] and type the new expiry. A card with a new number is a new card: [[➕ Add card]].',
    'Every card fails: call the card company\'s support line, on your statement from them. Take cash or a check, or let the customer pay when they come back.',
    'Money the customer paid twice: give it back as store credit first. A card refund costs a fee.',
    'The morning check says a deposit does not match: compare that day\'s card total here with the card company\'s own page. One day\'s difference of a late batch is normal and rights itself the next day.'] },
  { id: 'money', title: 'An alarm about a ticket\'s money', kinds: ['double-credit', 'double-bill', 'double-collect', 'duplicate', 'duplicate-pickup', 'duplicate-number', 'orphan', 'orphan-piece', 'prepaid', 'left-prepay', 'stranded', 'recovered', 'invalid', 'invalid-payload', 'suspect', 'suspect-double', 'money-on-voided', 'guard-fault', 'books-off', 'drawer-overshort', 'drawer-morning', 'rounding', 'credit-proposal', 'paylink-billed', 'paylink-carry', 'witness-lost', 'store-inconsistent'], steps: [
    'Nothing was lost: the hub writes down what happened, and says when two things do not fit.',
    'Open the ticket the alarm names (Search, type its number) and tap [[📜 History]] at the bottom: who did what, and when.',
    'The same payment entered twice: open the customer\'s card → [[💳 Payments & reversals]] → [[↩ Reverse…]] beside the wrong one. Read what it says before your PIN: for a card payment it can send the money back.',
    'A customer who paid too much: Admin → Customers, find them, and press [[🎟]] on their row. It gives store credit, with your PIN and a reason. A customer who still owes: it is on the list under Money owed.',
    'A drawer over or short: count it again with the slip in hand before you change anything. A few dollars either way is not worth a change. What each drawer starts with is a box on Admin → Stores & rules → Shop rules.',
    'When it is right, mark the alarm [[✓ Seen]]. If you cannot make it right, write down the ticket number and the alarm\'s words and leave it open. It harms nothing by waiting.'] },
  { id: 'tickets', title: 'An alarm about a bag, a rack spot or a piece', kinds: ['equal-priced-bags', 'bay-split', 'bay-kept', 'bay-conflict', 'bag-pieces', 'rack-moved-from', 'ready', 'redecided', 'reoffer-judged', 'wrong-station', 'unarchived', 'late-fix', 'edit', 'customer-twin', 'id-collision', 'tracker'], steps: [
    'Two tablets did something to the same bag before they heard from each other. The hub kept one answer and tells you which.',
    'Go to the bag. Scan it, and put it where the screen says, or scan it into the spot where it really hangs.',
    'Two customers that look like one: Admin → Customers → [[🔀 Merge]]. Merge only when you are sure it is one person. A merge cannot be undone.',
    'Then mark the alarm [[✓ Seen]].'] },
  { id: 'backup', title: 'An alarm about backups', kinds: ['store-rewound', 'offsite', 'offsite-failing', 'restore-check', 'backup-failing', 'backup', 'store-rewound-ignored', 'store-recovered', 'store-unreadable', 'reseeded', 'offsite-not-collected'], steps: [
    'The shop can go on. Every tablet also holds the shop\'s records.',
    'Today: Admin → Stores & rules → 💾 Export my data → [[⬇ Full backup (everything)]]. Keep that file on a computer that is not in the shop.',
    'Admin → Devices → [[🔄 Restart the hub]] after closing. The backup runs again by itself within the hour, and the alarm says so if it fails again.',
    'If it says the copies are not being collected: the computer that collects them is off. Turn it on, sign in, and leave it on for an hour.',
    'Not cured in two days: "A person who knows servers". Give them SETUP.md.'] },
  { id: 'server-care', title: 'An alarm about the server\'s weekly updates or a security look', kinds: ['os-update-failed', 'os-update', 'os-updates-overdue', 'shop-files-open', 'seal', 'weekly-audit', 'compare'], steps: [
    'The shop can go on. The server updates itself every Sunday at 3:30 AM and restarts by itself when it must.',
    'One failed week is often the internet. Wait for the next Sunday. If no new alarm comes, it is cured.',
    'Failed two Sundays in a row, files open, or a change nobody made: "A person who knows servers", within the week.',
    'An alarm that says a record was changed or cut short: write down the day, and do not mark it seen until someone has looked.'] },
  { id: 'clock', title: 'A tablet\'s clock is wrong', kinds: ['clock-skew', 'clock-ahead', 'punch-note', 'twin-check-fault'], steps: [
    'On that tablet: Settings (Windows) → Time & language → Date & time → turn on "Set time automatically", then Sync now. A phone or tablet: Settings → Date & time → automatic.',
    'Times it wrote while its clock was wrong are kept as the hub heard them. Look at that day\'s time clock entries under Payroll.'] },
  { id: 'password', title: 'Change a password the server uses', kinds: ['qb-realm-refused'], steps: [
    'The passwords for the mailbox, Twilio and the card company are on the server only. No tablet can show or change them. The serial number of each card reader and the address the alarms go to are on the same list.',
    'Sign in at ' + SITE + ', open the server, press Console. A black window opens, signed in already.',
    'Type  ' + SHOP.CHANGE_KEY + '  and press Enter. It lists what can be changed by number. Pick one and paste the new password; it does not show while you paste.',
    'It keeps the old one, restarts the hub and says whether it is well. If it is not, it puts the old one back by itself.',
    'Well does not mean the password is right: do what it says under "Now look". For the CardPointe user or password that is a saved card: a customer with a card on file → 💳 Cards on file → [[🔍 Test]], for $0.00. A sale on the reader works with a wrong CardPointe password, so it proves nothing.',
    'QuickBooks needs no password here: Admin → Integrations → [[Connect…]]'] },
  { id: 'setting', title: 'An alarm about a setting on the server', kinds: ['config'], steps: [
    'The alarm says in words what does not work until the setting is right. Everything it does not name works.',
    'It came after a password was changed: do "Change a password the server uses" again, with care. A password that is missing, or the address the alarms are e-mailed to, is put in the same way.',
    'You do not use that service any more: press [[⏸ Stop]] beside it under Admin → Integrations.',
    'It came by itself, or names something that is not on that list: "A person who knows servers". Read them the alarm word for word.'] },
  { id: 'person', title: 'A person who knows servers', kinds: [], steps: [
    'Any freelance "Linux server" person can work on this. It is one program on one small server, with its own instructions.',
    'Give them: the sign-in to ' + HOST + ' (add them as a team member there, do not share your password) and read access to the code on GitHub.',
    'Tell them to start with CLAUDE.md, then SETUP.md. The hub is the service ' + SHOP.SERVICE + '; its log: journalctl -u ' + SHOP.SERVICE + ' -n 100',
    'They never need: a customer list, a PIN, or the backup passphrase, unless the server itself is lost. The passphrase is in your password manager. Without it no backup can be opened.',
    'Take their access away when they are done.'] },
  { id: 'people', title: 'Someone starts, or leaves', kinds: ['timefix-', 'timeoff-', 'no-owner', 'staff-note', 'late-punch'], steps: [
    'Starts: Admin → Payroll & Staff → [[➕ Add employee]]. Name, role, a PIN of their own, pay, main store.',
    'A raise: the same place, [[✏ Rate & details]] on their row. Type the new rate and pick the day it starts. The hours before that day keep the old rate.',
    'Leaves: the same place, take the tick off Active, Save. Their PIN stops at once. Their last hours stay on the pay period, its print-out and the accountant\'s e-mail. If they left without clocking out, the pay page says so in red. Go to Time entries, lower on that page: their name, [[Fix]], and the time they left. Until then that last shift counts no hours. They come back: set that time first, then tick Active.',
    'Called in sick or asked you in person: Payroll & Staff → [[Enter time off for someone]]. An answer already given: [[Change]] beside it. A shift voided by mistake: Time entries → [[Bring it back]].',
    'Which holidays are paid, to whom and how many hours: Payroll & Staff → [[✏️ Change the holiday pay rules]]. Vacation left at year end, and the minimum wage on the staff\'s rights page: [[✏️ Change these]], just under it. Only the owner sees both.',
    'If they knew another person\'s PIN, change that one too. If they had a tablet or phone of the shop: "A tablet or phone is lost or stolen".'] },
  { id: 'stores', title: 'The hours, the phone or a store changes', kinds: [], steps: [
    'Admin → Stores & rules → tap the store. The phone there goes on its receipts, signs, statements, e-mails and web pages. Then [[Save the store]].',
    'Opening hours only tell the automatic texts when to wait. The days no pickup is promised are the ticks under them. Change both when a store starts or stops opening on a day.',
    'The days the plant cleans, and how soon a rush is ready there, are under Shop rules on the same page. Then [[Save the rules]].',
    'A drawer\'s start: the same Shop rules. A drawer already open keeps what it opened with. The new start begins at its next check-out.',
    'A store that closes: hand out or move its clothes, set its tablets to another store, then [[Close this store for good]]. Nothing is deleted, and the same button brings it back.'] },
  { id: 'bring-in', title: 'Bring in customers from another system', kinds: [], steps: [
    'In the old system, export the customer list as a CSV file. Keep it: what people owed does not come over.',
    'Admin → Customers → [[📥 Bring in from a file]]. Pick the store and the file, check the columns, read who is left out, then your PIN.',
    'Nobody is texted until they say yes. The counter asks on their first visit.',
    'The wrong file? [[↩ Take them back]] on the same page takes out everyone the shop has not used or changed since.'] },
  { id: 'itself', title: 'What runs by itself, and when', kinds: [], steps: [
    'Every hour: a copy of all records, locked, ready to be collected by your office computer. Every week the newest copy is opened to prove it works.',
    'Mornings: the card deposits are checked, and held texts go out when a store opens. Evenings: a look for card charges made twice, and for customers who were never told their clothes are ready.',
    'The statement day each month (Admin → Stores & rules): statements go out, cards on automatic pay are charged, and last month\'s sales tax goes to your accountant.',
    'Sundays, 3:30 AM: the server updates itself.',
    'You hear by e-mail only when something needs you. Everything else waits on Admin → Devices.'] },
  { id: 'yearly', title: 'Once a year, an hour with a person who knows servers', kinds: [], steps: [
    'The program under the hub is called Node.js, and it needs safety fixes. ' + SHOP.NODE_CARE,
    'Have them bring the shop back from a backup onto a spare server, following SETUP.md. It proves the backup and the passphrase, and that somebody besides you can do it.',
    'Have them read the newest weekly audit, and the open alarms.'] },
  { id: 'monthly', title: 'Five minutes, once a month', kinds: [], steps: [
    'Admin → Devices: read every open alarm. Follow its page, then [[✓ Seen]].',
    'Admin → Dashboard → [[💾 Backups]]: "Last proven to restore" is less than 9 days old.',
    'Admin → Stores & rules → [[🗓 Holiday schedule]]: the next two months are right. Add a day you will be shut. For a holiday you will work, pick it under "Open anyway on". Texts, promised dates and signs follow it. Holiday pay does not.',
    'Admin → Stores & rules → 💾 Export my data → [[⬇ Full backup (everything)]], onto a computer that is not in the shop.',
    'The bills that keep it running are paid by a card that is not about to expire: the server (' + HOST + '), the web address, Twilio, the mailbox, the card company.'] }
];
/* @docs @error — the page an alarm belongs to */
function pageFor(kind) {
  const k = String(kind || ''), has = function (w) { return PAGES.filter(function (p) { return p.kinds.indexOf(w) >= 0; })[0] || null; };
  let p = has(k); if (p) return p;
  const cut = /^(money|orders|customers|cards|card|garments|staff|pricebook)-(.+)$/.exec(k); if (cut) { p = has(cut[2]); if (p) return p; }
  if (/^(timefix|timeoff)-/.test(k)) return pageById('people');
  if (/^(money|card|cards|paylink)-/.test(k)) return pageById('money');
  if (/^(orders|customers|garments|shelf)-/.test(k)) return pageById('tickets');
  return pageById('slow');
}
/* @docs — a page by its name */
function pageById(id) { return PAGES.filter(function (p) { return p.id === id; })[0] || null; }
/* @docs @error — how an alarm's own words end */
function see(id) { const p = pageById(id); if (!p) throw new Error('no page ' + id + ' in the owner\'s guide'); return 'What to do: Admin → Devices → 📖 Owner\'s guide, "' + p.title + '".'; }
/* @docs @render — a step with its [[buttons]] in bold */
function bold(s, esc) { return esc(s).replace(/\[\[(.*?)\]\]/g, '<b>$1</b>'); }
/* @docs @email — a step as plain words */
function plainStep(s) { return String(s).replace(/\[\[(.*?)\]\]/g, '$1'); }
/* @docs @render — one page's steps as a numbered list */
function stepsHtml(p, esc) { return '<ol style="margin:6px 0 6px 20px;line-height:1.55">' + p.steps.map(function (s) { return '<li style="margin:3px 0">' + bold(s, esc) + '</li>'; }).join('') + '</ol>'; }
/* @docs @render @admin — the whole guide, each page folded */
function guideHtml(esc, open) { return PAGES.map(function (p) { return '<details' + (p.id === open ? ' open' : '') + ' style="margin:6px 0;border:1px solid var(--line);border-radius:10px;padding:8px 12px"><summary style="cursor:pointer;font-weight:700">' + esc(p.title) + '</summary>' + stepsHtml(p, esc) + '</details>'; }).join(''); }
module.exports = { PAGES: PAGES, pageFor: pageFor, byId: pageById, see: see, stepsHtml: stepsHtml, html: guideHtml, words: plainStep };
