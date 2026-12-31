# dry-cleaner-pos

A free point-of-sale system for dry cleaners and laundries. You own the code, you own the records, and there is no monthly fee.

It is the general version of a system that runs a real two-store cleaner every day.

**Built with AI. Runs without it.** Claude helped write this code, but there is no AI in the program: it needs no AI account to run, and sends nothing to one.

**To set it up you will want an AI coding helper (like Claude Code) or someone who can code.** There is no company behind this and no support line. (For connecting a card reader, [write to us](https://custompos.org/contact.html) and we will guide you.) The setup steps are written so a Claude can follow them with you: open this folder in Claude Code and say *"read SETUP.md and set up my shop"*.

## What it does

- **Drop-off, detail, assembly, rack, pickup.** Quick drop-off tickets, piece-by-piece detail, heat-seal barcodes, assembly by scan, rack spots, split tickets, rush, alterations, redo, laundry by the pound, laundry bags.
- **Money.** Cash drawer with counts, checks, cards, store credit, prepay, house accounts, monthly statements, refunds and voids that need the owner's PIN, sales tax by store, end-of-day.
- **Several stores and a delivery route.** One plant, any number of counters, one route with stops, a driver's screen and signatures.
- **Customers.** Bring in your list from another system (a CSV file), search, history, preferences, photos, ready texts, an order-tracking page.
- **People.** PINs, roles, a time clock, payroll hours, checklists, a message board.
- **Keeps working when the internet does not.** Each tablet holds its own copy and catches up by itself.
- **Nothing is quietly changed.** Every change is a record with who and when. A mistake is corrected with another record, never erased.

## What it does not do

- **Cards:** it starts with *your own card machine*. You run the card on it, then type its approval code and the card's last four digits on the screen. It can run a reader by itself only with a CardPointe merchant account; a helper asks the owner for the keys, checks them without charging anything, and turns it on. No shop but the first has tried that with a real reader yet.
- **Texts, e-mail and QuickBooks** need your own accounts with those companies. They are off until you turn them on.
- **Moving over:** customers and the price list come in from a file or a paste. Past tickets, photos, saved cards and what somebody owes do not.
- **The delivery route runs on Wednesdays.** Another day means changing the code.
- It is made for the United States: dollars, US phone numbers, US dates. Screens are in English, with Spanish for much of it.

## Look at it now, on this computer

You need [Node.js](https://nodejs.org) 22 or newer. Nothing else is installed.

```
node setup/try.js
```

Open the address it prints. Name the tablet `Counter1`, tap **Enroll on this test hub**, and the first-day screen asks for an owner's name, a PIN, the sales tax and a price list.

## Use it in a shop

Follow [SETUP.md](SETUP.md). You need a small server (about $6 a month), a web address, and any tablet or computer with Chrome at each counter.

## Before you trust it with money

Run it beside your present system for a few days and compare the totals. You are responsible for your shop's taxes, card rules and labor law. This software comes with no warranty.

## License

[MIT](LICENSE): use it, change it, sell your own version. A few files are other people's work under their own licenses: see [THIRD-PARTY.md](THIRD-PARTY.md).
