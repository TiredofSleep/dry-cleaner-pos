/* @assemble @bag @press — assembly: scans, bays, bags and splitting (src/app/30-assemble-bags.js) */
  /* @split @assemble @render */
  function asmSplitPanel(v, o) { if (!o || asmS.split !== o.id) return ''; var t = asmSplitTarget(v, o);
    if (!t) return '<div class="card note" style="margin-top:8px"><b>✂️ Nothing to split</b><p class="muted" style="margin:4px 0 0">Every ticket of ' + esc(o.number) + ' holds one piece. To hold a piece back, open the bag and un-assemble it, or change its promised date.</p><div class="row" style="margin-top:6px"><button class="plain" data-act="as-order" data-id="' + esc(o.id) + '">🔍 Open the order</button><button class="plain" data-act="as-split" data-id="' + esc(o.id) + '">Close</button></div></div>';
    return '<div class="card note" style="margin-top:8px"><div class="row between"><b>✂️ Split ' + esc(t.number) + '</b><button class="plain" data-act="as-split" data-id="' + esc(o.id) + '">Close</button></div>' + splitOffForm(v, t, asmLastGarment(t)) + '</div>'; }
  /* @assemble */
  function speak(t) { try { asmXKit({ orders: [], customers: [], pricebook: logFold('pricebook') }).speak(t); } catch (e) {} }
  /* @assemble @settings */
  window.asmSetVoice = function (val) { var r = asmXKit(views()).setVoice(val); if (rec('pricebook.settings.set', 'settings', r.fact)) toast(r.said); render(); syncNow(); };
  try { if (window.speechSynthesis) { window.speechSynthesis.getVoices(); window.speechSynthesis.addEventListener('voiceschanged', function () { var ae = document.activeElement; if (tab === 'assemble' && (!typing() || (ae && ae.id === 'asmscan' && !ae.value))) render(); }); } } catch (e) {}
  /* @assemble @bag — the item lookup and bag size */
  function asmCtx(v) { var book = v.pricebook; return { item: function (id) { return V2.pricebook.item(book, id); }, maxSize: book.splitSize || 5 }; }
  /* @order — an order found by its id in the folded views, or null */
  function orderById(v, id) { return v.orders.filter(function (o) { return o.id === id; })[0] || null; }
  /* @customer — every customer by id, for quick lookups */
  function custOf(v) { var m = {}; v.customers.forEach(function (c) { m[c.id] = c; }); return m; }
  /* @order — whether an order is still in the shop's hands */
  function live(o) { return !o.voided && o.status !== 'pickedup' && o.status !== 'split'; }
  /* @assemble — whether a piece is on its order's bay */
  function inBay(o, l) { return o.scanned.indexOf(l.lineId) >= 0 || !!l.happyBag; }
  /* @assemble @garment — an order's real pieces, the $0 Happy Bag left out */
  function garments(o) { return o.lines.filter(function (l) { return !l.happyBag; }); }
  /* @assemble @scan */
  function findScan(v, code) {
    var flat = code.replace(/-/g, ''), hit = null;
    v.orders.forEach(function (o) { (o.lines || []).forEach(function (l) { if (l.hsl && (l.hsl === code || String(l.hsl).replace(/-/g, '') === flat) && (!hit || (live(o) && !live(hit.order)))) hit = { order: o, line: l }; }); });
    if (hit) return hit;
    var byNum = v.orders.filter(function (o) { return o.number === code || String(o.number).replace(/-/g, '') === flat; });
    return byNum.length ? { order: byNum.filter(live)[0] || byNum[0], line: null } : null;
  }
  /* @assemble @nav */
  function asmTop() { var up = function () { if (tab === 'assemble') window.scrollTo(0, 0); }; up(); setTimeout(up, 0); }
  /* @assemble @scan — one scan at Assembly */
  function asmScanNow(code) {
    if (typeof asmTop === 'function') asmTop();
    if (attnHold()) return;
    var v = views(), cust = custOf(v); code = String(code || '').trim(); asmS.msg = null; asmS.ask = null;
    if (!code) { render(); return; }
    var f = findScan(v, code);
    if (f && !f.line) {
      var ob = f.order, nm = custName(cust[ob.custId]); asmS.last = ob.id;
      if (ob.voided || ob.status === 'pickedup') { asmS.msg = { kind: 'info', text: ob.number + ' — ' + nm + ' — is ' + (ob.voided ? 'voided' : 'picked up') + '.' }; render(); return; }
      if (ob.status === 'split' || ob.status === 'assembled' || ob.status === 'ready' || (ob.lines.length && ob.lines.every(function (l) { return inBay(ob, l); }))) { asmS.msg = { kind: 'info', text: ob.number + ' — ' + nm + ' — is already assembled' + (ob.where ? ', at ' + ob.where : '') + '.' }; render(); return; }
      if (!ob.lines.some(function (l) { return l.priceId || l.wfLbs != null; })) { asmS.msg = { kind: 'bad', text: ob.number + ' — ' + nm + ' — has not been detailed yet (no item types). Detail it first, then assemble.', detailOid: ob.id }; render(); return; }
      var tagless = ob.lines.length && ob.lines.every(function (l) { return !l.hsl; });
      if (asmS.bulk || tagless) { asmS.bulk = false; asmBulkAsk(ob); return; }
      asmS.msg = { kind: 'bad', text: 'That is the order ticket for ' + ob.number + ' — ' + nm + '. Scan each garment\'s heat-seal tag, or turn Bulk on to assemble the whole order from this ticket.' }; render(); return;
    }
    if (!V2.pricing.validHsl(code)) { asmS.msg = { kind: 'bad', text: '"' + code + '" is not a heat-seal tag — 8 digits starting with 1 or 2. Scan it again.' }; render(); return; }
    if (!f || !live(f.order)) { asmS.msg = asmMissed(v, code); render(); return; }
    var o = f.order, l = f.line, nm2 = custName(cust[o.custId]); asmS.last = o.id;
    if (!V2.rack.reassembling(o) && (o.bagOf || o.status === 'assembled' || o.status === 'ready')) { asmS.msg = { kind: 'info', text: 'Already bagged — ' + code + ' is on ' + o.number + (o.where ? ' at ' + o.where : '') + ' (' + nm2 + ').' }; render(); return; }
    var stale = V2.rack.staleScans(o);
    if (stale.length) { for (var si = 0; si < stale.length; si++) if (!rec('order.unscanned', o.id, { orderId: o.id, lineId: stale[si] })) return; v = views(); o = orderById(v, o.id); }
    if (V2.rack.reassembling(o) && !o.bay) toast('↩️ ' + o.number + ' is back for re-assembly — scan each piece; it re-racks under its own number');
    if (V2.rack.reassembling(o)) asmS.bulk = false;
    if (!l.priceId && l.wfLbs == null) { asmS.msg = { kind: 'bad', text: 'Heat-seal ' + code + ' is on ' + o.number + ' — ' + nm2 + ' — but this piece has not been detailed yet (no item type).', detailOid: o.id }; render(); return; }
    if (!l.lineId) { asmS.msg = { kind: 'bad', text: o.number + ' was detailed before pieces had their own ids — open it in Detail and save it once, then scan again.' }; render(); return; }
    if (o.scanned.indexOf(l.lineId) >= 0) {
      if (asmFinalize(o.id, 'rule')) return;
      asmS.msg = { kind: 'bay', bay: o.bay, text: 'Already scanned — ' + o.number + ' · ' + nm2, count: o.scanned.length + ' of ' + garments(o).length + ' in the bay' }; speak('Bay ' + o.bay); render(); return;
    }
    if (asmS.bulk) { asmS.bulk = false; asmBulkAsk(o, l.lineId); return; }
    var bay = o.bay || asmNewBay(v.orders), wasSpot = !!(o.atSpot && o.atSpot[l.lineId]);
    if (!rec('order.scanned', o.id, { orderId: o.id, lineId: l.lineId, bay: bay })) return;
    if (wasSpot) toast('🧴 ' + code + ' is back from spotting (' + o.number + ')');
    if (asmFinalize(o.id, 'rule')) return;
    var o2 = orderById(views(), o.id);
    asmS.msg = { kind: 'bay', bay: o2.bay, text: o2.number + ' · ' + nm2, count: o2.scanned.length + ' of ' + garments(o2).length + ' in the bay' };
    speak('Bay ' + o2.bay); render(); syncNow();
  }
  /* @assemble @bag */
  function asmHappyBag(oid) {
    var v = views(), o = orderById(v, oid); if (!o || o.voided || o.status === 'split' || o.status === 'pickedup' || o.kind === 'washfold') return;
    if (!(o.kind === 'express' || o.happyBag === true) || !(o.lines || []).length) return;
    var byId = {}, byNum = {}, roots = {}; v.orders.forEach(function (x) { if (x) { byId[x.id] = x; if (x.number) byNum[x.number] = x; } });
    var up = function (x) { return (x.parentId && byId[x.parentId]) || (x.bagOf && byNum[x.bagOf]) || (x.splitFrom && byNum[x.splitFrom]) || null; };
    var rootOf = function (x) { if (roots[x.id]) return roots[x.id]; var seen = {}, y = x; while (y && !seen[y.id]) { seen[y.id] = 1; var u = up(y); if (!u) break; y = u; } roots[x.id] = y; return y; };
    var family = function (x) { var r = rootOf(x); return v.orders.filter(function (y) { return y && !y.voided && rootOf(y) === r; }); };
    var hasHb = function (x) { return [x].concat((x.childOrders || []).map(function (id) { return orderById(v, id); }).filter(Boolean), family(x)).some(function (y) { return (y.lines || []).some(function (l) { return l.happyBag; }); }); };
    if (hasHb(o)) return;
    var r = rootOf(o), cs = custOf(v), bagOf = function (cc) { var b = cc ? String(cc.bagNo || '').trim() : ''; return b || null; }, myBag = bagOf(cs[r.custId]);
    var together = v.orders.filter(function (x) { return x && x.id !== o.id && !x.voided && !x.parentId && (x.kind === 'express' || x.happyBag === true) && Math.abs((x.receivedAt || 0) - (r.receivedAt || 0)) <= 60000 && (x.custId === r.custId || (myBag && bagOf(cs[x.custId]) === myBag)); });
    if (together.some(hasHb)) return;
    var rate = taxRate(v, o.store); if (rate == null) return;
    var d = V2.pricing.draftFromOrder(o); d.lines.push({ desc: 'Happy Bag', baseCents: 0, upcharges: [], happyBag: true, lineId: uid('l') });
    rec('order.detailed', o.id, Object.assign({ orderId: o.id }, V2.pricing.repriceKeep(o, d, rate).payload));
  }
  /* @assemble @bag */
  function asmFinalize(oid, release, whole) {
    if (V2.rack.reassembling(orderById(views(), oid))) return asmReassembled(oid);
    asmHappyBag(oid);
    var v = views(), o = orderById(v, oid), ctx = asmCtx(v); if (!o) return false;
    var plan = V2.assembly.planBags(o, { item: ctx.item, maxSize: ctx.maxSize, whole: !!whole });
    return plan.length ? asmRecordBags(o, plan, release || 'rule') : false;
  }
  /* @assemble @rack @bag — an order sent back for a fix, every piece back in its bay */
  function asmReassembled(oid) {
    var v = views(), o = orderById(v, oid); if (!o || !V2.rack.reassembled(o)) return false;
    var bay = o.bay, c = custOf(v)[o.custId], note;
    if (!rec('order.assembled', o.id, bay ? { orderId: o.id, bay: bay } : { orderId: o.id })) return false;
    if (V2.assembly.isPlant(o.store)) { var spot = V2.assembly.rackSpot(c, v.pricebook.rackMode || 'last2'); note = spot && rec('order.ready', o.id, { orderId: o.id, where: spot }) ? 'racked at ' + spot + ' · Ready' : 'needs a rack scan (no automatic spot)'; if (/Ready$/.test(note) && !asmReadyHeld(o.id)) { if (asmRush(o.id, o)) readyTextNow(o.id); else asmHoldText(o.id, !o.pickedAtWas); } }
    else note = 'ships to ' + V2.stores.familyName(o.store);
    var vb = views(), o2 = orderById(vb, o.id); if (o2) printTicket(o2, vb, false, false);
    asmS.last = o.id;
    asmS.msg = { kind: 'bag', bay: bay || (o2 && o2.bayWas), text: '↩️ ' + o.number + ' re-assembled — ' + garments(o).length + ' pc · ' + note, count: 'Same ticket, no new bag' };
    asmAttnPush(o, null, c, { reminders: (o2 || o).reminders || [], lines: (o2 || o).lines || [] });
    speak('Bay ' + (bay || '') + ' is ready to bag, ' + garments(o).length + ' piece' + (garments(o).length === 1 ? '' : 's'));
    render(); syncNow(); return true;
  }
  /* @assemble @bag @fact — the planned bags recorded as order.bagged facts, the prepaid money carried and the bags finished */
  function asmRecordBags(o, plan, release) {
    var v = views(), rate = taxRate(v, o.store); if (rate == null) { toast('The price book has no sales tax for this store yet', true); return false; }
    var pls = V2.assembly.buildBagging(o, plan, { orders: v.orders, rate: rate, newId: function () { return uid('o'); }, release: release, item: asmCtx(v).item });
    var made = []; for (var i = 0; i < pls.length; i++) { if (!rec('order.bagged', o.id, pls[i])) break; made.push(pls[i].bag); }
    if (!made.length) return false;
    asmCarry(o.id); asmBagsMade(o, made); return true;
  }
  /* @assemble @money @credit */
  function asmCarry(parentId) {
    var v = views(), p = orderById(v, parentId); if (!p) return;
    var kids = (p.childOrders || []).map(function (id) { return orderById(v, id); }).filter(Boolean);
    V2.prepay.carryPlan(p, kids, v.money, p.status === 'split').forEach(function (f) { rec(f.type, f.key, f.payload); });
  }
  /* @assemble @bag @rack — bags made */
  function asmBagsMade(parent, made) {
    var v = views(), c = custOf(v)[parent.custId], mode = v.pricebook.rackMode || 'last2', out = [];
    made.forEach(function (b) {
      if (b.kind === 'remainder') return;
      var note;
      if (V2.assembly.isPlant(parent.store)) { var spot = V2.assembly.rackSpot(c, mode); note = spot && rec('order.ready', b.orderId, { orderId: b.orderId, where: spot }) ? 'racked at ' + spot + ' · Ready' : 'needs a rack scan (no automatic spot)'; if (/Ready$/.test(note) && !asmReadyHeld(b.orderId)) { if (asmRush(b.orderId, parent)) readyTextNow(b.orderId); else asmHoldText(b.orderId); } }  
      else note = 'ships to ' + V2.stores.familyName(parent.store);
      var vb = views(), bo = orderById(vb, b.orderId); if (bo) printTicket(bo, vb, false, false);
      out.push('Bag ' + b.number + ' — ' + b.lines.length + ' pc · ' + note);
    });
    var p2 = orderById(views(), parent.id), bags = made.filter(function (b) { return b.kind !== 'remainder'; }), lastB = bags[bags.length - 1];
    asmS.last = parent.id;
    asmS.msg = { kind: 'bag', bay: parent.bay || (p2 && p2.bayWas), text: out.join('\n'), count: p2 && p2.status === 'split' ? parent.number + ' is complete — ' + p2.childOrders.filter(function (id) { var k = orderById(views(), id); return k && k.bagOf; }).length + ' bag(s)' : (p2 ? garments(p2).length + ' piece(s) still to come' : '') };
    var seen = { reminders: (p2 || parent).reminders || [], lines: ((p2 && p2.lines) || []).concat.apply([], made.map(function (b) { return b.lines || []; })) };
    asmAttnPush(parent, p2, c, seen);
    if (lastB) speak('Bay ' + (parent.bay || (p2 && p2.bayWas) || '') + ' is ready to bag, ' + lastB.lines.length + ' piece' + (lastB.lines.length === 1 ? '' : 's'));
    render(); syncNow();
    asmHappyBagBack(parent, made);
  }
  /* @order @store @tax — what Move store tells the counter about the sales tax */
  function moveTaxSaid(rt, ok) {
    if (!rt) return '';
    if (rt.fact) return ok ? ' · sales tax now ' + pct(rt.rate) + ' (' + money(rt.was) + ' → ' + money(rt.now) + ')' : ' · ⚠ its new sales tax was refused — open it on Detail and save';
    return rt.held === 'paid' ? ' · sales tax left at ' + pct(rt.wasRate) + ' — money is already on it, so the owner decides any difference' : ' · its bags take ' + pct(rt.rate) + ' sales tax when assembly makes them';
  }
  /* @assemble */
  function asmXKit(v, emp) { return V2.asmextras.kitFor(v.orders, v.customers, { window: window, SpeechSynthesisUtterance: window.SpeechSynthesisUtterance, empName: function () { return emp ? emp.name : ''; }, garments: v.garments, book: v.pricebook, money: v.money, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m); }, document: document, asmRepromise: function (oid, nd) { asmRepromise(oid, nd); } }); }
  /* @assemble @order */
  window.asmBagBaySet = function (d) { asmXKit(views()).bagBay().asmBagBaySet(d); };
  /* @assemble @bag @order */
  window.asmBagBayGo = function (oid) { asmXKit(views()).bagBay().asmBagBayGo(oid); };
  /* @assemble @scan @garment */
  function asmMissed(v, code) { var e = asmXKit(v).missed(code) || {}; return { kind: 'bad', text: e.msg || '', forgot: true, hsl: e.hsl || '', ownerCid: e.ownerCid || '', ownerName: e.ownerName || '' }; }
  /* @assemble @render */
  function asmErrorDoors(v, m) { return '<div class="asm-v1">' + asmXKit(v).errorHtml({ msg: m.text, forgot: !!m.forgot, detailOid: m.detailOid || '', hsl: m.hsl || '', ownerCid: m.ownerCid || '', ownerName: m.ownerName || '' }) + '</div>'; }
  /* @assemble @bag */
  function asmHappyBagBack(parent, made) { var fs = asmXKit(views()).happyBagRemind(parent, made); fs.forEach(function (f) { rec(f.type, f.key, f.payload); }); if (fs.length) syncNow(); }
  /* @assemble @press */
  function asmBulkAsk(o, inHand) {
    var v = views(), ctx = asmCtx(v);
    asmS.last = o.id;
    if (inHand && o.atSpot && o.atSpot[inHand]) {
      if (!rec('order.spotting', o.id, { orderId: o.id, lineIds: [inHand], on: false, via: 'assembly' })) { render(); return; }
      toast('🧴 ' + spotNames(o, [inHand]) + ' is back from spotting (' + o.number + ')'); v = views(); o = orderById(v, o.id) || o;
    }
    if (spotPieces(o).length) { asmS.ask = { kind: 'bulkspot', orderId: o.id, spot: spotPieces(o).map(function (x) { return x.l.lineId; }) }; render(); return; }
    var g = V2.assembly.bulkGarments(o, { item: ctx.item });
    if (g <= ctx.maxSize) { asmBulkGo(o.id, 'auto'); return; }
    asmS.ask = { kind: 'bulk', orderId: o.id, garments: g, bags: Math.max(1, Math.ceil(g / ctx.maxSize)) }; render();
  }
  /* @assemble @press @render */
  function asmSpotAskHtml(v, a) {
    var o = a && orderById(v, a.orderId), sp = o ? spotPieces(o) : []; if (!sp.length) return '';
    var held = (a && a.kind === 'bulkspot' && a.orderId === o.id && a.spot) || [];
    var ids = sp.map(function (x) { return x.l.lineId; }), rest = garments(o).filter(function (l) { return ids.indexOf(l.lineId) < 0 && held.indexOf(l.lineId) < 0; }).length, one = sp.length === 1;
    return '<div class="card"><h2>🧴 ' + esc(o.number) + ' — ' + sp.length + ' piece' + (one ? ' is' : 's are') + ' still at spotting</h2><p>' + esc(spotNames(o, ids)) + '. A piece at spotting is never bagged — ' + (one ? 'it comes' : 'each comes') + ' back when its tag is scanned onto a bay here.' +
      (rest ? ' <b>Bag without ' + (one ? 'it' : 'them') + '</b> bags the other ' + rest + ' and asks about the promised date for what stays.' : '') + '</p><div class="row">' +
      (rest ? '<button class="go" data-act="as-spot-without" data-id="' + esc(o.id) + '">Bag without ' + (one ? 'it' : 'them') + ' — the other ' + rest + '</button>' : '') +
      '<button class="plain" data-act="as-spot-back" data-id="' + esc(o.id) + '">🧴 ' + (one ? 'It\'s' : 'They\'re') + ' back — bag everything</button><button class="plain" data-act="as-ask-cancel">Cancel</button></div></div>';
  }
  /* @assemble @press */
  function asmSpotBack(oid) {
    asmS.ask = null; var o = orderById(views(), oid); if (!o) { render(); return; }
    var ids = spotPieces(o).map(function (x) { return x.l.lineId; });
    if (ids.length) { if (!rec('order.spotting', o.id, { orderId: o.id, lineIds: ids, on: false, via: 'assembly' })) { render(); return; } toast('🧴 ' + spotNames(o, ids) + (ids.length === 1 ? ' is' : ' are') + ' back from spotting (' + o.number + ')'); }
    asmBulkAsk(orderById(views(), oid) || o);
  }
  /* @assemble @press @bag */
  function asmSpotWithout(oid) {
    var a = asmS.ask, named = a && a.kind === 'bulkspot' && a.orderId === oid ? a.spot || [] : [];
    asmS.ask = null; var o = orderById(views(), oid); if (!o) { render(); return; }
    if (!asmScanAll(o, o.lines.filter(function (l) { return named.indexOf(l.lineId) < 0; }).map(function (l) { return l.lineId; }))) { render(); return; }
    asmBagBay(oid); syncNow();
  }
  /* @assemble — the lowest free bay for an order taking its first one */
  function asmNewBay(orders) { var b = V2.assembly.nextBay(orders); if (b > 99) toast('⚠ All 99 assembly bays in use — overflow bay ' + b + ' assigned — the plant is out of physical bays', true); return b; }
  /* @assemble @scan @press — every unscanned piece of an order */
  function asmScanAll(o, only) {
    var bay = o.bay || asmNewBay(views().orders), ok = true;
    o.lines.forEach(function (l) { if (ok && !l.happyBag && l.lineId && o.scanned.indexOf(l.lineId) < 0 && !(o.atSpot && o.atSpot[l.lineId]) && (!only || only.indexOf(l.lineId) >= 0)) ok = rec('order.scanned', o.id, { orderId: o.id, lineId: l.lineId, bay: bay }); });
    return ok;
  }
  /* @assemble @bag */
  function asmBulkGo(oid, mode) {
    asmS.ask = null; var o = orderById(views(), oid); if (!o) return;
    if (mode === 'manual') { asmS.pick = { orderId: oid, checked: {} }; asmS.last = oid; render(); return; }
    if (!asmScanAll(o)) { render(); return; }
    if (!asmFinalize(oid, 'always', mode === 'whole')) { asmS.msg = { kind: 'info', text: 'Nothing to bag on ' + o.number + '.' }; render(); }
  }
  /* @assemble @press @render — one row of Split it my way's list */
  function asmPickRow(o, l, checked) { return '<label class="item" style="justify-content:flex-start;gap:10px"><input type="checkbox" data-pick="' + esc(l.lineId) + '"' + (checked ? ' checked' : '') + '> <b>' + esc(l.desc) + '</b> ' + (l.hsl ? '<span class="num muted">#' + esc(l.hsl) + '</span>' : '') + spotChip(o, l) + '</label>'; }
  /* @assemble @bag @press */
  function asmPickBag(all) {
    if (asmS.pick) asmHappyBag(asmS.pick.orderId);
    var p = asmS.pick, v = views(), o = p && orderById(v, p.orderId), ctx = asmCtx(v); if (!o) { asmS.pick = null; render(); return; }
    var cand = o.lines.filter(function (l) { return !l.happyBag && !V2.assembly.isWashFold(l, ctx.item); });
    var take = cand.filter(function (l) { return all || p.checked[l.lineId]; }).map(function (l) { return l.lineId; });
    if (!take.length) { toast('Check at least one piece for this ticket', true); return; }
    var spT = take.filter(function (id) { return o.atSpot && o.atSpot[id]; });
    var spNone = !cand.some(function (l) { return !(o.atSpot && o.atSpot[l.lineId]); });
    if (spT.length) { toast('🧴 ' + spotNames(o, spT) + (spT.length === 1 ? ' is' : ' are') + ' still at spotting — ' + (spNone ? 'none of the pieces left on ' + o.number + ' can be bagged yet. Tap Cancel; ' : (all ? 'tick the other pieces instead' : 'untick ' + (spT.length === 1 ? 'it' : 'them')) + ' to bag the rest; ') + (spT.length === 1 ? 'it comes' : 'each comes') + ' back when its tag is scanned onto a bay (or ✓ Done spotting)', true); return; }
    o.lines.filter(function (l) { return l.happyBag; }).forEach(function (l) { take.push(l.lineId); });
    if (!asmScanAll(o, take)) return;
    if (!asmRecordBags(orderById(views(), o.id), [{ lineIds: take, kind: 'manual' }], 'never')) return;
    var o2 = orderById(views(), o.id);
    var left = o2 && o2.status !== 'split' ? o2.lines.filter(function (l) { return !l.happyBag && !V2.assembly.isWashFold(l, ctx.item); }) : [];
    if (left.length) { asmS.pick = { orderId: o.id, checked: {} }; render(); return; }
    asmS.pick = null;
    if (o2 && o2.status !== 'split') { asmScanAll(o2); asmFinalize(o2.id, 'always'); }
  }
