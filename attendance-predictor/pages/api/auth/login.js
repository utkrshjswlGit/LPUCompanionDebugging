export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { username, password, twoCaptchaKey } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Registration number and password are required.' });
  }

  const apiKey = process.env.TWOCAPTCHA_API_KEY || twoCaptchaKey;

  if (!apiKey) {
    return res.status(400).json({ 
      error: '2Captcha API Key is missing. Please set TWOCAPTCHA_API_KEY in your .env file or enter it in the form.' 
    });
  }

  const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

  try {

    console.log("UMS Login: Fetching initial page state...");
    const startRes = await fetch('https://ums.lpu.in/lpuums/', {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });

    if (!startRes.ok) {
      throw new Error(`Failed to contact UMS portal. Status: ${startRes.status}`);
    }

    const html = await startRes.text();
    const setCookies = startRes.headers.getSetCookie ? startRes.headers.getSetCookie() : [startRes.headers.get('set-cookie')].filter(Boolean);
    const sessionCookie = setCookies.map(c => c.split(';')[0]).join('; ');

    if (!sessionCookie) {
      throw new Error('Could not establish a session with the university server.');
    }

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

    const allInputs = html.match(/<input[^>]+>/gi) || [];
    let pwdFieldName = 'TxtpwdAutoId_8767';
    let btnFieldName = 'iBtnLogins150203125';

    for (const input of allInputs) {
      if (input.toLowerCase().includes('type="password"')) {
        const nameMatch = input.match(/name="([^"]+)"/i);
        if (nameMatch) pwdFieldName = nameMatch[1];
      }
      if (input.toLowerCase().includes('type="submit"') && input.toLowerCase().includes('value="login"')) {
        const nameMatch = input.match(/name="([^"]+)"/i);
        if (nameMatch) btnFieldName = nameMatch[1];
      }
    }

    const ddlRegex = /<select[^>]+name="DropDownList1"[^>]*>[\s\S]*?<option[^>]+selected="selected"[^>]*value="([^"]+)"/i;
    const ddlMatch = html.match(ddlRegex);
    const ddlValue = ddlMatch ? ddlMatch[1] : '1';

    console.log("UMS Login: Extracted state params. Site contains Turnstile. Requesting 2Captcha solve...");


    const solverRes = await fetch('https://2captcha.com/in.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        key: apiKey,
        method: 'turnstile',
        sitekey: '0x4AAAAAABqizXa69CuLKKuQ',
        pageurl: 'https://ums.lpu.in/lpuums/',
        json: '1'
      }).toString()
    });

    const solverJson = await solverRes.json();
    if (solverJson.status !== 1) {
      throw new Error(`2Captcha task submission failed: ${solverJson.request || JSON.stringify(solverJson)}`);
    }

    const taskId = solverJson.request;
    console.log(`UMS Login: 2Captcha task submitted successfully. Task ID: ${taskId}. Polling for resolution...`);


    let turnstileToken = null;
    const maxPollAttempts = 20;
    
    for (let attempt = 1; attempt <= maxPollAttempts; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      console.log(`UMS Login: Polling attempt ${attempt}/${maxPollAttempts}...`);
      const resPoll = await fetch(`https://2captcha.com/res.php?key=${apiKey}&action=get&id=${taskId}&json=1`);
      const pollJson = await resPoll.json();

      if (pollJson.status === 1) {
        turnstileToken = pollJson.request;
        console.log("UMS Login: 2Captcha solved the Turnstile CAPTCHA successfully!");
        break;
      } else if (pollJson.request === 'CAPCHA_NOT_READY') {
        continue;
      } else {
        throw new Error(`2Captcha solver error: ${pollJson.request}`);
      }
    }

    if (!turnstileToken) {
      throw new Error('2Captcha solving timed out (60 seconds limit reached). Please try again.');
    }


    console.log("UMS Login: Submitting credentials and Turnstile token to university server...");
    const payload = new URLSearchParams();
    payload.append('__VIEWSTATE', extractInput('__VIEWSTATE'));
    payload.append('__VIEWSTATEGENERATOR', extractInput('__VIEWSTATEGENERATOR'));
    payload.append('__EVENTVALIDATION', extractInput('__EVENTVALIDATION'));
    payload.append('__SCROLLPOSITIONX', extractInput('__SCROLLPOSITIONX') || '0');
    payload.append('__SCROLLPOSITIONY', extractInput('__SCROLLPOSITIONY') || '0');
    payload.append('DropDownList1', ddlValue);
    payload.append('txtU', username);
    payload.append(pwdFieldName, password);
    payload.append('cf-turnstile-response', turnstileToken);
    payload.append(btnFieldName, 'Login');

    const loginRes = await fetch('https://ums.lpu.in/lpuums/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Cookie': sessionCookie,
        'Referer': 'https://ums.lpu.in/lpuums/',
        'Origin': 'https://ums.lpu.in',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'User-Agent': USER_AGENT
      },
      body: payload.toString(),
      redirect: 'manual'
    });

    const setCookieStr = loginRes.headers.get('set-cookie') || '';
    

    if (loginRes.status === 302 || loginRes.status === 301) {
      let finalSessionId = sessionCookie;
      if (setCookieStr) {
        finalSessionId = setCookieStr.split(';')[0];
      }
      console.log("UMS Login: Authentication successful! Returning session token.");
      return res.status(200).json({ success: true, token: finalSessionId });
    } else {
      const responseHtml = await loginRes.text();
      const alertMatch = responseHtml.match(/DisplayAlert\('([^']+)'\)/i);
      
      let errorMessage = 'Login failed. The university server rejected the credentials.';
      if (alertMatch) {
        errorMessage = alertMatch[1];
      } else if (responseHtml.includes('Invalid username or password')) {
        errorMessage = 'Invalid username or password.';
      } else if (responseHtml.includes('Please complete the verification')) {
        errorMessage = 'Cloudflare verification failed. Please try again.';
      }

      console.warn(`UMS Login: Authentication failed: ${errorMessage}`);
      return res.status(401).json({ success: false, error: errorMessage });
    }

  } catch (err) {
    console.error("UMS Login API Proxy error:", err.message);
    res.status(500).json({ success: false, error: err.message || 'Server error during login proxy.' });
  }
}
