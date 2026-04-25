const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

async function test() {
  const loginRes = await fetch('https://ums.lpu.in/lpuums/', {
    headers: { 'User-Agent': USER_AGENT }
  });
  const html = await loginRes.text();
  const setCookieStr = loginRes.headers.get('set-cookie') || '';
  const sessionCookie = setCookieStr.split(';')[0];
  
  const imgRegex = /src="(\/LpuUms\/BotDetectCaptcha\.ashx\?get=image[^"]+)"/;
  const imgMatch = html.match(imgRegex);
  const imgUrl = 'https://ums.lpu.in' + imgMatch[1].replace(/&amp;/g, '&');
  
  const imgRes = await fetch(imgUrl, {
    headers: {
      'Cookie': sessionCookie,
      'User-Agent': USER_AGENT,
      'Referer': 'https://ums.lpu.in/lpuums/'
    }
  });
  console.log("Image set-cookie:", imgRes.headers.get('set-cookie'));
}
test().catch(console.error);
