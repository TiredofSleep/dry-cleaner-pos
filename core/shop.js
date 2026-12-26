'use strict';
/* ============================================================================
 * THE SHOP'S OWN DETAILS. This is the file you change to make the system yours. The shop below is made up.
 * @settings @store @owner — the shop's name, stores, phones, days, web addresses and its own printed words
 * ----------------------------------------------------------------------------
 * Every screen, ticket, text, e-mail and web page reads the shop's details from here. They are checked at the start: a wrong or
 * missing one stops the start and says which. Addresses, sales tax, prices, people and opening hours are NOT here: the first-day
 * screen asks for them, and Admin changes them later.
 *
 *   · THE FIRST STORE IS NUMBER 1. It is the plant (where the cleaning is done), or the only store. Number the others in order.
 *   · ONCE A TICKET CARRIES A STORE'S NUMBER, THAT NUMBER STAYS THAT STORE'S. Its name may change; its number never moves.
 *   · Texts go out from NAME. Keep it plain letters: one unusual letter makes every text cost more.
 *   · The tablets load this file, and anyone can open what a tablet loads. Nothing private goes here: no key, no PIN, no sales figure.
 * After changing it:  node tools/bundle.js  and start the hub again.
 * ========================================================================== */
module.exports = {
  NAME: 'Maple Cleaners',                  /* on tickets, texts and e-mails */
  FULL_NAME: 'Maple Cleaners and Laundry', /* on the card pages, statements and the logo */
  SHORT: 'Maple',                          /* "Maple POS", "the Maple hub" */
  LEGAL_NAME: 'Maple Cleaners LLC',        /* the business the card pages' terms name */
  LINE: '',                                /* a line under the name on a printed slip; '' for none */
  STATE: 'OH', STATE_NAME: 'Ohio',         /* the address on a statement; whose law the card terms name */
  TIMEZONE: 'America/New_York',            /* the shop's clock: quiet hours, closing times, a payment's hour */
  LOGO: '',                                /* a picture for tickets and forms, a .jpg or .png in station/ ; '' prints FULL_NAME in words */

  /* The stores. plant: cleaning and assembly happen here (exactly one). closed: the weekdays it takes no pickups, 0 = Sunday.
     routeOf: not a counter but a delivery route, run from that counter: { id: 2, name: 'Delivery', phone: '...', routeOf: 1, closed: [0] }.
     bagBack: a laundry bag to give back is printed on the ticket (left out: the counter is reminded on the screen). */
  STORES: [
    { id: 1, name: 'Main Street', phone: '(555) 555-0100', plant: true, closed: [0] }
  ],
  /* The day a set of clothes is pressed: the weekday it was closed (Sunday first) → the weekday it is pressed, 0 = Sunday, at the
     plant and at every other counter. The days named for the plant are the days it cleans: a promise and a rush are counted in them. */
  PRESS_DAY: { plant: [1, 2, 3, 4, 5, 1, 1], away: [1, 2, 3, 4, 5, 1, 1] },
  /* A rush dropped off at a counter that is not the plant: the weekday it comes in → the weekday it is ready. */
  RUSH_READY: { 0: 1, 1: 2, 2: 3, 3: 4, 4: 5, 5: 6, 6: 1 },
  RUSH_BY: '5pm',                          /* the hour a rush is ready at the plant; '' names the day alone */
  UNCLAIMED: '',                           /* what a reminder adds from 90 days on, e.g. 'A {fee}% monthly storage fee now applies.'; '' only asks them to come. Check your state's law first */
  ROUTE: { name: 'Delivery Route', label: 'Route' },
  VANS: ['Van 1'],                         /* the vans a tablet can be loading */
  CARDS: 'own',                            /* 'own': run cards on any card machine you have and tell the screen what it answered. 'reader': the hub runs its own reader through a CardPointe account */
  OLD_SYSTEM: '', SWITCHED: '',            /* the system you came from and the day you changed over; '' for both when you start here */
  OLD_RACK_SINCE: '',                      /* clothes carried over from the old system's rack count their days from this day (2027-01-31); '' for none */
  CARD_PREFIX: 'DC',                       /* the first letters of every order number the hub sends to CardPointe (only with CARDS: 'reader') */

  /* Your own money rules. Ask your accountant about the pay lines. Overtime is always the hours over 40 in a week, at one and a half times
     the rate: if your state counts overtime another way (by the day, for example), work the pay out elsewhere. */
  CASH_ROUND: false,                       /* true: cash is taken to the nearest nickel, for a drawer with no pennies; false: to the cent */
  DRAWER_FLOAT: 200,                       /* the dollars a drawer starts the day with */
  REVIEW_CREDIT: 10,                       /* the store credit, in dollars, a review can be thanked with */
  HOLIDAY_PAY_OVER: false,                 /* holiday pay for New Year's Day, July 4th, Labor Day, Thanksgiving and Christmas (a person's average day, 8 hours at most): 0 for everyone, 12 for people who earn over $12 an hour, false for nobody */
  VACATION_PAID_OUT: false,                /* true: vacation left on December 16 is paid out as overtime */
  PUBLIC_BOOKS: false,                     /* true: anyone who asks the hub's web address can read the month's sales (/api/books) */
  ADDRESS_LOOKUP: false,                   /* true: an address typed on a customer is looked up at OpenStreetMap, so it leaves the shop. Read their usage policy first */

  OWNER: 'Olive', OWNER_FULL: 'Olive Owner', /* who staff are told to talk to; who the hub's own work is logged under */
  ACCOUNTANT_EMAIL: '',                    /* where Payroll's e-mail goes until Admin says another */
  SITE: 'cleaners.example.com',            /* your web site */
  CUSTOMER_URL: 'https://hub.example.com', /* the address customers open: the order tracker, the card and pay pages */
  HUB_URL: 'https://hub.example.com',      /* the hub's own address */
  SERVER_AT: 'your server company', SERVER_SITE: 'your server company\'s web site',   /* who the hub's server is rented from, and where the owner signs in to it: the owner's guide names them */
  NODE_CARE: 'Once a year, run setup/server.sh from the newest copy of this system again. Your records stay.',   /* who keeps Node.js new, for the owner's guide */
  SERVICE: 'dcpos-hub', CHANGE_KEY: 'bash /opt/dcpos/app/setup/change-key.sh',   /* the hub's name on its server · what changes a password there */
  TAX_BY_TICKET_FROM: '',                  /* leave it '': sales tax is added up ticket by ticket */

  /* The "Your rights" page on the time clock. Write your own words and check them against your state's law. */
  RIGHTS: {
    en: '<h2>⚖ Your rights at Maple Cleaners</h2><div style="font-size:14px;line-height:1.6">' +
      '<b>Your time record</b><br>Every punch is logged. Nobody can edit your hours quietly: a change waits for your own PIN.<br><br>' +
      '<b>Time off</b><br>Ask right here. A manager answers, and the answer is on the record.<br><br>' +
      '<b>If something is wrong</b><br>Talk to the owner first. Outside help is always your right: your state\'s labor department, or the US Department of Labor, Wage and Hour Division.</div>',
    es: '<h2>⚖ Tus derechos en Maple Cleaners</h2><div style="font-size:14px;line-height:1.6">' +
      '<b>Tu registro de tiempo</b><br>Cada marcaje queda registrado. Nadie puede cambiar tus horas en silencio: todo cambio espera tu propio PIN.<br><br>' +
      '<b>Días libres</b><br>Pídelos aquí mismo. Un gerente responde y la respuesta queda registrada.<br><br>' +
      '<b>Si algo anda mal</b><br>Habla primero con el dueño. Buscar ayuda afuera siempre es tu derecho: el departamento de trabajo de tu estado, o el Departamento de Trabajo de EE. UU.</div>'
  }
};
