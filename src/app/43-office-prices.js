/* @price @settings @print — the office: the price list, bulk changes, extra charges, holidays (src/app/43-office-prices.js) */
  /* @print @settings @permission */
  window.printDesign = function (doc) { var v = views(); if (!admEmp(v) || !admCan(v, 'settings')) { toast('🔒 Print layouts are for someone allowed settings', true); return; } pdSession = pdKit(v); pdDoc = doc; pdSession.printDesign(doc); };
  /* @print @settings — from the on-screen test print back to the layout, the unsaved changes kept */
  window.__pdBack = function () { if (pdSession && pdDoc) pdSession.printDesignRender(pdDoc); else window.closeModal(); };
  ['pcSet', 'printSave', 'printCancel', 'printReset', 'printDocNow', 'printDesignRender'].forEach(function (fn) { window[fn] = function () { if (!pdSession) pdSession = pdKit(views()); if (fn === 'printDocNow' || fn === 'printDesignRender' || fn === 'printReset') pdDoc = arguments[0]; var r = pdSession[fn].apply(null, arguments); if (fn === 'printCancel') pdSession = null; return r; }; });
  /* @print @settings */
  window.S = function () { return pdSession ? pdSession.settings : {}; }; window.saveDB = function () { if (pdSession) pdSession.saveDB(); };
  /* @customer @render — a phone number as */
  function fmtPh(n) { var d = String(n || '').replace(/\D/g, '').slice(-10); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : d; }
  /* @admin @screen @permission — the Admin screen */
  function renderAdmin() {
    var v = views(), e = admEmp(v);
    if (!e) { adm.emp = null; main('<div class="card"><h2>Admin</h2><p>Prices, upcharges, stores, the shop rules and the staff. It opens with the PIN of someone allowed into Admin, and locks again when you leave it.</p><div class="row"><button class="go" data-act="adm-unlock">Open Admin with a PIN</button></div></div>'); return; }
    if (adm.sub === 'staff') adm.sub = 'payroll';
    var sub = ADM_SUBS.filter(function (s) { return s[0] === adm.sub; })[0] || ADM_SUBS[0];
    var h = '' +
      '<div class="card"><div class="row between"><h2 style="margin:0">Admin</h2><span class="muted">Open for <b>' + esc(e.name) + '</b> (' + roleLabel(e) + ') <button class="plain" data-act="adm-lock">Lock</button></span></div>' +
      '<div class="chips" style="margin-top:10px">' + ADM_SUBS.map(function (s) { return '<button class="chip' + (sub[0] === s[0] ? ' on' : '') + '" data-act="adm-sub" data-sub="' + s[0] + '">' + s[1] + (admSubOk(v, s) ? '' : ' 🔒') + '</button>'; }).join('') + '</div></div>';
    h += admFlags(v);
    if (!admSubOk(v, sub)) h += '<div class="card"><p class="warn">🔒 ' + esc(e.name) + ' (' + roleLabel(e) + ') may not change ' + sub[1].toLowerCase() + '. The owner can, or can allow it under Payroll & Staff.</p></div>';
    else h += sub[0] === 'refunds' ? admRefunds(v) : sub[0] === 'dash' ? admDash(v) : sub[0] === 'graphs' ? admGraphs(v) : sub[0] === 'loose' ? admLoose(v) : sub[0] === 'custs' ? admCusts(v) : sub[0] === 'inventory' ? '<div class="card v1rep">' + invKit(v).renderInventory() + '</div>' : sub[0] === 'supplies' ? '<div class="card v1rep">' + supKit(v).adminSupplies() + '</div>' : sub[0] === 'production' ? '<div class="card v1rep">' + prodKit(v).adminProduction() + '</div>' : sub[0] === 'checklist' ? admChecklistTab(v) : sub[0] === 'activity' ? admActivity(v) : sub[0] === 'devices' ? admDevices(v) : sub[0] === 'integ' ? admInteg(v) : sub[0] === 'printing' ? '<div class="card v1rep">' + pdKit(v).adminPrinting() + '</div>' : sub[0] === 'theft' ? admTheft(v) : sub[0] === 'hsl' ? '<div class="card v1rep">' + hslKit(v).adminHslLog() + '</div>' : sub[0] === 'reports' ? admReports(v) : sub[0] === 'payroll' ? admPayStaff(v) : sub[0] === 'prices' ? admPrices(v) : sub[0] === 'upcharges' ? admUps(v) : sub[0] === 'stores' ? admStores(v) : admDash(v);
    if (admSubOk(v, sub)) h += sub[0] === 'reports' ? admLabor(v) : '';
    main(h);
  }
  /* @admin @render — a Retire / Bring back button that needs a second tap to act */
  function armBtn(key, label, armedLabel) { return adm.arm === key ? '<button type="button" class="danger" data-act="adm-retire" data-key="' + esc(key) + '">' + armedLabel + '</button>' : '<button type="button" class="plain" data-act="adm-arm" data-key="' + esc(key) + '">' + label + '</button>'; }
  /* @price @admin @screen — Admin → Prices */
  function admPrices(v) {
    var pb = v.pricebook, ed = adm.edit && adm.edit.kind === 'item' ? adm.edit : null, h = '';
    if (ed) {
      var p = ed.id ? V2.pricebook.item(pb, ed.id) : { name: '', service: 'Dry Press', cat: '', cents: 0, pieces: 1, rack: 'phone', station: '' };
      var svc = pb.items.map(function (x) { return x.service; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort();
      h += '<div class="card"><h2>' + (ed.id ? 'Edit item' : 'Add item') + (p.retired ? ' <span class="pill voided">retired</span>' : '') + '</h2><form data-form="adm-item" data-id="' + esc(ed.id || '') + '" class="adm-form">' +
        '<label class="wide">Item name<input name="name" value="' + esc(p.name) + '" placeholder="e.g. Button up shirt" required></label>' +
        '<label>Service / group<input name="service" list="adm-svc" value="' + esc(p.service) + '"><datalist id="adm-svc">' + svc.map(function (s) { return '<option value="' + esc(s) + '">'; }).join('') + '</datalist></label>' +
        '<label>Category<input name="cat" value="' + esc(p.cat || '') + '" placeholder="e.g. Top"></label>' +
        '<label>Price $<input name="price" type="number" step="0.01" value="' + (p.cents / 100) + '"></label>' +
        '<label>Default pieces<input name="pieces" type="number" value="' + p.pieces + '"></label>' +
        '<label>Rack rule<select name="rack">' + ['phone', 'abc', 'manual'].map(function (r) { return opt(r, r, p.rack); }).join('') + '</select></label>' +
        '<label>Pressing station<select name="station">' + ADM_STATIONS.map(function (s) { return opt(s[0], s[1], p.station || ''); }).join('') + '</select></label>' +
        '<label class="wide" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="askPrice"' + (p.askPrice ? ' checked' : '') + ' style="width:auto"> 📝 Describe &amp; price at Detail — the detailer types this piece\'s price and what it is (the price above is only where it starts)</label>' +
        '<label class="wide">⚠ Note for the detailer <span class="muted">(Detail shows it on this item — 200 letters at most)</span><input name="warn" maxlength="200" autocomplete="off" value="' + esc(p.warn || '') + '"></label>' +
        '<div class="row wide"><button class="go">Save</button>' + (ed.id ? armBtn('item:' + ed.id, p.retired ? 'Bring it back' : 'Retire it', p.retired ? 'Tap again to bring it back' : 'Tap again — it stops being offered, history keeps it') : '') + '<button type="button" class="plain" data-act="adm-cancel">Cancel</button></div></form></div>';
    }
    var nLive = pb.items.filter(function (x) { return !x.retired; }).length;
    h += '<div class="card"><div class="row between"><h2 style="margin:0">Price book · ' + nLive + ' items</h2><div class="row" style="gap:8px"><button class="plain" data-act="adm-bulk">↕ Bulk change</button><button class="plain" onclick="exportPriceListCSV()">⬇ CSV</button>' + (admIsOwner(v) ? '<button class="plain" data-act="adm-reprice" title="Copy the current Price Book prices onto open (not-picked-up) invoices — with a preview">🔄 Re-price open orders</button>' : '') + '<button class="go" data-act="adm-new" data-kind="item">Add item</button></div></div>' +
      '<input placeholder="Filter… (name, service or category)" style="margin-top:8px" value="' + esc(adm.pf || '') + '" oninput="admPf(this.value)"><div id="admptbl">' + admPriceRows(pb) + '</div>';
    return h + '</div>';
  }
  /* @price @admin @input */
  window.admPf = function (q) { adm.pf = String(q || ''); var el = document.getElementById('admptbl'); if (el) el.innerHTML = admPriceRows(views().pricebook); };
  /* @price @admin @render — the price book rows by service, then the retired items kept so past orders keep their names */
  function admPriceRows(pb) {
    var h = '', live = V2.pricetools.shown(pb.items.filter(function (x) { return !x.retired; }), adm.pf), old = V2.pricetools.shown(pb.items.filter(function (x) { return x.retired; }), adm.pf), groups = {};
    live.forEach(function (x) { (groups[x.service] = groups[x.service] || []).push(x); });
    if (!live.length && !old.length) h += '<p class="muted">Nothing matches “' + esc(adm.pf || '') + '”.</p>';
    Object.keys(groups).sort().forEach(function (g) {
      h += '<div class="group">' + esc(g) + '</div><table><tbody>' + groups[g].map(function (x) { return '<tr class="clickable" data-act="adm-edit" data-kind="item" data-id="' + esc(x.itemId) + '"><td>' + esc(x.name) + (x.cat ? ' <span class="muted">· ' + esc(x.cat) + '</span>' : '') + '</td><td class="num">' + money(x.cents) + '</td><td class="muted">' + x.pieces + ' pc · ' + esc(x.rack || '—') + (x.station ? ' · ' + esc(x.station) : '') + '</td></tr>'; }).join('') + '</tbody></table>';
    });
    if (old.length) h += '<div class="group">Retired · kept so past orders keep their names</div><table><tbody>' + old.map(function (x) { return '<tr class="clickable" data-act="adm-edit" data-kind="item" data-id="' + esc(x.itemId) + '"><td class="muted">' + esc(x.name) + ' · ' + esc(x.service) + '</td><td class="num muted">' + money(x.cents) + '</td></tr>'; }).join('') + '</tbody></table>';
    return h;
  }
  /* @price @admin */
  function bulkKitP(v) { return V2.pricetools.kitFor(v.pricebook, { pf: adm.pf || '', can: function (r) { return admCan(v, r); }, denyMsg: function () { toast('🔒 Needs the prices right', true); }, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, val: function (id) { var el = document.getElementById(id); return el ? String(el.value || '') : ''; }, toast: function () {} }); }
  var repriceSaid = '';
  /* @price @order @owner */
  function repriceKit(v) { return V2.pricetools.repriceFor(v, logFold('till'), { isWF: function (o, l) { return wfIsLine(v, o)(l); }, isOwner: function () { return admIsOwner(v); }, empName: function () { var e = admEmp(v); return e ? e.name : ''; },
    denyMsg: function () { toast('🔒 Only the owner re-prices open orders', true); }, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { repriceSaid = m; }, logEvent: function () {} }); }
  /* @price @order @owner */
  window.repriceOpenApply = function (includePaid) {
    var v = views(), e = admEmp(v); if (!e || !admIsOwner(v)) { toast('🔒 Only the owner re-prices open orders', true); window.closeModal(); return; }
    repriceSaid = ''; var ch = repriceKit(v).apply(!!includePaid), n = 0, skipped = 0;
    ch.forEach(function (c) {
      var o = orderById(v, c.orderId), rate = o ? taxRate(v, o.store) : null; if (!o || rate == null) { skipped++; return; }
      var d = V2.pricing.draftFromOrder(o); c.lines.forEach(function (x) { if (d.lines[x.i]) d.lines[x.i].baseCents = x.cents; });
      var pl = Object.assign({ orderId: o.id }, V2.pricing.repriceKeep(o, d, rate).payload); if (o.status === 'received') pl.atIntake = true;
      if (rec('order.detailed', o.id, pl, e.id)) n++; else skipped++;
    });
    toast(skipped ? '🔄 Re-priced ' + n + ' order(s) · ' + skipped + ' not changed (no tax rate for its store, or refused)' : (repriceSaid || '🔄 Re-priced ' + n + ' order(s)'), !!skipped); render(); syncNow();
  };
  /* @price @admin @permission */
  window.applyBulk = function () {
    var v = views(), e = admMay(v, 'prices', 'change prices'); if (!e) { window.closeModal(); return; }
    var moved = bulkKitP(v).apply(), n = 0; moved.forEach(function (p) { if (rec('pricebook.item.set', p.itemId, p, e.id)) n++; });
    toast(n ? 'Prices updated — ' + n + ' item' + (n === 1 ? '' : 's') : 'No price changed'); render(); syncNow();
  };
  /* @price @render — an upcharge's amount in words */
  function upAmount(u) { return u.basis === 'percent' ? (u.percent || 0) + '%' : u.basis === 'manual' ? 'typed each time' : money(u.cents) + (u.basis === 'stack' ? ' each' : ''); }
  /* @price @admin @screen — Admin → Upcharges */
  function admUps(v) {
    var pb = v.pricebook, ed = adm.edit && adm.edit.kind === 'up' ? adm.edit : null, h = '';
    if (ed) {
      var u = ed.id ? pb.upcharges.filter(function (x) { return x.upId === ed.id; })[0] : { name: '', level: 'item', basis: 'flat', cents: 0, press: 'any', follows: 'follows' };
      var amt = u.basis === 'percent' ? (u.percent || 0) : (u.cents || 0) / 100, fee = !!(ed.id && V2.pricing.isNewHslFee(u));
      h += '<div class="card"><h2>' + (ed.id ? 'Edit upcharge' : 'New upcharge') + (u.retired ? ' <span class="pill voided">retired</span>' : '') + '</h2>' + (fee ? '<p class="muted">The new-tag charge: once per garment, the first time its heat-seal tag is seen — a returning garment never pays it. Keep HSL and new in its name.' + (u.auto ? ' It can be changed, never retired.' : '') + '</p>' : u.auto ? '<p class="muted">This is the built-in new-item tag charge. It can be changed, never retired.</p>' : '') +
        '<form data-form="adm-up" data-id="' + esc(ed.id || '') + '" class="adm-form"><label class="wide">Name<input name="name" value="' + esc(u.name) + '" placeholder="e.g. Starch and hang dry" required></label>' +
        '<label>Applies to<select name="level">' + opt('item', 'Item (per piece)', u.level) + opt('order', 'Whole order', u.level) + '</select></label>' +
        '<label>Press station<select name="press">' + opt('any', 'Any (wet + dry)', u.press || 'any') + opt('wet', 'Wet press only', u.press) + opt('dry', 'Dry press only', u.press) + '</select></label>' +
        '<label>Charge type<select name="basis">' + [['flat', 'Flat $'], ['percent', 'Percent %'], ['stack', 'Stackable $'], ['manual', 'Manual (type each time)']].map(function (o) { return opt(o[0], o[1], u.basis); }).join('') + '</select></label>' +
        '<label>Amount<input name="amount" type="number" step="0.01" value="' + amt + '"></label>' +
        '<label>Most times on one piece <span class="muted">(stackable only — blank is 4)</span><input name="maxStack" type="number" min="1" max="20" step="1" value="' + (u.maxStack == null ? '' : u.maxStack) + '"></label>' +
        (fee ? '<p class="wide muted" style="margin:4px 0">🔁 Once per garment — it never follows a garment back.</p><input type="hidden" name="hasAuto" value="1"><label class="wide check"><input type="checkbox" name="auto"' + (u.auto ? ' checked' : '') + '> ⚡ Automatic on new tags — it goes on each new garment by itself; tap its chip at Detail to take it off (a tag already on the clothes). Ticking it turns off tags are free.</label>' :
        '<label class="wide check"><input type="checkbox" name="follows"' + (u.follows === 'follows' ? ' checked' : '') + '> Follows the garment (comes back on this tag automatically)</label>') +
        '<label class="wide check"><input type="checkbox" name="creaseOnly"' + (u.creaseOnly ? ' checked' : '') + '> Pants, overalls and jumpsuits only (crease-style garments)</label>' +
        '<div class="row wide"><button class="go">Save</button>' + (ed.id && !u.auto ? armBtn('up:' + ed.id, u.retired ? 'Bring it back' : 'Retire it', u.retired ? 'Tap again to bring it back' : 'Tap again — it stops being offered, orders keep it') : '') + '<button type="button" class="plain" data-act="adm-cancel">Cancel</button></div></form></div>';
    }
    var row = function (x) { return '<tr class="clickable" data-act="adm-edit" data-kind="up" data-id="' + esc(x.upId) + '"><td' + (x.retired ? ' class="muted"' : '') + '>' + esc(x.name) + (x.auto ? ' <span class="pill detailed">' + (V2.pricing.isNewHslFee(x) ? '⚡ automatic on new tags' : 'built-in') + '</span>' : '') + '</td><td class="num">' + upAmount(x) + '</td><td class="muted">' + (x.level === 'order' ? 'whole order' : 'per piece') + (x.press && x.press !== 'any' ? ' · ' + x.press + ' press' : '') + (x.follows === 'follows' ? ' · follows' : '') + '</td></tr>'; };
    var live = pb.upcharges.filter(function (x) { return !x.retired; }), old = pb.upcharges.filter(function (x) { return x.retired; });
    h += '<div class="card"><div class="row between"><h2 style="margin:0">Upcharges · ' + live.length + '</h2><button class="go" data-act="adm-new" data-kind="up">New upcharge</button></div><table><tbody>' + live.map(row).join('') + '</tbody></table>';
    if (old.length) h += '<div class="group">Retired · orders carrying them keep their name and amount</div><table><tbody>' + old.map(row).join('') + '</tbody></table>';
    return h + '</div>';
  }
  /* @settings @render @admin */
  function admHolidayHtml(pb) {
    var rows = V2.admin.holidayLines(pb), ids = Object.keys(pb.stores || {}).sort(function (a, b) { return Number(a) - Number(b); });
    return '<div class="wide" style="border-top:1px solid #dde3ea;padding-top:10px"><h3 style="margin:0 0 4px">🗓 Holiday schedule</h3><p class="muted" style="margin:0">Days the shop is closed, and the earliest due date for work dropped off before a holiday. The automatic promise date follows it — Quick, Detail now, Happy Bags and the route. A date typed in a promise box stays as typed (a closed day still moves to the next open day). On a closed day no reminder, ready or route text goes out: they wait for the next open day. The five holidays and the Friday after Thanksgiving are closed without a row here, unless you open one below.</p></div>' +
      (rows.length ? rows.map(function (r) { return '<label class="wide check"><input type="checkbox" name="holRemove" value="' + esc(r.key) + '"> ' + esc(r.text) + ' <span class="muted">— tick to remove</span></label>'; }).join('') : '<p class="wide muted" style="margin:0">Nothing on the schedule yet.</p>') +
      V2.shopform.openAnywayHtml(pb, isoDay(new Date())) +
      '<div class="wide"><b>Add a closed day</b></div>' +
      '<label>Closed on<input name="holClosedDate" type="date"></label>' +
      '<label>Name<input name="holClosedName" maxlength="60" autocomplete="off" placeholder="e.g. Thanksgiving weekend"></label>' +
      '<div class="wide"><b>Add a due date</b> <span class="muted">— work dropped off at these stores between two days is due no sooner than</span></div>' +
      '<div class="wide row" style="gap:14px;flex-wrap:wrap">' + ids.filter(function (k) { return !pb.stores[k].retired; }).map(function (k) { return '<label class="check"><input type="checkbox" name="holDueStores" value="' + esc(k) + '"> ' + esc(pb.stores[k].name || ('Store ' + k)) + '</label>'; }).join('') + '</div>' +
      '<label>Dropped off from<input name="holDueFrom" type="date"></label>' +
      '<label>through<input name="holDueTo" type="date"></label>' +
      '<label>Due no sooner than<input name="holDueDate" type="date"></label>' +
      '<label>Name<input name="holDueName" maxlength="60" autocomplete="off" placeholder="e.g. Thanksgiving"></label>' +
      '<label><input type="checkbox" name="holDueAlt" value="1"> ✂ Alterations only — the tailor\'s date: holds alterations tickets, never the rest</label>';
  }
