async function test() {
  const loginRes = await fetch('https://ums.lpu.in/lpuums/', {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    }
  });
  const html = await loginRes.text();
  const matches = [...html.matchAll(/<select[^>]+name="([^"]+)"[^>]*>/ig)];
  matches.forEach(m => console.log(m[1]));
}
test();
