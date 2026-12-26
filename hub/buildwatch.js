'use strict';
function kit(env) {
  var Date = env.Date || global.Date;
/* @sync @startup @hub — one station's verdict */
function buildVerdict(d, rev, missing){
      const GRACE = 45 * 60 * 1000;
      if (d.appRev && d.appRev === rev) { delete d.behindSince; }
      else if (!d.behindSince) { d.behindSince = Date.now(); }
      const behindFor = d.behindSince ? (Date.now() - d.behindSince) : 0;
      const why = [];
      if (missing.length) why.push('its push carried no ' + missing.join('/') + ' — that code predates the feature');
      if (!d.appRev)      why.push('it never reports a build (too old to)');
      else if (d.appRev !== rev && behindFor > GRACE)
        why.push('stuck on ' + d.appRev + ' for ' + Math.round(behindFor / 60000) + ' min — hub is serving ' + rev + ', so auto-update is not taking');
      if (why.length) { d.oldBuild = true; d.oldBuildWhy = why.join('; '); d.oldBuildAt = Date.now(); }
      else { delete d.oldBuild; delete d.oldBuildWhy; delete d.oldBuildAt; }
      if (d.appRev && d.appRev !== rev) d.updatingSince = d.behindSince; else delete d.updatingSince;
}
  return { buildVerdict: buildVerdict };
}
module.exports = { kit: kit };
