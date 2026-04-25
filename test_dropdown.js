async function test() {
  const loginRes = await fetch('https://ums.lpu.in/lpuums/', {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    }
  });
  const html = await loginRes.text();
  const m = html.match(/<select[^>]+name="DropDownList1"[^>]*>([\s\S]*?)<\/select>/i);
  if (!m) return console.log('no select');
  const opts = [...m[1].matchAll(/<option[^>]+value="([^"]+)"[^>]*>/gi)];
  const selected = m[1].match(/<option[^>]+selected="selected"[^>]*value="([^"]+)"/i);
  console.log('Selected:', selected ? selected[1] : 'none');
}
test();
