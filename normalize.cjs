'use strict';
// Fastest Phone Normalizer: one pass over the input bytes into one output
// buffer. No per-line strings, no regular expressions, no allocation in the
// scan loop. The 46 calling codes are packed into two flat lookup tables:
// info = codeLength | italy<<2 | trunk<<3 | (lengthMask << 4), where
// lengthMask has bit L set when a national number of L digits is allowed.
const fs = require('fs');

const ROWS = [
  [20, 1, 8, 9, 10], [27, 1, 9], [30, 0, 10], [31, 1, 9], [32, 1, 8, 9],
  [33, 1, 9], [34, 0, 9], [39, 0, 6, 7, 8, 9, 10, 11], [40, 1, 9],
  [41, 1, 9], [44, 1, 9, 10], [45, 0, 8], [46, 1, 7, 8, 9], [47, 0, 8],
  [48, 0, 9], [49, 1, 6, 7, 8, 9, 10, 11], [51, 1, 8, 9], [52, 0, 10],
  [55, 1, 10, 11], [56, 0, 9], [60, 1, 8, 9, 10], [61, 1, 9],
  [64, 1, 8, 9, 10], [65, 0, 8], [66, 1, 8, 9], [81, 1, 9, 10],
  [82, 1, 8, 9, 10], [84, 1, 9, 10], [86, 1, 10, 11], [90, 1, 10],
  [91, 1, 10], [92, 1, 9, 10], [94, 1, 9], [212, 1, 9], [234, 1, 8, 10],
  [254, 1, 9], [351, 0, 9], [353, 1, 7, 8, 9], [380, 1, 9], [420, 0, 9],
  [852, 0, 8], [886, 1, 8, 9], [966, 1, 9], [971, 1, 8, 9], [972, 1, 8, 9],
];
const T2 = new Int32Array(100); // Int32: length masks for 6-11 digit
const T3 = new Int32Array(1000); // countries set bit 15 of the packed info
for (let r = 0; r < ROWS.length; r++) {
  const row = ROWS[r];
  let mask = 0;
  for (let i = 2; i < row.length; i++) mask |= 1 << row[i];
  const code = row[0];
  const info = (code < 100 ? 2 : 3) | (code === 39 ? 4 : 0) |
               (row[1] << 3) | (mask << 4);
  if (code < 100) T2[code] = info; else T3[code] = info;
}

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = fs.readdirSync(inDir)[0];
const buf = fs.readFileSync(inDir + '/' + name);
const len = buf.length;

let cap = len + 65536;
let out = Buffer.allocUnsafe(cap);
let o = 0;
const dig = new Uint8Array(64); // digit bytes of the current line (<= 64 chars)
let n = 0;    // digits collected
let plus = 0;
let bad = 0;  // line already settled INVALID; scan jumps to its LF

