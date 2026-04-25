export default async function handler(req, res) {
  const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

  try {
    const loginRes = await fetch('https://ums.lpu.in/lpuums/', {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });
    const html = await loginRes.text();
    
    // Extract the obfuscated session cookie (LPU renamed it to look like a Google Analytics cookie)
    const setCookieStr = loginRes.headers.get('set-cookie') || '';
    // The set-cookie string looks like "_ga_B0Z6G6GCD8=p0chabhabvppljaoqrxl3ghs; path=/; HttpOnly; SameSite=Strict"
    // We want the entire key=value pair before the first semicolon
    const sessionCookie = setCookieStr.split(';')[0];

    // Helper to extract hidden input values by id or name
    const extractInput = (name) => {
      // Look for name="..." value="..."
      let regex = new RegExp(`name="${name}"(?:[^>]*?)value="([^"]*)"`);
      let m = html.match(regex);
      if (m) return m[1];
      
      // Look for id="..." value="..."
      regex = new RegExp(`id="${name}"(?:[^>]*?)value="([^"]*)"`);
      m = html.match(regex);
      if (m) return m[1];

      // Sometimes value comes before name
      regex = new RegExp(`value="([^"]*)"(?:[^>]*?)name="${name}"`);
      m = html.match(regex);
      return m ? m[1] : '';
    };

    // Extract dynamic password field name
    const pwdRegex = /name="(TxtpwdAutoId_[^"]+)"/;
    const pwdMatch = html.match(pwdRegex);
    const pwdFieldName = pwdMatch ? pwdMatch[1] : 'TxtpwdAutoId_8767';

    // Extract dynamic login button name
    const btnRegex = /name="(iBtnLogins[^"]+)"/;
    const btnMatch = html.match(btnRegex);
    const btnFieldName = btnMatch ? btnMatch[1] : 'iBtnLogins150203125';

    // Extract DropDownList1 selected value
    const ddlRegex = /<select[^>]+name="DropDownList1"[^>]*>[\s\S]*?<option[^>]+selected="selected"[^>]*value="([^"]+)"/i;
    const ddlMatch = html.match(ddlRegex);
    const ddlValue = ddlMatch ? ddlMatch[1] : '1';

    const stateParams = {
      __VIEWSTATE: extractInput('__VIEWSTATE'),
      __VIEWSTATEGENERATOR: extractInput('__VIEWSTATEGENERATOR'),
      __EVENTVALIDATION: extractInput('__EVENTVALIDATION'),
      __SCROLLPOSITIONX: extractInput('__SCROLLPOSITIONX') || '0',
      __SCROLLPOSITIONY: extractInput('__SCROLLPOSITIONY') || '0',
      BDC_VCID_c_loginnew_examplecaptcha: extractInput('BDC_VCID_c_loginnew_examplecaptcha'),
      BDC_BackWorkaround_c_loginnew_examplecaptcha: extractInput('BDC_BackWorkaround_c_loginnew_examplecaptcha'),
      BDC_Hs_c_loginnew_examplecaptcha: extractInput('BDC_Hs_c_loginnew_examplecaptcha'),
      BDC_SP_c_loginnew_examplecaptcha: extractInput('BDC_SP_c_loginnew_examplecaptcha'),
      dynamicPwdName: pwdFieldName,
      dynamicBtnName: btnFieldName,
      ddlValue: ddlValue,
    };

    // Extract captcha image URL
    const imgRegex = /src="(\/LpuUms\/BotDetectCaptcha\.ashx\?get=image[^"]+)"/;
    const imgMatch = html.match(imgRegex);
    let captchaBase64 = '';
    
    if (imgMatch && sessionCookie) {
      const imgUrl = 'https://ums.lpu.in' + imgMatch[1].replace(/&amp;/g, '&');
      const imgRes = await fetch(imgUrl, {
        headers: {
          'Cookie': sessionCookie,
          'User-Agent': USER_AGENT,
          'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
          'Referer': 'https://ums.lpu.in/lpuums/'
        }
      });
      const buffer = await imgRes.arrayBuffer();
      captchaBase64 = Buffer.from(buffer).toString('base64');
    }

    res.status(200).json({
      sessionId: sessionCookie,
      stateParams,
      captchaBase64: captchaBase64 ? `data:image/jpeg;base64,${captchaBase64}` : null
    });
  } catch (error) {
    console.error("Error fetching login page:", error);
    res.status(500).json({ error: 'Failed to fetch login state' });
  }
}
