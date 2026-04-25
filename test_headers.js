const fs = require('fs'); async function test() { const r = await fetch('https://ums.lpu.in/lpuums/'); console.log(r.headers.raw ? r.headers.raw() : Array.from(r.headers.entries())); } test();
