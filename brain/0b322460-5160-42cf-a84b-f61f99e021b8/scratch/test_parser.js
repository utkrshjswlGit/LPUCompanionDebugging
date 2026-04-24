const umsData = `<tr><td>CSE101:COMPUTER PROGRAMMING</td><td>Apr 23, 2026</td><td>2</td><td>60</td><td>46</td><td>80</td><tr><tr><td>CSE121:ORIENTATION TO COMPUTING-II</td><td>Apr 23, 2026</td><td>1</td><td>24</td><td>16</td><td>71</td><tr><tr><td>CSE320:SOFTWARE ENGINEERING</td><td>Apr 23, 2026</td><td>1</td><td>32</td><td>23</td><td>75</td><tr><tr><td>INT306:DATABASE MANAGEMENT SYSTEMS</td><td>Apr 23, 2026</td><td>1</td><td>61</td><td>42</td><td>70</td><tr><tr><td>MEC136:ENGINEERING DRAWING WITH AUTOCAD</td><td>Apr 23, 2026</td><td>0</td><td>33</td><td>26</td><td>79</td><tr><tr><td>MTH166:DIFFERENTIAL EQUATIONS AND VECTOR CALCULUS</td><td>Apr 23, 2026</td><td>3</td><td>49</td><td>32</td><td>71</td><tr><tr><td>PEL130:ADVANCED COMMUNICATION SKILLS-I</td><td>Apr 24, 2026</td><td>4</td><td>50</td><td>35</td><td>78</td><tr><tr><td>PHY110:ENGINEERING PHYSICS</td><td>Apr 23, 2026</td><td>1</td><td>35</td><td>24</td><td>71</td><tr><tr><td><b style='font-size:15px;'>* Aggregate Attendance</b></td><td width='50px' style='text-align:left;'></td><td width='50px' style='text-align:left;'><b>13</b></td><td width='50px' style='text-align:left;'><b>344</b></td><td width='50px' style='text-align:left;'><b>244</b></td><td width='50px' style='text-align:left;'><b>75</b></td></tr>`;

let detail = [];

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
      held,
      rawAttended,
      attended,
      percentage: held === 0 ? 0 : parseFloat(((attended / held) * 100).toFixed(1))
    });
  }
}

console.log(JSON.stringify(detail, null, 2));
