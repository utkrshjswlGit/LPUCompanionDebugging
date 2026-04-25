// pages/api/attendance.js
// Step 2: Proxy API route configured for LPU UMS (https://ums.lpu.in)
// Forwards the student's session token as a cookie to the university server.

// ── CONFIG ──────────────────────────────────────────────────────────────────
// LPU UMS Endpoint Base
const UNIVERSITY_BASE_URL =
  process.env.UNIVERSITY_API_BASE || "https://ums.lpu.in/lpuums";

// ── HELPER ───────────────────────────────────────────────────────────────────
async function fetchFromUniversity(endpoint, cookieToken, bodyObj = {}) {
  const url = `${UNIVERSITY_BASE_URL}/${endpoint}`;

  // LPU UMS uses ASP.NET which requires POST requests and generic JSON headers
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cookie": cookieToken.includes("=") ? cookieToken : `ASP.NET_SessionId=${cookieToken}`, // Support raw cookies or just the token
    },
    body: JSON.stringify(bodyObj), // WebMethods often require an empty body object
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`University API error [${res.status}]: ${err}`);
  }

  const rawJson = await res.json();
  
  // ASP.NET WebMethods usually wrap the response in a "d" object
  let data = rawJson.d;
  
  // Sometimes it's stringified JSON inside "d", so we parse it if needed
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch (e) {
      // Not JSON, ignore
    }
  }
  
  return data;
}

// ── HANDLER ──────────────────────────────────────────────────────────────────
export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Webview will pass the token in the query or header
  const token =
    req.query.token ||
    (req.headers.authorization || "").replace("Bearer ", "");

  if (!token) {
    return res.status(401).json({ error: "No session token provided" });
  }

  try {
    // 1. Fetch the LPU HTML payload
    const umsData = await fetchFromUniversity("StudentDashboard.aspx/StudentAttendanceSummary", token);
    
    // Fallback to mock data during local development if token is totally dead
    if (process.env.NODE_ENV === "development" && !umsData) {
      console.log("Using mock data because fetching returned nothing.");
      return res.status(200).json(getMockData());
    }

    let detail = [];

    // 2. Parse the LPU HTML summary string!
    if (typeof umsData === "string") {
      // Find all table rows
      const trMatches = umsData.split("<tr");
      
      for (let i = 1; i < trMatches.length; i++) {
        const rowHtml = trMatches[i];
        // Skip aggregate row
        if (rowHtml.includes("Aggregate Attendance")) continue;

        const tdMatches = rowHtml.match(/<td[^>]*>([\s\S]*?)<\/td>/gi) || [];
        
        if (tdMatches.length >= 6) {
          // Strip tags to get clean values
          const subjectRaw = tdMatches[0].replace(/<[^>]*>?/gm, '').trim();
          
          // Grab the course code and name (e.g., INT306:DATABASE MANAGEMENT SYSTEMS)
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
          
          // Official university math: Attended + DLs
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

    console.log("-----------------------------------------");
    console.log("DIAGNOSTIC - EXACT ATTENDANCE MATRICES:");
    detail.forEach(d => {
      console.log(`${d.subjectCode}: Attended: ${d.attended}, Held: ${d.held} -> ${d.percentage}%`);
    });
    console.log("-----------------------------------------");

    // Calculate dynamic summary
    const totalClassesHeld = detail.reduce((acc, d) => acc + d.held, 0);
    const totalClassesAttended = detail.reduce((acc, d) => acc + d.attended, 0);
    const overallAttendance = totalClassesHeld === 0 ? 0 : Math.round((totalClassesAttended / totalClassesHeld) * 100);

    const summary = {
      studentName: "LPU Student",
      regNo: "LPU User",
      semester: 0,
      overallAttendance,
      totalClassesHeld,
      totalClassesAttended,
    };

    // Fetch the timetable to get weekly class counts dynamically
    const weeklyClasses = {};
    try {
      // Pass TermId: "" to fetch the current active term's timetable
      const timetableData = await fetchFromUniversity("frmMyCurrentTimeTable.aspx/GetTimeTable", token, { TermId: "" });
      if (typeof timetableData === "string") {
        // Extract all event wrapper blocks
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

    if (process.env.NODE_ENV === "development") {
      return res.status(200).json(getMockData());
    }

    return res.status(502).json({ error: err.message });
  }
}

// ── MOCK DATA (dev only) ──────────────────────────────────────────────────────
function getMockData() {
  return {
    summary: {
      studentName: "Rahul Sharma",
      regNo: "12305678",
      semester: 5,
      overallAttendance: 74,
      totalClassesHeld: 120,
      totalClassesAttended: 89,
    },
    detail: [
      {
        subjectCode: "CSE301",
        subjectName: "Data Structures",
        held: 30,
        attended: 26,
        percentage: 87,
      },
      {
        subjectCode: "CSE302",
        subjectName: "Computer Networks",
        held: 28,
        attended: 21,
        percentage: 75,
      },
    ],
    remainingClasses: {
      CSE301: 10,
      CSE302: 12,
    },
  };
}
