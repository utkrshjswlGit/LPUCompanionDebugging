const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

async function test() {
  const loginRes = await fetch('https://ums.lpu.in/lpuums/', {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9'
    }
  });
  const html = await loginRes.text();
  const setCookieStr = loginRes.headers.get('set-cookie') || '';
  const sessionCookie = setCookieStr.split(';')[0];
  
  const imgRegex = /src="(\/LpuUms\/BotDetectCaptcha\.ashx\?get=image[^"]+)"/;
  const imgMatch = html.match(imgRegex);
  
  if (imgMatch) {
    const imgUrl = 'https://ums.lpu.in' + imgMatch[1].replace(/&amp;/g, '&');
    console.log("Fetching CAPTCHA URL:", imgUrl);
    console.log("Using Cookie:", sessionCookie);
    const imgRes = await fetch(imgUrl, {
      headers: {
        'Cookie': sessionCookie,
        'User-Agent': USER_AGENT,
        'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
        'Referer': 'https://ums.lpu.in/lpuums/'
      }
    });
    console.log("Content-Type:", imgRes.headers.get('content-type'));
    console.log("Content-Length:", imgRes.headers.get('content-length'));
    // write first 50 bytes
    const buffer = await imgRes.arrayBuffer();
    const str = Buffer.from(buffer).toString('utf-8').substring(0, 100);
    console.log("Response snippet:", str);
  } else {
    console.log("No CAPTCHA URL found");
  }
}

test().catch(console.error);
