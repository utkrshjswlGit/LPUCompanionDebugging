import { useState, useEffect, useMemo } from 'react';
import styles from '../styles/Home.module.css';

const GRADES = {
  'O': 10,
  'A+': 9,
  'A': 8,
  'B+': 7,
  'B': 6,
  'C': 5,
  'D': 4,
  'E': 0, // Sometimes used for Fail/Reappear
  'F': 0
};

export default function CgpaCalculator() {
  const [semesters, setSemesters] = useState([{ id: 1, subjects: [{ id: Date.now(), credits: 4, grade: 'O' }] }]);

  // Load from localStorage on mount
  useEffect(() => {
    const savedData = localStorage.getItem('lpu_cgpa_data');
    if (savedData) {
      try {
        setSemesters(JSON.parse(savedData));
      } catch (e) {
        console.error("Failed to parse saved CGPA data");
      }
    }
  }, []);

  // Save to localStorage on change
  useEffect(() => {
    localStorage.setItem('lpu_cgpa_data', JSON.stringify(semesters));
  }, [semesters]);

  const addSemester = () => {
    setSemesters([...semesters, { id: semesters.length + 1, subjects: [{ id: Date.now(), credits: 4, grade: 'O' }] }]);
  };

  const removeSemester = (semIndex) => {
    setSemesters(semesters.filter((_, i) => i !== semIndex));
  };

  const addSubject = (semIndex) => {
    const newSemesters = [...semesters];
    newSemesters[semIndex].subjects.push({ id: Date.now(), credits: 3, grade: 'A' });
    setSemesters(newSemesters);
  };

  const removeSubject = (semIndex, subId) => {
    const newSemesters = [...semesters];
    newSemesters[semIndex].subjects = newSemesters[semIndex].subjects.filter(s => s.id !== subId);
    setSemesters(newSemesters);
  };

  const updateSubject = (semIndex, subId, field, value) => {
    const newSemesters = [...semesters];
    const subject = newSemesters[semIndex].subjects.find(s => s.id === subId);
    if (subject) {
      if (field === 'credits') {
        subject[field] = value === '' ? '' : Number(value);
      } else {
        subject[field] = value;
      }
    }
    setSemesters(newSemesters);
  };

  // Calculate SGPA per semester and overall CGPA
  const calculations = useMemo(() => {
    let totalCredits = 0;
    let totalPoints = 0;

    const sgpas = semesters.map(sem => {
      let semCredits = 0;
      let semPoints = 0;

      sem.subjects.forEach(sub => {
        const p = GRADES[sub.grade] || 0;
        const c = Number(sub.credits) || 0;
        semCredits += c;
        semPoints += (c * p);
      });

      totalCredits += semCredits;
      totalPoints += semPoints;

      return semCredits > 0 ? (semPoints / semCredits).toFixed(2) : '0.00';
    });

    const cgpa = totalCredits > 0 ? (totalPoints / totalCredits).toFixed(2) : '0.00';

    return { sgpas, cgpa, totalCredits };
  }, [semesters]);

  return (
    <div className={styles.cgpaContainer}>
      <div className={styles.cgpaHeaderCard}>
        <div style={{ textAlign: 'center' }}>
          <h2 style={{ fontSize: '16px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '1px', margin: '0 0 8px 0' }}>Overall CGPA</h2>
          <div style={{ fontSize: '48px', fontWeight: '900', background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            {calculations.cgpa}
          </div>
          <p style={{ margin: '8px 0 0 0', color: '#718096', fontSize: '13px', fontWeight: '600' }}>Total Credits: {calculations.totalCredits}</p>
        </div>
      </div>

      <div className={styles.semestersList}>
        {semesters.map((sem, semIndex) => (
          <div key={sem.id} className={styles.semesterCard}>
            <div className={styles.semesterHeader}>
              <h3 style={{ margin: 0, fontSize: '16px', color: '#2d3748' }}>Semester {semIndex + 1}</h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{ fontWeight: 'bold', color: '#4a5568', background: '#edf2f7', padding: '4px 10px', borderRadius: '20px', fontSize: '13px' }}>
                  SGPA: {calculations.sgpas[semIndex]}
                </span>
                {semesters.length > 1 && (
                  <button onClick={() => removeSemester(semIndex)} className={styles.deleteBtn} title="Remove Semester">
                    ✕
                  </button>
                )}
              </div>
            </div>

            <div className={styles.subjectsContainer}>
              <div className={styles.subjectRowHeader}>
                <div style={{ flex: 1 }}>Subject (Optional)</div>
                <div style={{ width: '80px', textAlign: 'center' }}>Credits</div>
                <div style={{ width: '100px', textAlign: 'center' }}>Grade</div>
                <div style={{ width: '32px' }}></div>
              </div>
              
              {sem.subjects.map((sub, i) => (
                <div key={sub.id} className={styles.subjectRow}>
                  <div style={{ flex: 1 }}>
                    <input 
                      type="text" 
                      placeholder={`Subject ${i + 1}`} 
                      className={styles.subjectInput}
                    />
                  </div>
                  <div style={{ width: '80px' }}>
                    <input 
                      type="number" 
                      min="0" 
                      max="10"
                      value={sub.credits}
                      onChange={(e) => updateSubject(semIndex, sub.id, 'credits', e.target.value)}
                      className={styles.creditsInput}
                    />
                  </div>
                  <div style={{ width: '100px' }}>
                    <select 
                      value={sub.grade}
                      onChange={(e) => updateSubject(semIndex, sub.id, 'grade', e.target.value)}
                      className={styles.gradeSelect}
                    >
                      {Object.keys(GRADES).map(g => <option key={g} value={g}>{g}</option>)}
                    </select>
                  </div>
                  <div style={{ width: '32px', display: 'flex', justifyContent: 'flex-end' }}>
                    {sem.subjects.length > 1 && (
                      <button onClick={() => removeSubject(semIndex, sub.id)} className={styles.deleteSubBtn} title="Remove Subject">
                        −
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <button onClick={() => addSubject(semIndex)} className={styles.addBtn} style={{ marginTop: '16px' }}>
              + Add Subject
            </button>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', marginTop: '24px', marginBottom: '40px' }}>
        <button onClick={addSemester} className={styles.addSemBtn}>
          + Add Another Semester
        </button>
      </div>
    </div>
  );
}
