export async function scrapeDashboardData(page) {
  const UMS_BASE = "https://ums.lpu.in/lpuums";

const rawData = await page.evaluate(async (baseUrl) => {

      async function post(endpoint, body = {}) {
        try {
          const r = await fetch(`${baseUrl}/${endpoint}`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              "X-Requested-With": "XMLHttpRequest",
              Referer: `${baseUrl}/StudentDashboard.aspx`,
              Origin: "https://ums.lpu.in",
            },
            body: JSON.stringify(body),
          });
          if (!r.ok) return null;

          const json = await r.json();
          if (json.d === undefined) return json;

          if (typeof json.d === "string") {
            try { return JSON.parse(json.d); } catch (_) { return json.d; }
          }
          return json.d;
        } catch (err) {
          return null;
        }
      }

      const [attendanceSummary, basicInfo] = await Promise.all([
        post("StudentDashboard.aspx/StudentAttendanceSummary"),
        post("StudentDashboard.aspx/GetStudentBasicInformation"),
      ]);

      const msPerWeek = 7 * 24 * 60 * 60 * 1000;
      let timetableHtml = null;
      let timetableFoundOnWeek = -1;

      for (let weeksBack = 0; weeksBack <= 4; weeksBack++) {
        const d = new Date(Date.now() - weeksBack * msPerWeek);
        const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        const raw = await post("frmMyCurrentTimeTable.aspx/GetTimeTable", {
          TermId: "",
          date: dateStr,
        });
        const html = typeof raw === "string" ? raw : "";
        if (html.includes("w-schedule__event-wrapper")) {
          timetableHtml = html;
          timetableFoundOnWeek = weeksBack;
          break;
        }
      }

      return {
        attendanceSummary,
        basicInfo,
        timetableHtml,
      };
    }, UMS_BASE);

    let detail = [];
    const umsData = rawData.attendanceSummary;

    if (typeof umsData === "string") {
      const trMatches = umsData.split("<tr");

      for (let i = 1; i < trMatches.length; i++) {
        const rowHtml = trMatches[i];
        if (rowHtml.includes("Aggregate Attendance")) continue;

        const tdMatches = rowHtml.match(/<td[^>]*>([\s\S]*?)<\/td>/gi) || [];
        if (tdMatches.length < 3) continue;

        // Strip all HTML tags from each cell to get plain text values.
        const cells = tdMatches.map((td) => td.replace(/<[^>]*>?/gm, "").trim());

        // ── 1. Identify Subject via CODE:Name colon pattern ──────────────────
        // Supports codes with hyphens and spaces (e.g. "CSE-101", "INT 201").
        const codeMatch = cells[0].match(/^([A-Za-z0-9_\- ]+?)\s*:\s*(.*)$/);
        if (!codeMatch) continue;

        const subjectCode = codeMatch[1].trim();
        const subjectName = codeMatch[2].trim() || subjectCode;

        // ── 2. Percentage = last cell (UMS always renders it final) ──────────
        const umsPercent = parseFloat(cells[cells.length - 1]) || 0;

        // ── 3. Held = maximum integer value in the row ───────────────────────
        // Exclude the first (subject) and last (percentage) cells; gather all
        // remaining non-negative integers.
        const midIntegers = cells
          .slice(1, -1)
          .map((c) => parseInt(c, 10))
          .filter((n) => !isNaN(n) && n >= 0);

        if (midIntegers.length === 0) continue;

        // Sort descending: [0] = held (max), [1] = rawAttended (second-max).
        const sorted = [...midIntegers].sort((a, b) => b - a);
        const held        = sorted[0];
        const rawAttended = sorted.length > 1 ? sorted[1] : 0;

        // ── 4. Derive attended from UMS % and mathematically derive DL ───────
        // attended = what UMS counted (rawAttended + duty leaves).
        const attended = held === 0
          ? 0
          : Math.min(held, Math.round((umsPercent / 100) * held));

        // dl = classes UMS credited beyond physically attended ones.
        const dl = Math.max(0, attended - rawAttended);

        detail.push({
          subjectCode,
          subjectName,
          dl,
          rawAttended,
          held,
          attended,
          percentage: held === 0 ? 0 : parseFloat(((attended / held) * 100).toFixed(1)),
        });
      }
    }

    const totalClassesHeld      = detail.reduce((acc, d) => acc + d.held, 0);
    const totalClassesAttended  = detail.reduce((acc, d) => acc + d.attended, 0);
    const overallAttendance     = totalClassesHeld === 0
      ? 0
      : Math.round((totalClassesAttended / totalClassesHeld) * 100);

    let studentName    = "";
    let regNo          = "";
    let program        = "";
    let currentCgpa    = null;
    let currentSemester = null;

    let info = null;
    const basicInfoData = rawData.basicInfo;
    if (Array.isArray(basicInfoData) && basicInfoData.length > 0)         info = basicInfoData[0];
    else if (typeof basicInfoData === "object" && basicInfoData !== null) info = basicInfoData;
    else if (typeof basicInfoData === "string") {
      try {
        const parsed = JSON.parse(basicInfoData);
        info = Array.isArray(parsed) ? parsed[0] : parsed;
      } catch (_) {}
    }

    if (info) {
      studentName = info.StudentName || info.Name || info.name || "";
      regNo       = info.Registrationnumber || info.RegistrationNumber || info.RegistrationNo || info.RegNo || info.regNo || info.RollNo || "";
      program     = info.Program || info.ProgramName || info.programme || "";

      const rawCgpa = info.CGPA ?? info.cgpa ?? info.CumulativeCGPA ?? info.Cgpa ?? info.TotalCGPA ?? info.cGPA ?? info.GPA ?? null;
      const rawSem  = info.CurrentSemester ?? info.Semester ?? info.SemesterNo ?? info.SemNo ?? info.semNo ?? info.SEM ?? info.CurrentSem ?? null;
      if (rawCgpa !== null && rawCgpa !== "") currentCgpa     = parseFloat(rawCgpa);
      if (rawSem  !== null && rawSem  !== "") currentSemester = parseInt(rawSem, 10);

      if (currentSemester === null) {

        const rawBatchYear = info.BatchYear ?? info.batchYear ?? info.batch_year ?? null;
        let batchYear = null;

        if (rawBatchYear !== null && rawBatchYear !== "") {
          const byStr = String(rawBatchYear).trim();

          const fourDigit = byStr.match(/(\d{4})/);
          if (fourDigit) {
            batchYear = parseInt(fourDigit[1], 10);
          } else {

            const twoDigit = byStr.match(/^(\d{2})$/);
            if (twoDigit) batchYear = 2000 + parseInt(twoDigit[1], 10);
          }
        }

        if (!batchYear && info.AdmissionSession) {
          const m = String(info.AdmissionSession).match(/(\d{4})/);
          if (m) batchYear = parseInt(m[1], 10);
        }

        if (!batchYear && info.Section) {
          const m = String(info.Section).match(/[A-Z](\d{2})[A-Z]/i);
          if (m) batchYear = 2000 + parseInt(m[1], 10);
        }

        if (!batchYear) {
          const regNoVal = String(info.Registrationnumber || info.RegistrationNumber || "");
          const numReg   = regNoVal.replace(/\D/g, "");
          if (numReg.length >= 5) {
            const candidate = parseInt(numReg.slice(3, 5), 10) + 2000;
            if (candidate >= 2015 && candidate <= new Date().getFullYear()) batchYear = candidate;
          }
        }

        if (batchYear && batchYear >= 2015 && batchYear <= new Date().getFullYear()) {
          const now = new Date();
          const yearsElapsed = now.getFullYear() - batchYear;
          currentSemester = Math.max(1, now.getMonth() >= 7 ? yearsElapsed * 2 + 1 : yearsElapsed * 2);
        }
      }
    }


    const dailySchedule = {};
    const timetableHtml = rawData.timetableHtml;

    if (timetableHtml) {

      if (currentSemester === null) {
        const termPatterns = [
          /[Tt]erm\s*(?:Id|ID|No|no)?\s*[=:]\s*"?(\d+)"?/,
          /[Ss]emester\s*[=:No]*\s*"?(\d+)"?/,
          /"[Tt]erm[Ii]d"\s*:\s*(\d+)/,
          /TermId=(\d+)/,
          /termid=(\d+)/i,
          /[Ss]em(?:ester)?\s*(?:No\.?|Number|#)?\s*:?\s*(\d+)/,
          /CurrentTerm\s*=\s*(\d+)/i,
          /value="(\d+)"[^>]*selected/i,
        ];
        for (const pattern of termPatterns) {
          const m = timetableHtml.match(pattern);
          if (m) {
            const candidate = parseInt(m[1], 10);
            if (candidate >= 1 && candidate <= 12) { currentSemester = candidate; break; }
          }
        }
      }

      const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
      const allTimetableCodes = new Set();

      for (const m of timetableHtml.matchAll(
        /openPopup\s*\(\s*"[^"]*"\s*,\s*"[^"]*"\s*,\s*"[^"]*"\s*,\s*"[^"]*"\s*,\s*"([A-Za-z0-9._-]+)"/g
      )) allTimetableCodes.add(m[1]);

      for (const m of timetableHtml.matchAll(/\bC:([A-Za-z0-9._-]+)/g))
        allTimetableCodes.add(m[1]);

      const enrolledCodes = new Set(detail.map((d) => d.subjectCode));
      for (const code of allTimetableCodes) {
        if (!enrolledCodes.has(code)) {
          detail.push({
            subjectCode: code, subjectName: code,
            dl: 0, rawAttended: 0, held: 0, attended: 0, percentage: 0,
            fromTimetableOnly: true,
          });
          enrolledCodes.add(code);
        }
      }

      detail.forEach((d) => {
        dailySchedule[d.subjectCode] = { mon: 0, tue: 0, wed: 0, thu: 0, fri: 0, sat: 0, sun: 0 };
      });

      for (const dayKey of DAY_KEYS) {
        const sectionRegex = new RegExp(
          `<section[^>]+id=['"]w-schedule-${dayKey}['"][^>]*>([\\s\\S]*?)</section>`,
          "i"
        );
        const sectionMatch = timetableHtml.match(sectionRegex);
        if (!sectionMatch) continue;

        const sectionHtml = sectionMatch[1];
        const parts = sectionHtml.split("w-schedule__event-wrapper");

        for (let i = 1; i < parts.length; i++) {
          const combined = parts[i - 1].slice(-400) + parts[i].slice(0, 800);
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

          if (!code) {
            
            for (const enrolled of enrolledCodes) {
              const regex = new RegExp(`\\b${enrolled}\\b`, 'i');
              if (regex.test(combined)) {
                code = enrolled;
                break;
              }
            }
          }

          if (code && enrolledCodes.has(code)) dailySchedule[code][dayKey]++;
        }
      }
    }

    const summary = {
      studentName,
      regNo,
      program,
      overallAttendance,
      totalClassesHeld,
      totalClassesAttended,
    };

    const cgpaInfo = {
      currentCgpa:     currentCgpa     !== null && !isNaN(currentCgpa)     ? currentCgpa     : null,
      currentSemester: currentSemester !== null && !isNaN(currentSemester) ? currentSemester : null,
      totalSemesters: 8,
    };

    return { detail, summary, dailySchedule, cgpaInfo };
}