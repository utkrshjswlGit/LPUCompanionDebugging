const UNIVERSITY_BASE_URL =
  process.env.UNIVERSITY_API_BASE || "https://ums.lpu.in/lpuums";

async function fetchFromUniversity(endpoint, cookieToken, bodyObj = {}) {
  const url = `${UNIVERSITY_BASE_URL}/${endpoint}`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cookie": cookieToken.includes("=") ? cookieToken : `ASP.NET_SessionId=${cookieToken}`,
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Referer": "https://ums.lpu.in/lpuums/StudentDashboard.aspx",
      "Origin": "https://ums.lpu.in",
      "X-Requested-With": "XMLHttpRequest"
    },
    body: JSON.stringify(bodyObj),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`University API error [${res.status}]: ${err}`);
  }

  const rawJson = await res.json();
  
  let data = rawJson.d;
  
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch (e) {
    }
  }
  
  return data;
}

async function fetchDashboardHTML(cookieToken) {
  const url = `${UNIVERSITY_BASE_URL}/StudentDashboard.aspx`;
  const res = await fetch(url, {
    method: "GET",
    headers: {
      "Cookie": cookieToken.includes("=") ? cookieToken : `ASP.NET_SessionId=${cookieToken}`,
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Referer": "https://ums.lpu.in/lpuums/StudentDashboard.aspx"
    },
  });
  if (!res.ok) {
    throw new Error(`Dashboard GET error [${res.status}]`);
  }
  return await res.text();
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const token =
    req.query.token ||
    (req.headers.authorization || "").replace("Bearer ", "");

  if (!token) {
    return res.status(401).json({ error: "No session token provided" });
  }

  try {
    const umsData = await fetchFromUniversity("StudentDashboard.aspx/StudentAttendanceSummary", token);
    
    if (!umsData) {
      return res.status(401).json({ error: "Session expired or invalid token" });
    }

    let detail = [];

    if (typeof umsData === "string") {
      const trMatches = umsData.split("<tr");
      
      for (let i = 1; i < trMatches.length; i++) {
        const rowHtml = trMatches[i];
        if (rowHtml.includes("Aggregate Attendance")) continue;

        const tdMatches = rowHtml.match(/<td[^>]*>([\s\S]*?)<\/td>/gi) || [];
        
        if (tdMatches.length >= 6) {
          const subjectRaw = tdMatches[0].replace(/<[^>]*>?/gm, '').trim();
          
          const codeMatch = subjectRaw.match(/^([A-Za-z0-9_]+):(.*)/);
          if (!codeMatch) continue;
          
          const subjectCode = codeMatch[1].trim();
          const subjectName = codeMatch[2].trim() || subjectCode;
          
          const dlStr = tdMatches[2].replace(/<[^>]*>?/gm, '').trim();
          const heldStr = tdMatches[3].replace(/<[^>]*>?/gm, '').trim();
          const attendedStr = tdMatches[4].replace(/<[^>]*>?/gm, '').trim();

          const dl = parseInt(dlStr, 10) || 0;
          const held = parseInt(heldStr, 10) || 0;
          const rawAttended = parseInt(attendedStr, 10) || 0;
          
          const attended = rawAttended + dl;
          
          detail.push({
            subjectCode,
            subjectName,
            dl,
            rawAttended,
            held,
            attended,
            percentage: held === 0 ? 0 : parseFloat(((attended / held) * 100).toFixed(1))
          });
        }
      }
    }

    detail.forEach(d => {
      console.log(`${d.subjectCode}: Attended: ${d.attended}, Held: ${d.held} -> ${d.percentage}%`);
    });

    const totalClassesHeld = detail.reduce((acc, d) => acc + d.held, 0);
    const totalClassesAttended = detail.reduce((acc, d) => acc + d.attended, 0);
    const overallAttendance = totalClassesHeld === 0 ? 0 : Math.round((totalClassesAttended / totalClassesHeld) * 100);

    let studentName = "";
    let regNo = "";
    let program = "";
    let rawBasicInfo = null;

    try {
      const basicInfo = await fetchFromUniversity("StudentDashboard.aspx/GetStudentBasicInformation", token);
      rawBasicInfo = basicInfo;
      
      let info = null;
      if (Array.isArray(basicInfo) && basicInfo.length > 0) info = basicInfo[0];
      else if (typeof basicInfo === 'object' && basicInfo !== null) info = basicInfo;

      if (info) {
        studentName = info.StudentName || info.Name || info.name || "";
        regNo = info.Registrationnumber || info.RegistrationNumber || info.RegistrationNo || info.RegNo || info.regNo || info.RollNo || "";
        program = info.Program || info.ProgramName || info.programme || "";
      }
    } catch (e) {
      console.error("Basic info fetch error:", e.message);
    }

    const summary = {
      studentName,
      regNo,
      program,
      overallAttendance,
      totalClassesHeld,
      totalClassesAttended,
      rawBasicInfo
    };


    const dailySchedule = {};
    try {
      const msPerWeek = 7 * 24 * 60 * 60 * 1000;
      let timetableHtml = null;

      // Try current week first, then up to 4 weeks back
      for (let weeksBack = 0; weeksBack <= 4; weeksBack++) {
        const d = new Date(Date.now() - weeksBack * msPerWeek);
        const dateStr = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
        const raw = await fetchFromUniversity("frmMyCurrentTimeTable.aspx/GetTimeTable", token, { TermId: "", date: dateStr });
        if (typeof raw === "string" && raw.includes("w-schedule__event-wrapper")) {
          timetableHtml = raw;
          break;
        }
      }

      if (timetableHtml) {
        const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

        // Step 1: Extract ALL unique subject codes from the entire timetable HTML
        // using the most reliable source — openPopup's 5th argument
        const allTimetableCodes = new Set();
        const allOnclickMatches = timetableHtml.matchAll(
          /openPopup\s*\(\s*"[^"]*"\s*,\s*"[^"]*"\s*,\s*"[^"]*"\s*,\s*"[^"]*"\s*,\s*"([A-Za-z0-9._-]+)"/g
        );
        for (const m of allOnclickMatches) allTimetableCodes.add(m[1]);

        // Fallback: also pick up C:CODE pattern for any missed slots
        const allCCodeMatches = timetableHtml.matchAll(/\bC:([A-Za-z0-9._-]+)/g);
        for (const m of allCCodeMatches) allTimetableCodes.add(m[1]);

        // Step 2: Auto-inject any subjects found in timetable but absent from attendance API
        // (e.g. a course with 0 classes held so far — UMS omits it from the summary)
        const enrolledCodes = new Set(detail.map(d => d.subjectCode));
        for (const code of allTimetableCodes) {
          if (!enrolledCodes.has(code)) {
            console.log(`[Auto-inject] ${code} found in timetable but missing from attendance — adding with 0/0`);
            detail.push({
              subjectCode: code,
              subjectName: code,
              dl: 0,
              rawAttended: 0,
              held: 0,
              attended: 0,
              percentage: 0,
              fromTimetableOnly: true
            });
            enrolledCodes.add(code);
          }
        }

        // Step 3: Initialize daily schedule for all subjects (including auto-injected ones)
        detail.forEach(d => {
          dailySchedule[d.subjectCode] = { mon:0, tue:0, wed:0, thu:0, fri:0, sat:0, sun:0 };
        });

        // Step 4: Count classes per subject per day
        for (const dayKey of DAY_KEYS) {
          const sectionRegex = new RegExp(`<section[^>]+id=['"]w-schedule-${dayKey}['"][^>]*>([\\s\\S]*?)</section>`, "i");
          const sectionMatch = timetableHtml.match(sectionRegex);
          if (!sectionMatch) continue;
          const sectionHtml = sectionMatch[1];

          const parts = sectionHtml.split("w-schedule__event-wrapper");
          for (let i = 1; i < parts.length; i++) {
            const prevChunk = parts[i - 1].slice(-400);
            const currChunk = parts[i].slice(0, 800);
            const combined = prevChunk + currChunk;

            if (/Makeup\s*Class/i.test(combined)) continue;

            let code = null;

            const onclickMatch = combined.match(
              /openPopup\s*\(\s*"[^"]*"\s*,\s*"[^"]*"\s*,\s*"[^"]*"\s*,\s*"[^"]*"\s*,\s*"([A-Za-z0-9._-]+)"/
            );
            if (onclickMatch) code = onclickMatch[1];

            if (!code) {
              const cCodeMatch = combined.match(/\bC:([A-Za-z0-9._-]+)/);
              if (cCodeMatch) code = cCodeMatch[1];
            }

            if (code && enrolledCodes.has(code)) {
              dailySchedule[code][dayKey]++;
            }
          }
        }

        for (const dayKey of ["mon","tue","wed","thu","fri","sat","sun"]) {
          const daySummary = detail.map(d => `${d.subjectCode}:${dailySchedule[d.subjectCode]?.[dayKey]??0}`).join(", ");
          console.log(`[Timetable ${dayKey}]: ${daySummary}`);
        }
      }
    } catch (e) {
      console.error("Timetable fetch error:", e.message);
    }

    return res.status(200).json({ detail, summary, dailySchedule });
  } catch (err) {
    console.error("Proxy error:", err.message);
    return res.status(502).json({ error: err.message });
  }
}

