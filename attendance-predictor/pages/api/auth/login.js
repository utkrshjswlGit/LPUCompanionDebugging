import crypto from 'crypto';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  
  const { username, password, captcha, sessionId, stateParams } = req.body;

  function a1(str) { return crypto.createHash('sha1').update(str).digest('hex'); }
  let SP = parseInt(stateParams.BDC_SP_c_loginnew_examplecaptcha, 10);
  let VCID = stateParams.BDC_VCID_c_loginnew_examplecaptcha;
  let Hs = stateParams.BDC_Hs_c_loginnew_examplecaptcha;
  let found = null;
  for (let i = 0; i < 500000; i++) {
    let b = String(SP + i);
    if (a1(b + VCID) === Hs) { found = b; break; }
    b = String(SP - i);
    if (a1(b + VCID) === Hs) { found = b; break; }
  }

  let finalCaptcha = captcha;
  if (found) {
    let _m = (parseInt(found, 10) % 65533) + 1;
    let _bm = (_m >>> 0).toString(2);
    let b_arr = _bm.split("");
    let c_len = b_arr.length;
    let m_arr = captcha.split("");
    let d = "";
    for (let a_idx = m_arr.length - 1; 0 <= a_idx; a_idx--) {
      let n = b_arr[c_len-- - 1];
      n = (typeof n !== "undefined" && "1" === n) ? m_arr[a_idx].toUpperCase() : m_arr[a_idx].toLowerCase();
      d = n + d;
    }
    finalCaptcha = d;
  }

  const payload = new URLSearchParams();
  payload.append('__VIEWSTATE', stateParams.__VIEWSTATE);
  payload.append('__VIEWSTATEGENERATOR', stateParams.__VIEWSTATEGENERATOR);
  payload.append('__EVENTVALIDATION', stateParams.__EVENTVALIDATION);
  payload.append('__SCROLLPOSITIONX', stateParams.__SCROLLPOSITIONX);
  payload.append('__SCROLLPOSITIONY', stateParams.__SCROLLPOSITIONY);
  payload.append('DropDownList1', stateParams.ddlValue);
  payload.append('txtU', username);
  payload.append(stateParams.dynamicPwdName, password);
  payload.append(stateParams.captchaInputName || 'CaptchaCodeTextBox', finalCaptcha);
  payload.append('BDC_VCID_c_loginnew_examplecaptcha', stateParams.BDC_VCID_c_loginnew_examplecaptcha);
  payload.append('BDC_BackWorkaround_c_loginnew_examplecaptcha', stateParams.BDC_BackWorkaround_c_loginnew_examplecaptcha);
  payload.append('BDC_Hs_c_loginnew_examplecaptcha', stateParams.BDC_Hs_c_loginnew_examplecaptcha);
  payload.append('BDC_SP_c_loginnew_examplecaptcha', stateParams.BDC_SP_c_loginnew_examplecaptcha);
  payload.append(stateParams.dynamicBtnName, 'Login');

  try {
    const loginRes = await fetch('https://ums.lpu.in/lpuums/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Cookie': sessionId,
        'Referer': 'https://ums.lpu.in/lpuums/',
        'Origin': 'https://ums.lpu.in',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      },
      body: payload.toString(),
      redirect: 'manual'
    });

    const setCookieStr = loginRes.headers.get('set-cookie') || '';
    
    if (loginRes.status === 302 || loginRes.status === 301) {
      let finalSessionId = sessionId;
      if (setCookieStr) {
        finalSessionId = setCookieStr.split(';')[0];
      }

      return res.status(200).json({ success: true, token: finalSessionId });
    } else {
      const html = await loginRes.text();
      const alertMatch = html.match(/DisplayAlert\('([^']+)'\)/i);
      
      let errorMessage = 'Login failed. The LPU server rejected the request.';
    if (alertMatch) {
      errorMessage = alertMatch[1];
    } else if (html.includes('Invalid Captcha')) {
      errorMessage = 'Invalid CAPTCHA code.';
    } else if (html.includes('txtotp') || html.includes('OTP')) {
      errorMessage = 'LPU has requested OTP verification. This app does not support OTP yet.';
    } else if (loginRes.status === 500) {
      errorMessage = 'LPU Server Error (500). Please try again later.';
    } else if (loginRes.status === 403) {
      errorMessage = 'Access Forbidden (403). LPU might be blocking this request.';
    }
      
      return res.status(401).json({ success: false, error: errorMessage });
    }

  } catch (err) {
    console.error("Login Proxy error:", err);
    res.status(500).json({ success: false, error: 'Server error during login proxy.' });
  }
}
