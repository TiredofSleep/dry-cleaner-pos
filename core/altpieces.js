'use strict';

const PIECE_CAP = 30;

/* @scan @route @detail — the order number an alterations code names */
function altOrderCode(code) {
  const s = String(code == null ? '' : code).trim();
  const noAlt = s.replace(/^ALT-/i, '');
  return /^\d[\d-]*\.\d{1,2}$/.test(noAlt) ? noAlt.replace(/\.\d{1,2}$/, '') : noAlt;
}

/* @print @intake — the tickets a Quick of `pieces` alterations pieces prints */
function altPieceTickets(text, number, pieces) {
  const n = Math.min(PIECE_CAP, Math.max(1, Math.floor(Number(pieces) || 1)));
  if (n === 1) return [{ text: String(text), qrData: 'ALT-' + number }];
  const out = [];
  for (let i = 1; i <= n; i++) out.push({ text: String(text) + '\n\n   *** PIECE ' + i + ' OF ' + n + ' ***\n', qrData: 'ALT-' + number + '.' + i });
  return out;
}

module.exports = { altOrderCode: altOrderCode, altPieceTickets: altPieceTickets, PIECE_CAP: PIECE_CAP };
