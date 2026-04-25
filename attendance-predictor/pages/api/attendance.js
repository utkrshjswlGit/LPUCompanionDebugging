const UNIVERSITY_BASE_URL =
  process.env.UNIVERSITY_API_BASE || "https://ums.lpu.in/lpuums";

async function fetchFromUniversity(endpoint, cookieToken, bodyObj = {}) {
  const url = `${UNIVERSITY_BASE_URL}/${endpoint}`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cookie": cookieToken.includes("=") ? cookieToken : `ASP.NET_SessionId=${cookieToken}`,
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

    const weeklyClasses = {};
    try {
      const timetableData = await fetchFromUniversity("frmMyCurrentTimeTable.aspx/GetTimeTable", token, { TermId: "" });
      if (typeof timetableData === "string") {
        const blocks = timetableData.match(/title=['"][^>]+?['"]\s*class=['"]w-schedule__event-wrapper['"]/gi) || [];
        detail.forEach(d => {
           let count = 0;
           for (const block of blocks) {
             if (block.includes(d.subjectCode)) {
               count++;
             }
           }
           weeklyClasses[d.subjectCode] = count;
        });
      }
    } catch (e) {
      console.error("Timetable fetch error:", e.message);
    }

    return res.status(200).json({ detail, summary, weeklyClasses });
  } catch (err) {
    console.error("Proxy error:", err.message);

    return res.status(502).json({ error: err.message });
  }
}