for (let i = 0; i <= len; i++) {
  const c = i < len ? buf[i] : 10; // sentinel LF for a last line without one
  if (c >= 48 && c <= 57) { dig[n++] = c; continue; }
  if (c === 10) {
    if (i === len && (len === 0 || buf[len - 1] === 10)) break;
    if (o + 24 > cap) { // grow only for pathological many-empty-lines inputs
      const bigger = Buffer.allocUnsafe(cap * 2 + 65536);
      out.copy(bigger, 0, 0, o);
      out = bigger;
      cap = out.length;
    }
    // Steps 3-7 on the collected digits.
    let start = -1; // index in dig where the calling code begins
    if (!bad && n > 0) {
      if (plus) start = 0;
      else if (n >= 2 && dig[0] === 48 && dig[1] === 48) start = 2; // 00
      else if (n >= 3 && dig[0] === 48 && dig[1] === 49 && dig[2] === 49) start = 3; // 011
      else if (dig[0] === 48) start = -1; // trunk 0, no country
      else if (n === 10 && dig[0] >= 50) {
        // Ten digits, first 2-9: a North American national number.
        out[o++] = 43; out[o++] = 49;
        for (let k = 0; k < 10; k++) out[o++] = dig[k];
        out[o++] = 10;
        n = 0; plus = 0; bad = 0;
        continue;
      } else start = 0;
    }
    let done = 0;
    if (start >= 0) {
      let info = 0;
      let codeLen = 0;
      const d0 = dig[start];
      if (d0 === 49) { // calling code 1, no trunk, 10 digits
        info = 1 | ((1 << 10) << 4);
        codeLen = 1;
      } else if (n - start >= 2) {
        info = T2[(d0 - 48) * 10 + (dig[start + 1] - 48)];
        if (info) {
          codeLen = 2;
        } else if (n - start >= 3) {
          info = T3[(d0 - 48) * 100 + (dig[start + 1] - 48) * 10 +
                    (dig[start + 2] - 48)];
          if (info) codeLen = 3;
        }
      }
      if (info) {
        let p = start + codeLen; // national part begins here
        if ((info & 8) && p < n && dig[p] === 48) p++; // drop one trunk 0
        const natLen = n - p;
        if (natLen >= 6 && natLen <= 11 && ((info >> (4 + natLen)) & 1) &&
            ((info & 4) || dig[p] !== 48) && // Italy keeps its 0
            (codeLen !== 1 || dig[p] >= 50)) {
          out[o++] = 43; // +
          if (p === start + codeLen) {
            for (let k = start; k < n; k++) out[o++] = dig[k];
          } else {
            for (let k = start; k < start + codeLen; k++) out[o++] = dig[k];
            for (let k = p; k < n; k++) out[o++] = dig[k];
          }
          out[o++] = 10;
          done = 1;
        }
      }
    }
    if (!done) {
      out[o++] = 73; out[o++] = 78; out[o++] = 86; out[o++] = 65;
      out[o++] = 76; out[o++] = 73; out[o++] = 68; out[o++] = 10; // INVALID\n
    }
    n = 0; plus = 0; bad = 0;
    continue;
  }
  if (c < 48) {
    if (c === 32 || c === 45 || c === 46 || c === 40 || c === 41 ||
        c === 47 || c === 9 || c === 13) continue; // noise (CR of CR LF too)
    if (c === 43) { // +
      if (plus || n) { bad = 1; i = skipLine(buf, i, len); }
      else plus = 1;
      continue;
    }
    if (c !== 35) { bad = 1; i = skipLine(buf, i, len); continue; }
    // '#' extension marker falls through
  } else if (!((c >= 65 && c <= 90) || (c >= 97 && c <= 122))) {
    bad = 1; i = skipLine(buf, i, len); continue;
  }
  // Step 1: first letter or # starts the tail; it must be an extension:
  // marker (x, ext, ext., extension, #), blanks, 1-6 digits, blanks, then
  // the line end (LF, CR LF, or end of input).
  let j = i;
  if (c === 35 || (c | 32) === 120) { // # or x
    j++;
  } else if ((c | 32) === 101) { // e: ext, ext. or extension
    if (j + 2 >= len || (buf[j + 1] & 223) !== 88 || (buf[j + 2] & 223) !== 84) {
      bad = 1; i = skipLine(buf, i, len); continue;
    }
    j += 3;
    if (j < len && buf[j] === 46) j++; // ext.
    else if (j + 6 <= len &&
             (buf[j] & 223) === 69 && (buf[j + 1] & 223) === 78 &&
             (buf[j + 2] & 223) === 83 && (buf[j + 3] & 223) === 73 &&
             (buf[j + 4] & 223) === 79 && (buf[j + 5] & 223) === 78) j += 6;
  } else {
    bad = 1; i = skipLine(buf, i, len); continue;
  }
  while (j < len && (buf[j] === 32 || buf[j] === 9)) j++;
  let extDigits = 0;
  while (j < len && buf[j] >= 48 && buf[j] <= 57) { j++; extDigits++; }
  while (j < len && (buf[j] === 32 || buf[j] === 9)) j++;
  if (extDigits < 1 || extDigits > 6 ||
      !(j === len || buf[j] === 10 || buf[j] === 13)) {
    bad = 1; i = skipLine(buf, j, len); continue;
  }
  i = j - 1; // loop advances onto the CR or LF and finalizes there
}

function skipLine(b, from, length) {
  const nl = b.indexOf(10, from);
  return (nl < 0 ? length : nl) - 1;
}

fs.writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', out.subarray(0, o));
