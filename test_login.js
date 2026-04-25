const fs = require('fs');
async function test() {
  const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
  const res1 = await fetch('https://ums.lpu.in/lpuums/', { headers: { 'User-Agent': ua } });
  console.log('Headers:', res1.headers.get('set-cookie'));
}
test();
