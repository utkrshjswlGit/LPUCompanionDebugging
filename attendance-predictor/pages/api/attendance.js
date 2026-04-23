// pages/api/attendance.js
// Step 2: Proxy API route configured for LPU UMS (https://ums.lpu.in)
// Forwards the student's session token as a cookie to the university server.

// ── CONFIG ──────────────────────────────────────────────────────────────────
// LPU UMS Endpoint Base
const UNIVERSITY_BASE_URL =
  process.env.UNIVERSITY_API_BASE || "https://ums.lpu.in/lpuums/StudentDashboard.aspx";

// ── HELPER ───────────────────────────────────────────────────────────────────
async function fetchFromUniversity(endpoint, cookieToken) {
  const url = `${UNIVERSITY_BASE_URL}/${endpoint}`;

  // LPU UMS uses ASP.NET which requires POST requests and generic JSON headers
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cookie": cookieToken.includes("=") ? cookieToken : `ASP.NET_SessionId=${cookieToken}`, // Support raw cookies or just the token
    },
    body: JSON.stringify({}), // WebMethods often require an empty body object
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
    const umsData = await fetchFromUniversity("StudentAttendanceDetail", token);
    
    // Fallback to mock data during local development if token is totally dead
    if (process.env.NODE_ENV === "development" && !umsData) {
      console.log("Using mock data because fetching returned nothing.");
      return res.status(200).json(getMockData());
    }

    let detailMap = {};

    // 2. Parse the LPU HTML string!
    if (typeof umsData === "string") {
      // The LPU backend sends a giant block of HTML. We split it by subject blocks.
      const courses = umsData.split("Course code :");
      
      for (let i = 1; i < courses.length; i++) {
        const block = courses[i];
        
        // Grab the course code (e.g., INT306, PEL130)
        const codeMatch = block.match(/^\s*([A-Za-z0-9_]+)/);
        const subjectCode = codeMatch ? codeMatch[1].trim() : "UNKNOWN";
        if (subjectCode === "UNKNOWN") continue;
        
        if (!detailMap[subjectCode]) {
           detailMap[subjectCode] = {
              subjectCode,
              subjectName: subjectCode,
              held: 0,
              attended: 0,
              uniqueClasses: new Set()
           };
        }
        
        // Find all table rows
        const trMatches = block.match(/<tr[^>]*>([\s\S]*?)<\/tr>/gi) || [];
        
        // Loop over rows (skip the first row which is the <th> header)
        for (let j = 1; j < trMatches.length; j++) {
          const rowHtml = trMatches[j];
          // Find all columns in this row
          const tdMatches = rowHtml.match(/<td[^>]*>([\s\S]*?)<\/td>/gi) || [];
          
          if (tdMatches.length >= 4) {
            // Strip tags to get clean values
            const dateStr = tdMatches[0].replace(/<[^>]*>?/gm, '').trim();
            const timeStr = tdMatches[1].replace(/<[^>]*>?/gm, '').trim();
            const typeStr = tdMatches[2].replace(/<[^>]*>?/gm, '').trim();
            const attLetter = tdMatches[3].replace(/<[^>]*>?/gm, '').trim().toUpperCase();
            
            // Check if Duty leave is hidden elsewhere in the row!
            if (rowHtml.toUpperCase().includes("DUTY") || rowHtml.toUpperCase().includes("LEAVE")) {
               console.log("---- FOUND DUTY LEAVE ROW ----");
               console.log(rowHtml);
               console.log("------------------------------");
            }
            
            // LPU injects UI duplicate tables. Create a unique footprint to ignore exact clones.
            const classFootprint = `${dateStr}-${timeStr}-${typeStr}`;
            
            if (!detailMap[subjectCode].uniqueClasses.has(classFootprint)) {
                detailMap[subjectCode].uniqueClasses.add(classFootprint);
                
                if (attLetter === "P") {
                  detailMap[subjectCode].attended += 1;
                  detailMap[subjectCode].held += 1;
                } else if (attLetter.includes("D") || attLetter.includes("OD") || attLetter.includes("DL")) {
                  // University edge case: Duty leaves are extraordinarily weighted at 1.5 classes 
                  detailMap[subjectCode].attended += 1.5;
                  detailMap[subjectCode].held += 1.5; 
                } else if (attLetter === "A") {
                  detailMap[subjectCode].held += 1;
                }
            }
          }
        }
      }
    }
    
    // Transform processed Map back into the expected Detail array
    const detail = Object.values(detailMap).map(sub => {
       const held = sub.held;
       const attended = sub.attended;
       return {
          subjectCode: sub.subjectCode,
          subjectName: sub.subjectName,
          held,
          attended,
          percentage: held === 0 ? 0 : parseFloat(((attended / held) * 100).toFixed(1))
       };
    });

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

    // Derived strictly from user's custom timetable:
    // (Week 1 = Wed, Thu, Fri) + 2 Full Weeks
    const remainingClasses = {
      "MEC136": 7,  // 1 (W1) + 6 (W2+W3)
      "CSE121": 5,  // 1 (W1) + 4 (W2+W3)
      "PEL130": 10, // 2 (W1) + 8 (W2+W3)
      "PHY110": 7,  // 1 (W1) + 6 (W2+W3)
      "CSE320": 8,  // 2 (W1) + 6 (W2+W3)
      "INT306": 13, // 3 (W1) + 10 (W2+W3)
      "MTH166": 11, // 3 (W1) + 8 (W2+W3)
      "CSE101": 15  // 5 (W1) + 10 (W2+W3)
    };

    return res.status(200).json({ detail, summary, remainingClasses });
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
