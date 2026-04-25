async function test() {
  const loginRes = await fetch('https://ums.lpu.in/lpuums/', {
    headers: { 'User-Agent': 'Mozilla/5.0' }
  });
  const html = await loginRes.text();
  const m = html.match(/\/LpuUms\/BotDetectCaptcha\.ashx\?get=script-include[^"]+/);
  if (m) {
    const u = 'https://ums.lpu.in' + m[0].replace(/&amp;/g, '&');
    const r = await fetch(u);
    console.log(await r.text());
  }
}
test();
