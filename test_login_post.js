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
  
  const extractInput = (name) => {
    let regex = new RegExp(`name="${name}"(?:[^>]*?)value="([^"]*)"`);
    let m = html.match(regex);
    if (m) return m[1];
    regex = new RegExp(`id="${name}"(?:[^>]*?)value="([^"]*)"`);
    m = html.match(regex);
    if (m) return m[1];
    regex = new RegExp(`value="([^"]*)"(?:[^>]*?)name="${name}"`);
    m = html.match(regex);
    return m ? m[1] : '';
  };

  const payload = new URLSearchParams();
  payload.append('__VIEWSTATE', extractInput('__VIEWSTATE'));
  payload.append('__VIEWSTATEGENERATOR', extractInput('__VIEWSTATEGENERATOR'));
  payload.append('__EVENTVALIDATION', extractInput('__EVENTVALIDATION'));
  payload.append('__SCROLLPOSITIONX', extractInput('__SCROLLPOSITIONX') || '0');
  payload.append('__SCROLLPOSITIONY', extractInput('__SCROLLPOSITIONY') || '0');
  
  const ddlRegex = /<select[^>]+name="DropDownList1"[^>]*>[\s\S]*?<option[^>]+selected="selected"[^>]*value="([^"]+)"/i;
  const ddlMatch = html.match(ddlRegex);
  payload.append('DropDownList1', ddlMatch ? ddlMatch[1] : '1');
  
  payload.append('txtU', '123456');
  
  const pwdRegex = /name="(TxtpwdAutoId_[^"]+)"/;
  const pwdMatch = html.match(pwdRegex);
  payload.append(pwdMatch ? pwdMatch[1] : 'TxtpwdAutoId_8767', 'wrongpassword');
  
  payload.append('CaptchaCodeTextBox', 'ABCD'); 
  payload.append('BDC_VCID_c_loginnew_examplecaptcha', extractInput('BDC_VCID_c_loginnew_examplecaptcha'));
  payload.append('BDC_BackWorkaround_c_loginnew_examplecaptcha', extractInput('BDC_BackWorkaround_c_loginnew_examplecaptcha'));
  payload.append('BDC_Hs_c_loginnew_examplecaptcha', extractInput('BDC_Hs_c_loginnew_examplecaptcha'));
  payload.append('BDC_SP_c_loginnew_examplecaptcha', extractInput('BDC_SP_c_loginnew_examplecaptcha'));
  
  const btnRegex = /name="(iBtnLogins[^"]+)"/;
  const btnMatch = html.match(btnRegex);
  payload.append(btnMatch ? btnMatch[1] : 'iBtnLogins150203125', 'Login');

  console.log("Sending POST with Cookie:", sessionCookie);

  const postRes = await fetch('https://ums.lpu.in/lpuums/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': sessionCookie,
      'Referer': 'https://ums.lpu.in/lpuums/',
      'Origin': 'https://ums.lpu.in',
      'User-Agent': USER_AGENT
    },
    body: payload.toString(),
    redirect: 'manual'
  });

  console.log("Status:", postRes.status);
  const postHtml = await postRes.text();
  
  if (postHtml.includes('Invalid User ID or Password')) {
    console.log("FAILED WITH WRONG CREDENTIALS (SUCCESSFUL CAPTCHA!)");
  } else if (postHtml.includes('Invalid Captcha')) {
    console.log("FAILED WITH INVALID CAPTCHA!");
  } else {
    const fs = require('fs'); fs.writeFileSync('post_res.html', postHtml);
    const errors = postHtml.match(/<span[^>]*class="[^"]*error[^"]*"[^>]*>([^<]+)<\/span>/i);
    if (errors) console.log("Found error message:", errors[1]);
    
    // Look for alerts
    const alerts = postHtml.match(/alert\(['"]([^'"]+)['"]\)/g);
    if (alerts) console.log("Found alerts:", alerts);
    
    if (postRes.status === 500) {
      console.log("500 ERROR CAUSE:", postHtml.substring(0, 1000));
    }
  }
}

test().catch(console.error);
