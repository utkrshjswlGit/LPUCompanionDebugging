const crypto = require('crypto');

function a1(str) {
  return crypto.createHash('sha1').update(str).digest('hex');
}

const VCID = "dce88960987f4ca2ae43c6c43a4a00db";
const Hs = "82f68f3c6d958481827576fac704ba38b4b760e6";
let SP = parseInt("937291854", 10);

let found = null;
for (let i = 0; i < 5000000; i++) {
  let b = String(SP + i);
  if (a1(b + VCID) === Hs) {
    found = b;
    break;
  }
  b = String(SP - i);
  if (a1(b + VCID) === Hs) {
    found = b;
    break;
  }
}

console.log("Found:", found);

if (found) {
  let _m = (parseInt(found, 10) % 65533) + 1;
  let _bm = (_m >>> 0).toString(2);
  console.log("Binary Mask:", _bm);
  
  function CC2C(a, b) {
    b = b.split("");
    var c = b.length, m = a.split(""), d = "";
    for (var a_idx = m.length - 1; 0 <= a_idx; a_idx--) {
      var n = b[c-- - 1];
      n = "undefined" !== typeof n && "1" === n ? m[a_idx].toUpperCase() : m[a_idx].toLowerCase();
      d = n + d;
    }
    return d;
  }
  
  console.log("ABCD ->", CC2C("ABCD", _bm));
}
