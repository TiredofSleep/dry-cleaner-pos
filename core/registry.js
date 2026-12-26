'use strict';
const TYPES = new Map();
const AGGREGATES = new Map();

const ID_RULE = /^[A-Za-z0-9_.:-]{1,64}$/;
/* @fact @permission — why an id a new fact creates is refused, or null */
function idRefusal(what, v) { if (Number.isSafeInteger(v) && v >= 0) return null;   return (typeof v === 'string' && ID_RULE.test(v)) ? null : what + ' may hold only letters, digits and _ . : - (1 to 64 of them) — a new record\'s id never carries a quote, a space or a bracket'; }
/* @fact — one dotted path's value inside a payload */
function atPath(p, dotted) { return String(dotted).split('.').reduce(function (o, k) { return (o != null && typeof o === 'object') ? o[k] : undefined; }, p); }
/* @fact @permission — a type's admit with the id rule in front */
function withIdRule(creates, own) {
  if (!creates.length) return own;
  return function (p, known) {
    for (let i = 0; i < creates.length; i++) { const v = atPath(p, creates[i]); if (v == null) continue; const no = idRefusal(creates[i], v); if (no && !(typeof known === 'function' && known(creates[i], v))) return no; }
    return own ? own(p, known) : null;
  };
}
/* @fact @fold — whether any fact in a list is of this type and holds this id at that path */
function heldIn(list, type, dotted, v) { for (let i = (list ? list.length : 0) - 1; i >= 0; i--) { const x = list[i]; if (x && x.type === type && atPath(x.payload, dotted) === v) return true; } return false; }

/* @fact — a fact type joins the spine once, with its one aggregate, tier, side effects and validator */
function registerType(type, def) {
  if (TYPES.has(type)) throw new Error('registry: type already registered: ' + type);
  if (!def || !def.aggregate) throw new Error('registry: type ' + type + ' needs an aggregate');
  const tier = def.tier || 'trail';
  if (tier !== 'immediate' && tier !== 'trail') throw new Error('registry: tier must be immediate|trail: ' + type);
  const creates = Array.isArray(def.creates) ? def.creates.slice() : [];
  TYPES.set(type, { type: type, aggregate: def.aggregate, tier: tier, effects: (def.effects || []).slice(), validate: (typeof def.validate === 'function' ? def.validate : null), admit: withIdRule(creates, typeof def.admit === 'function' ? def.admit : null), creates: creates, doc: def.doc || '' });
}
/* @fact @fold — an aggregate joins once, with the fold that turns its facts into state and how it words its own alerts */
function registerAggregate(name, def) {
  if (AGGREGATES.has(name)) throw new Error('registry: aggregate already registered: ' + name);
  if (typeof def.fold !== 'function') throw new Error('registry: aggregate ' + name + ' needs a fold()');
  const inc = def.inc || null;
  if (inc && (typeof inc.init !== 'function' || typeof inc.step !== 'function' || typeof inc.view !== 'function')) throw new Error('registry: aggregate ' + name + '\'s inc needs init(), step(s, e) and view(s)');
  AGGREGATES.set(name, { name: name, fold: def.fold, inc: inc, detectConflicts: def.detectConflicts || function () { return []; }, describe: (typeof def.describe === 'function' ? def.describe : null), doc: def.doc || '' });
}
/* @fact — is this a registered fact type */
function knows(type) { return TYPES.has(type); }
/* @fact — one fact type's aggregate, tier, side effects and validator */
function typeDef(type) { return TYPES.get(type); }
/* @fold — one aggregate's fold, its conflict check and how it words an alert */
function aggregate(name) { return AGGREGATES.get(name); }
/* @fact @docs — every registered fact type, for the catalog and the effects digest */
function allTypes() { return Array.from(TYPES.values()); }
/* @fold @docs — every aggregate, for the catalog */
function allAggregates() { return Array.from(AGGREGATES.values()); }
/* @fact @sync — a short hash of which fact types owe side effects, so a station can tell a deploy changed them */
function effectsDigest() {
  const crypto = require('crypto');
  const body = allTypes().filter(function (t) { return t.effects.length; }).map(function (t) { return t.type + ':' + t.effects.slice().sort().join(','); }).sort().join('|');
  return crypto.createHash('sha256').update(body, 'utf8').digest('hex').slice(0, 24);
}

/* @fact @docs — docs/EVENT-CATALOG.md from the registry itself */
function catalogMarkdown() {
  const lines = ['# Event Catalog', '', 'Generated from `core/registry.js` — every registered event type, its home, its tier, its side-effects, and whether its payload is validated. If it is not here, the system refuses it.', ''];
  allAggregates().forEach(function (agg) {
    lines.push('## ' + agg.name, '', agg.doc, '', '| type | tier | effects | validated | what it means |', '|---|---|---|---|---|');
    allTypes().filter(function (t) { return t.aggregate === agg.name; }).forEach(function (t) {
      lines.push('| `' + t.type + '` | ' + t.tier + ' | ' + (t.effects.length ? t.effects.join(', ') : '—') + ' | ' + (t.validate ? 'yes' : '—') + ' | ' + t.doc + ' |');
    });
    lines.push('');
  });
  return lines.join('\n');
}

module.exports = { registerType: registerType, registerAggregate: registerAggregate, knows: knows, typeDef: typeDef, aggregate: aggregate, allTypes: allTypes, allAggregates: allAggregates, catalogMarkdown: catalogMarkdown, effectsDigest: effectsDigest, ID_RULE: ID_RULE, idRefusal: idRefusal, atPath: atPath, heldIn: heldIn };
