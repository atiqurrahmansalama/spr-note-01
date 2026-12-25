import { useState, useMemo, useCallback, useEffect } from 'react';
import useExamData from '../../hooks/useExamData';
import { useTenant } from '../../../../context/TenantContext';
import { useAuth } from '../../../../context/AuthContext';
import {
  AdmitCardStudent,
  AdmitCardRoutineItem,
  DeskSlipItem,
  EligibilityPolicy,
  EligibilityStatus,
  HallAttendanceSheetData,
  HallAttendanceStudentRow,
  HallRoomSpec,
  RoomCapacitySummary,
  SeatAllocationStrategy,
} from '../types';
import {
  DEFAULT_HALL_ROOMS,
  allocateExamSeats,
  appendAdmitPrintAuditLog,
  buildAdmitCardVerificationToken,
  evaluateExamineeEligibility,
  loadEligibilityOverrides,
  loadEligibilityPolicy,
  saveEligibilityPolicy,
  toggleEligibilityOverride,
  type EligibilityOverrideEntry,
} from '../utils';

export function useExamHallLogistics() {
  const { currentTenant, activeTenantId } = useTenant();
  const { user } = useAuth();
  const examData = useExamData() as any;
  const {
    exams = [],
    classes = [],
    sections = [],
    students = [],
    examSubjects = [],
    loading = false,
    refreshExamData,
  } = examData;

  const tenantKey = String(activeTenantId || currentTenant?.id || 'default');
  const actorName = String(user?.name || user?.full_name || user?.email || 'Administrator');

  // Filter selection states (Searchbar-free; global Ctrl+K handles instant search)
  const [selectedExamId, setSelectedExamId] = useState<string>(() => {
    return exams.length > 0 ? String(exams[0].id) : '';
  });
  const [selectedClassId, setSelectedClassId] = useState<string>('ALL');
  const [selectedSectionId, setSelectedSectionId] = useState<string>('ALL');
  const [selectedRoomName, setSelectedRoomName] = useState<string>('ALL');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('ALL');
  const [eligibilityFilter, setEligibilityFilter] = useState<'ALL' | EligibilityStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string | number>>(new Set());

  // Enterprise Phase 2: Allocation Strategy & Seats per Bench
  const [allocationStrategy, setAllocationStrategy] =
    useState<SeatAllocationStrategy>('INTERLEAVED');
  const [seatsPerBench, setSeatsPerBench] = useState<1 | 2 | 3>(2);

  // Tenant-scoped Eligibility Gate policy & overrides
  const [eligibilityPolicy, setEligibilityPolicy] = useState<EligibilityPolicy>(() =>
    loadEligibilityPolicy(tenantKey)
  );
  const [overrides, setOverrides] = useState<Record<string, EligibilityOverrideEntry>>(() =>
    loadEligibilityOverrides(tenantKey)
  );

  // Reset tenant-scoped policy/overrides immediately on tenant switch (Rule 11)
  useEffect(() => {
    setEligibilityPolicy(loadEligibilityPolicy(tenantKey));
    setOverrides(loadEligibilityOverrides(tenantKey));
    setSelectedStudentIds(new Set());
  }, [tenantKey]);

  const updateEligibilityPolicy = useCallback(
    (next: EligibilityPolicy) => {
      setEligibilityPolicy(next);
      saveEligibilityPolicy(tenantKey, next);
    },
    [tenantKey]
  );

  // Current Active Exam object
  const activeExam = useMemo(() => {
    if (!selectedExamId || selectedExamId === 'ALL') return exams[0] || null;
    return exams.find((e: any) => String(e.id) === String(selectedExamId)) || exams[0] || null;
  }, [exams, selectedExamId]);

  const handleToggleOverride = useCallback(
    (studentId: string | number) => {
      const targetExamId = activeExam?.id || selectedExamId || '0';
      const next = toggleEligibilityOverride(tenantKey, targetExamId, studentId, actorName);
      setOverrides(next);
    },
    [tenantKey, activeExam?.id, selectedExamId, actorName]
  );

  const recordAdmitCardPrint = useCallback(
    (count: number, mode: 'ORIGINAL' | 'DUPLICATE' | 'REISSUE' = 'ORIGINAL') => {
      if (count <= 0) return;
      appendAdmitPrintAuditLog(tenantKey, {
        examId: activeExam?.id || selectedExamId || '0',
        count,
        mode,
        printedBy: actorName,
      });
    },
    [tenantKey, activeExam?.id, selectedExamId, actorName]
  );

  // Current Active Institution details
  const institutionDetails = useMemo(() => {
    return {
      name: currentTenant?.name || 'TaleemOS Academic Institution',
      address: currentTenant?.address || 'Main Campus',
      logo: currentTenant?.logo || '',
      sessionYear: activeExam?.academic_year || activeExam?.session_year || '2026-2027',
      controllerSignature: '/assets/signatures/controller_signature.png',
      principalSignature: '/assets/signatures/principal_signature.png',
    };
  }, [currentTenant, activeExam]);

  // Configured Hall Rooms (defaults with realistic bench capacity)
  const roomSpecs: HallRoomSpec[] = useMemo(() => DEFAULT_HALL_ROOMS, []);
  const availableRooms = useMemo(() => roomSpecs.map((r) => r.name), [roomSpecs]);

  // Base filtered student roster (class + section + optional search)
  const filteredStudents = useMemo(() => {
    let list = Array.isArray(students) ? students : [];

    if (selectedClassId && selectedClassId !== 'ALL') {
      list = list.filter((s: any) => {
        const cId =
          s.student_class_id ||
          s.student_class ||
          s.class_id ||
          (typeof s.class === 'object' ? s.class?.id : s.class);
        return String(cId) === String(selectedClassId);
      });
    }

    if (selectedSectionId && selectedSectionId !== 'ALL') {
      list = list.filter((s: any) => {
        const secId = s.section_id || s.section;
        return String(secId) === String(selectedSectionId);
      });
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((s: any) => {
        const name = (s.name || s.name_en || s.name_bn || '').toLowerCase();
        const roll = String(s.roll_number || s.roll || '');
        const uniq = String(s.uniq_id || s.student_id || '').toLowerCase();
        return name.includes(q) || roll.includes(q) || uniq.includes(q);
      });
    }

    return [...list].sort((a: any, b: any) => {
      const rA = parseInt(String(a.roll_number || a.roll || '9999'), 10);
      const rB = parseInt(String(b.roll_number || b.roll || '9999'), 10);
      return (isNaN(rA) ? 9999 : rA) - (isNaN(rB) ? 9999 : rB);
    });
  }, [students, selectedClassId, selectedSectionId, searchQuery]);

  // Admit Card list with Eligibility Gate & signed QR verification token
  const allAdmitCardList: AdmitCardStudent[] = useMemo(() => {
    if (!activeExam) return [];

    const defaultCodeOfConduct = [
      'Students must enter the examination hall at least 15 minutes before the exam commences.',
      'Mobile phones, programmable calculators, smart watches, and unauthorized materials are strictly prohibited.',
      'This Admit Card and official Student ID Card must be prominently placed on the desk throughout the examination.',
      'Any attempt of adopting unfair means or misconduct will lead to immediate cancellation of the exam.',
    ];

    return filteredStudents.map((s: any, idx: number) => {
      const cName = s.class_name || s.student_class_name || 'General Class';
      const cId = s.student_class_id || s.student_class || s.class_id || '1';
      const secName = s.section_name || 'Main';
      const uniqId = s.uniq_id || `STD-${1000 + idx}`;

      const routines: AdmitCardRoutineItem[] = [
        {
          id: '1',
          subjectName: 'Quran & Tajweed',
          subjectCode: 'ISL-101',
          examDate: '2026-10-10',
          dayOfWeek: 'Saturday',
          startTime: '09:00 AM',
          endTime: '12:00 PM',
          roomNumber: availableRooms[Math.floor(idx / 30) % availableRooms.length] || 'Room 101',
          fullMarks: 100,
        },
        {
          id: '2',
          subjectName: 'Hadith & Usul al-Hadith',
          subjectCode: 'ISL-102',
          examDate: '2026-10-12',
          dayOfWeek: 'Monday',
          startTime: '09:00 AM',
          endTime: '12:00 PM',
          roomNumber: availableRooms[Math.floor(idx / 30) % availableRooms.length] || 'Room 101',
          fullMarks: 100,
        },
        {
          id: '3',
          subjectName: 'Arabic Language & Literature',
          subjectCode: 'ARB-201',
          examDate: '2026-10-14',
          dayOfWeek: 'Wednesday',
          startTime: '09:00 AM',
          endTime: '12:00 PM',
          roomNumber: availableRooms[Math.floor(idx / 30) % availableRooms.length] || 'Room 101',
          fullMarks: 100,
        },
        {
          id: '4',
          subjectName: 'Islamic Jurisprudence (Fiqh)',
          subjectCode: 'ISL-202',
          examDate: '2026-10-17',
          dayOfWeek: 'Saturday',
          startTime: '09:00 AM',
          endTime: '12:00 PM',
          roomNumber: availableRooms[Math.floor(idx / 30) % availableRooms.length] || 'Room 101',
          fullMarks: 100,
        },
      ];

      const eligibility = evaluateExamineeEligibility(s, activeExam.id, eligibilityPolicy, overrides);
      const verificationToken = buildAdmitCardVerificationToken(
        tenantKey,
        activeExam.id,
        uniqId,
        institutionDetails.sessionYear
      );

      return {
        id: s.id,
        rollNumber: s.roll_number || s.roll || idx + 1,
        uniqId,
        name: s.name || s.name_en || `Student ${idx + 1}`,
        nameBn: s.name_bn,
        className: cName,
        classId: cId,
        sectionName: secName,
        sectionId: s.section_id || s.section,
        groupName: s.group_name || 'General',
        photoUrl: s.photo || s.avatar_url || s.photo_url,
        gender: s.gender || 'MALE',
        fatherName: s.father_name || s.guardian_name || 'Guardian',
        sessionYear: institutionDetails.sessionYear,
        examTitle: activeExam.title || activeExam.name || 'Annual Examination 2026',
        examId: activeExam.id,
        roomNumber: availableRooms[Math.floor(idx / 30) % availableRooms.length] || 'Room 101',
        routine: routines,
        codeOfConduct: defaultCodeOfConduct,
        verificationToken,
        eligibility,
      };
    });
  }, [
    filteredStudents,
    activeExam,
    institutionDetails,
    availableRooms,
    eligibilityPolicy,
    overrides,
    tenantKey,
  ]);

  // Eligibility KPI Counts
  const eligibilityStats = useMemo(() => {
    let eligible = 0;
    let withheld = 0;
    let overrideCount = 0;
    allAdmitCardList.forEach((c) => {
      if (c.eligibility?.status === 'WITHHELD') withheld += 1;
      else if (c.eligibility?.status === 'OVERRIDE') overrideCount += 1;
      else eligible += 1;
    });
    return { eligible, withheld, overrideCount, ready: eligible + overrideCount };
  }, [allAdmitCardList]);

  // Filtered admit cards based on Eligibility Gate filter
  const admitCardList = useMemo(() => {
    if (eligibilityFilter === 'ALL') return allAdmitCardList;
    return allAdmitCardList.filter((c) => c.eligibility?.status === eligibilityFilter);
  }, [allAdmitCardList, eligibilityFilter]);

  // Smart Anti-Cheating Seat Allocation & Room Capacity Summary
  const seatAllocationResult = useMemo<{
    slips: DeskSlipItem[];
    roomSummaries: RoomCapacitySummary[];
    overflowCount: number;
  }>(() => {
    return allocateExamSeats({
      students: filteredStudents,
      rooms: roomSpecs,
      strategy: allocationStrategy,
      seatsPerBench,
      examTitle: activeExam?.title || activeExam?.name || 'Annual Examination 2026',
      sessionYear: institutionDetails.sessionYear,
      selectedRoomName,
      seedKey: `${tenantKey}-${activeExam?.id || '0'}-${allocationStrategy}`,
    });
  }, [
    filteredStudents,
    roomSpecs,
    allocationStrategy,
    seatsPerBench,
    activeExam,
    institutionDetails.sessionYear,
    selectedRoomName,
    tenantKey,
  ]);

  const totalCapacity = useMemo(
    () => seatAllocationResult.roomSummaries.reduce((sum, r) => sum + r.capacity, 0),
    [seatAllocationResult.roomSummaries]
  );

  // Hall Attendance Sheet Data
  const hallAttendanceData: HallAttendanceSheetData = useMemo(() => {
    const studentRows: HallAttendanceStudentRow[] = filteredStudents.map((s: any, idx: number) => ({
      sl: idx + 1,
      studentId: s.id,
      rollNumber: s.roll_number || s.roll || idx + 1,
      uniqId: s.uniq_id || `STD-${1000 + idx}`,
      name: s.name || s.name_en || `Student ${idx + 1}`,
      className: s.class_name || s.student_class_name || 'Class',
      sectionName: s.section_name || 'Main',
      scriptSerialNo: '',
      extraScriptCount: 0,
      status: 'PRESENT',
      remarks: '',
    }));

    return {
      examId: activeExam?.id || '1',
      examTitle: activeExam?.title || activeExam?.name || 'Annual Examination 2026',
      sessionYear: institutionDetails.sessionYear,
      subjectName:
        selectedSubjectId !== 'ALL' ? selectedSubjectId : 'Quran & Tajweed (Comprehensive)',
      subjectCode: 'ISL-101',
      paper: '1st Paper',
      examDate: '2026-10-10',
      startTime: '09:00 AM',
      endTime: '12:00 PM',
      roomName: selectedRoomName !== 'ALL' ? selectedRoomName : 'Room 101 (Main Hall)',
      roomCapacity: 40,
      invigilatorName: 'Dr. Maulana Abdul Karim',
      institutionName: institutionDetails.name,
      institutionLogo: institutionDetails.logo,
      institutionAddress: institutionDetails.address,
      students: studentRows,
    };
  }, [filteredStudents, activeExam, selectedSubjectId, selectedRoomName, institutionDetails]);

  // Multi-selection handlers
  const handleToggleSelectStudent = useCallback((id: string | number) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleSelectAll = useCallback(() => {
    if (selectedStudentIds.size === admitCardList.length && admitCardList.length > 0) {
      setSelectedStudentIds(new Set());
    } else {
      setSelectedStudentIds(new Set(admitCardList.map((s) => s.id)));
    }
  }, [selectedStudentIds.size, admitCardList]);

  return {
    exams,
    classes,
    sections,
    examSubjects,
    availableRooms,
    selectedExamId,
    setSelectedExamId,
    selectedClassId,
    setSelectedClassId,
    selectedSectionId,
    setSelectedSectionId,
    selectedRoomName,
    setSelectedRoomName,
    selectedSubjectId,
    setSelectedSubjectId,
    eligibilityFilter,
    setEligibilityFilter,
    eligibilityPolicy,
    updateEligibilityPolicy,
    handleToggleOverride,
    recordAdmitCardPrint,
    allocationStrategy,
    setAllocationStrategy,
    seatsPerBench,
    setSeatsPerBench,
    roomSummaries: seatAllocationResult.roomSummaries,
    overflowCount: seatAllocationResult.overflowCount,
    totalCapacity,
    eligibilityStats,
    searchQuery,
    setSearchQuery,
    selectedStudentIds,
    handleToggleSelectStudent,
    handleSelectAll,
    activeExam,
    institutionDetails,
    filteredStudents,
    admitCardList,
    deskSlipsList: seatAllocationResult.slips,
    hallAttendanceData,
    loading,
    refreshExamData,
  };
}
