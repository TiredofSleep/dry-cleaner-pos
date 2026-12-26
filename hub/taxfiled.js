'use strict';
/* @tax @report @hub — months filed before this system kept its own filing figures. A new shop has none: leave it empty */
const FILED = {};
/* @tax @report @settings — the kept figures, as they are */
function withEarlier(taxFiled, kept) { return kept || undefined; }
module.exports = { FILED: FILED, withEarlier: withEarlier };
