import { useMemo, useCallback } from 'react';
import { examStore } from '@/stores/examStore';
import { useToast } from '../../../context/ToastContext';

export interface UseTabulationDataParams {
  tenantId?: string;
  examId?: string;
  departmentId?: string;
  classId?: string;
  sectionId?: string;
  students?: any[];
}

export interface TabulationStats {
  highestMarks: number;
  averageMarks: number;
  averageGpa: number;
}

/**
 * useTabulationData
 * Custom hook to calculate and aggregate master tabulation sheet and statistics.
 */
export default function useTabulationData({
  tenantId = 'default',
  examId = '',
  departmentId = 'ALL',
  classId = '',
  sectionId = 'ALL',
  students = [],
}: UseTabulationDataParams) {
  const { showToast } = useToast();

  const tabulationResult = useMemo<any>(() => {
    if (!examId) {
      return {
        exam: null,
        subjects: [],
        studentsData: [],
        gradingSystem: null,
        totalStudents: 0,
        passedCount: 0,
        failedCount: 0,
        passPercentage: 0,
      };
    }

    return examStore.calculateTabulationMatrix(tenantId, {
      examId,
      departmentId,
      classId,
      sectionId,
      students,
    });
  }, [tenantId, examId, departmentId, classId, sectionId, students]);

  const stats = useMemo<TabulationStats>(() => {
    const data: any[] = tabulationResult.studentsData || [];
    if (data.length === 0) return { highestMarks: 0, averageMarks: 0, averageGpa: 0 };

    let totalMarksSum = 0;
    let totalGpaSum = 0;
    let highest = 0;

    data.forEach((s) => {
      totalMarksSum += s.totalObtained || 0;
      totalGpaSum += s.overallGpa || 0;
      if (s.totalObtained > highest) highest = s.totalObtained;
    });

    return {
      highestMarks: highest,
      averageMarks: Math.round((totalMarksSum / data.length) * 10) / 10,
      averageGpa: Math.round((totalGpaSum / data.length) * 100) / 100,
    };
  }, [tabulationResult.studentsData]);

  const exportToCsv = useCallback(() => {
    const { exam, subjects, studentsData } = tabulationResult;
    if (!studentsData || studentsData.length === 0) {
      showToast('No student data available to export.', 'warning');
      return;
    }

    const headers = [
      'Rank',
      'Roll',
      'Student Name',
      'Section',
      ...subjects.map((s: any) => `${s.subjectName} (${s.fullMarks})`),
      'Total Marks',
      'Percentage (%)',
      'GPA',
      'Grade / Division',
      'Result Status',
    ];

    const rows = studentsData.map((st: any) => [
      st.classRank,
      `"${st.rollNumber}"`,
      `"${st.studentName}"`,
      `"${st.studentSection || 'General'}"`,
      ...st.subjectMarks.map((sm: any) => (sm.isAbsent ? 'ABS' : sm.obtained)),
      st.totalObtained,
      `${st.overallPercentage}%`,
      st.overallGpa,
      `"${st.grade}"`,
      st.isOverallPass ? 'PASSED' : 'FAILED',
    ]);

    const csvContent = [headers.join(','), ...rows.map((r: any[]) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute(
      'download',
      `Tabulation_${exam?.name || 'Exam'}_Class_${classId}_${new Date().toISOString().split('T')[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Tabulation sheet exported as CSV successfully.', 'success');
  }, [tabulationResult, classId, showToast]);

  return {
    ...tabulationResult,
    stats,
    exportToCsv,
  };
}
