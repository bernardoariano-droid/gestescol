import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Search,
  Plus,
  Trash2,
  CheckCircle2,
  RotateCcw,
  FileSpreadsheet,
  FileDown,
  Printer,
  Lock,
  X,
  Minus,
  Eye
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AbsenceRecord, Class, SchoolSettings, Student, SystemUser, TeacherAssignment, AngolanEducationSubsystem } from './types';
import { ANGOLA_EDUCATION_SUBSYSTEMS, ANGOLA_INSIGNIA_URL, ANGOLA_INSIGNIA_FALLBACK, inferClassSubsystem } from './constants';

type AttendanceTab = 'diario' | 'historico' | 'resumo';
type TrimesterPeriod = '1º Trimestre' | '2º Trimestre' | '3º Trimestre';

interface AttendanceViewProps {
  classes: Class[];
  students: Student[];
  absences: AbsenceRecord[];
  onSaveAbsence: (record: AbsenceRecord) => void;
  onDeleteAbsence: (id: string) => void;
  schoolSettings: SchoolSettings;
  schoolSubsystems?: AngolanEducationSubsystem[];
  currentUser: SystemUser | null;
  portalTeacher?: { id: string; name: string; assignments: TeacherAssignment[]; schoolId?: string } | null;
  showToast?: (message: string, type: 'success' | 'error' | 'info' | 'warning') => void;
}

const GENERAL_SUBJECT = 'Geral (Dia Completo)';
const TRIMESTERS: TrimesterPeriod[] = ['1º Trimestre', '2º Trimestre', '3º Trimestre'];
const JUSTIFICATION_PRESETS = [
  'Atestado médico / Consulta',
  'Motivo de doença comunicado pelo encarregado',
  'Motivo familiar justificado',
  'Representação ou actividade escolar',
  'Problema de transporte / força maior',
  'Outro motivo'
];

const LEVEL_ORDER = [
  'Iniciação',
  '1ª Classe',
  '2ª Classe',
  '3ª Classe',
  '4ª Classe',
  '5ª Classe',
  '6ª Classe',
  '7ª Classe',
  '8ª Classe',
  '9ª Classe',
  '10ª Classe',
  '11ª Classe',
  '12ª Classe',
  '13ª Classe',
  'Etapa 1',
  'Etapa 2',
  'Etapa 3',
  'Módulo 1',
  'Módulo 2',
  'Módulo 3',
  'EJA'
];

function sortLevels(a: string, b: string): number {
  const ia = LEVEL_ORDER.findIndex((l) => l.toLowerCase() === a.trim().toLowerCase());
  const ib = LEVEL_ORDER.findIndex((l) => l.toLowerCase() === b.trim().toLowerCase());
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  return a.localeCompare(b, 'pt', { numeric: true });
}

function getSubjectsByLevel(level: string, course?: string): string[] {
  if (level.match(/^[1-4]ª Classe/)) {
    return [
      'Língua Portuguesa',
      'Matemática',
      'Estudo do Meio',
      'Educação Física',
      'Educação Moral e Cívica',
      'Educação Manual e Plástica'
    ];
  }
  if (level.match(/^[5-6]ª Classe/)) {
    return [
      'Língua Portuguesa',
      'Matemática',
      'Ciências da Natureza',
      'História',
      'Geografia',
      'Educação Física',
      'Educação Moral e Cívica',
      'Educação Visual e Plástica',
      'Educação Musical'
    ];
  }
  if (level.match(/^[7-9]ª Classe/)) {
    return [
      'Língua Portuguesa',
      'Inglês',
      'Matemática',
      'Biologia',
      'Física',
      'Química',
      'Geografia',
      'História',
      'Educação Moral e Cívica',
      'Educação Física',
      'Educação Visual e Plástica',
      'Educação Laboral'
    ];
  }
  if (level.match(/^(10ª|11ª|12ª) Classe/)) {
    const commonCore = [
      'Língua Portuguesa',
      'Língua Estrangeira (Inglês)',
      'Informática',
      'Educação Física',
      'Filosofia',
      'Matemática'
    ];
    if (course === 'Ciências Físicas e Biológicas') {
      return [...commonCore, 'Física', 'Química', 'Biologia', 'Geologia'];
    }
    if (course === 'Ciências Jurídicas e Económicas') {
      return [...commonCore, 'Introdução ao Direito', 'Economia', 'Geografia', 'História'];
    }
    if (course === 'Ciências Sociais') {
      return [...commonCore, 'Psicologia', 'Sociologia', 'Geografia', 'História'];
    }
    return [
      ...commonCore,
      'Física',
      'Química',
      'Biologia',
      'Geologia',
      'História',
      'Geografia',
      'Psicologia',
      'Economia',
      'Introdução ao Direito'
    ];
  }
  if (level === 'Iniciação' || level.toLowerCase().includes('inicia')) {
    return [
      'Língua Portuguesa',
      'Matemática',
      'Estudo do Meio',
      'Expressão Motora',
      'Expressão Plástica',
      'Expressão Musical'
    ];
  }
  if (level === 'EJA' || level.includes('Etapa') || level.includes('Módulo') || level.includes('Modulo')) {
    return [
      'Língua Portuguesa',
      'Matemática',
      'Ciências da Natureza',
      'História',
      'Geografia',
      'Educação Moral e Cívica'
    ];
  }
  return ['Língua Portuguesa', 'Matemática', 'Ciências'];
}

function getSubjectsForClass(cls?: Class): string[] {
  if (!cls) return [];
  if (cls.subjects && cls.subjects.length > 0) return cls.subjects;
  return getSubjectsByLevel(cls.level, cls.course);
}

function isPrimaryLevel(level: string = ''): boolean {
  return (
    level.match(/^[1-6]ª Classe/) !== null ||
    level.toLowerCase().includes('inicia') ||
    level.includes('Etapa') ||
    level.includes('Módulo') ||
    level.includes('Modulo') ||
    level.includes('EJA')
  );
}

function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftDateISO(iso: string, deltaDays: number): string {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return getTodayISO();
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  dt.setDate(dt.getDate() + deltaDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDatePT(iso: string): string {
  if (!iso) return '—';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatDateLongPT(iso: string): string {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return iso;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString('pt-PT', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });
}

function getImageFormat(dataUrl: string | null): 'PNG' | 'JPEG' | 'WEBP' {
  if (!dataUrl) return 'PNG';
  if (dataUrl.includes('image/jpeg') || dataUrl.includes('image/jpg')) return 'JPEG';
  if (dataUrl.includes('image/webp')) return 'WEBP';
  return 'PNG';
}

function loadInsigniaDataUrl(customLogo?: string): Promise<string | null> {
  if (customLogo) return Promise.resolve(customLogo);
  try {
    const saved = localStorage.getItem('edugest_school_settings');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.logoBase64) return Promise.resolve(parsed.logoBase64);
    }
  } catch {
    // ignore storage error
  }
  const loadSrc = (src: string): Promise<string | null> =>
    new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = src;
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || img.width || 240;
          canvas.height = img.naturalHeight || img.height || 240;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            resolve(canvas.toDataURL('image/png'));
          } else {
            resolve(null);
          }
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
    });

  return loadSrc(ANGOLA_INSIGNIA_URL).then((res) => res || loadSrc(ANGOLA_INSIGNIA_FALLBACK));
}

export function AttendanceView({
  classes,
  students,
  absences,
  onSaveAbsence,
  onDeleteAbsence,
  schoolSettings,
  schoolSubsystems,
  currentUser,
  portalTeacher = null,
  showToast
}: AttendanceViewProps) {
  // STRICT RBAC: Only Professor (or TeacherPortalView context) can register, justify, or delete absences.
  // Administrador, Super-Administrador, Secretário, etc. have READ-ONLY access.
  const canEdit = Boolean(portalTeacher) || currentUser?.role === 'Professor';
  const actorName = portalTeacher?.name || currentUser?.name || 'Professor';
  const actorId = portalTeacher?.id || currentUser?.id;

  const [activeTab, setActiveTab] = useState<AttendanceTab>('diario');
  const [subsystemFilter, setSubsystemFilter] = useState<string>('Todos');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayISO());
  const [selectedPeriod, setSelectedPeriod] = useState<TrimesterPeriod>('1º Trimestre');
  const [dailySearch, setDailySearch] = useState('');

  // History filters
  const [historyClassFilter, setHistoryClassFilter] = useState<string>('Todas');
  const [historySubjectFilter, setHistorySubjectFilter] = useState<string>('Todas');
  const [historyPeriodFilter, setHistoryPeriodFilter] = useState<string>('Todos');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<string>('Todas');
  const [historyMonthFilter, setHistoryMonthFilter] = useState<string>('');
  const [historySearch, setHistorySearch] = useState<string>('');

  // Summary filters
  const [summaryClassFilter, setSummaryClassFilter] = useState<string>('Todas');
  const [summaryPeriodFilter, setSummaryPeriodFilter] = useState<string>('Todos');
  const [summaryMonthFilter, setSummaryMonthFilter] = useState<string>('');
  const [summarySearch, setSummarySearch] = useState<string>('');

  // Modals (for professors)
  const [justifyingRecord, setJustifyingRecord] = useState<AbsenceRecord | null>(null);
  const [justifyPreset, setJustifyPreset] = useState<string>(JUSTIFICATION_PRESETS[0]);
  const [justifyDetails, setJustifyDetails] = useState<string>('');

  const [deletingRecord, setDeletingRecord] = useState<AbsenceRecord | null>(null);

  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickAddStudentId, setQuickAddStudentId] = useState('');
  const [quickAddClassId, setQuickAddClassId] = useState('');
  const [quickAddSubject, setQuickAddSubject] = useState('');
  const [quickAddDate, setQuickAddDate] = useState(() => getTodayISO());
  const [quickAddPeriod, setQuickAddPeriod] = useState<TrimesterPeriod>('1º Trimestre');
  const [quickAddLessons, setQuickAddLessons] = useState<number>(1);
  const [quickAddNotes, setQuickAddNotes] = useState<string>('');

  // Student detail modal (available in summary tab for both roles)
  const [detailStudentId, setDetailStudentId] = useState<string | null>(null);

  // Scoped classes (Professors only see their assigned classes; Admins see all school classes)
  const scopedClasses = useMemo(() => {
    let base = classes;
    if (portalTeacher) {
      const ids = new Set(portalTeacher.assignments.map((a) => a.classId));
      base = classes.filter((c) => ids.has(c.id));
    } else if (currentUser?.role === 'Professor') {
      const assignedIds = new Set<string>(currentUser.assignedClassIds || []);
      (currentUser.assignments || []).forEach((a) => assignedIds.add(a.classId));
      base = assignedIds.size > 0 ? classes.filter((c) => assignedIds.has(c.id)) : [];
    }
    return [...base].sort((a, b) => {
      const lv = sortLevels(a.level, b.level);
      if (lv !== 0) return lv;
      return a.name.localeCompare(b.name, 'pt', { numeric: true });
    });
  }, [classes, currentUser, portalTeacher]);

  const availableSubsystems = useMemo(() => {
    const set = new Set<AngolanEducationSubsystem>(schoolSubsystems || []);
    scopedClasses.forEach((c) => set.add(inferClassSubsystem(c)));
    return ANGOLA_EDUCATION_SUBSYSTEMS.filter((m) => set.size === 0 || set.has(m.id));
  }, [schoolSubsystems, scopedClasses]);

  const subsystemFilteredClasses = useMemo(() => {
    if (subsystemFilter === 'Todos') return scopedClasses;
    return scopedClasses.filter((c) => inferClassSubsystem(c) === subsystemFilter);
  }, [scopedClasses, subsystemFilter]);

  const classMap = useMemo(() => {
    const map = new Map<string, Class>();
    scopedClasses.forEach((c) => map.set(c.id, c));
    return map;
  }, [scopedClasses]);

  const studentMap = useMemo(() => {
    const map = new Map<string, Student>();
    students.forEach((s) => map.set(s.id, s));
    return map;
  }, [students]);

  const [selectedClassId, setSelectedClassId] = useState<string>(() => scopedClasses[0]?.id || '');

  useEffect(() => {
    if (subsystemFilteredClasses.length > 0 && !subsystemFilteredClasses.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(subsystemFilteredClasses[0].id);
    } else if (subsystemFilteredClasses.length === 0 && selectedClassId !== '') {
      setSelectedClassId('');
    }
  }, [subsystemFilteredClasses, selectedClassId]);

  const selectedClass = useMemo(
    () => scopedClasses.find((c) => c.id === selectedClassId),
    [scopedClasses, selectedClassId]
  );

  // Helper to get allowed subjects for a class respecting professor assignments
  const getAllowedSubjectsForClass = useMemo(() => {
    return (cls?: Class): string[] => {
      if (!cls) return [];
      const allSubs = getSubjectsForClass(cls);
      const assignments = portalTeacher?.assignments || currentUser?.assignments || [];

      if (canEdit) {
        const classAssigned = assignments
          .filter((a) => a.classId === cls.id)
          .map((a) => a.subject)
          .filter(Boolean);
        if (classAssigned.length > 0) {
          const unique = Array.from(new Set(classAssigned));
          return isPrimaryLevel(cls.level) ? [GENERAL_SUBJECT, ...unique] : unique;
        }
        if (currentUser?.assignedSubjects && currentUser.assignedSubjects.length > 0) {
          const filtered = allSubs.filter((s) => currentUser.assignedSubjects?.includes(s));
          if (filtered.length > 0) {
            return isPrimaryLevel(cls.level) ? [GENERAL_SUBJECT, ...filtered] : filtered;
          }
        }
      }
      return [GENERAL_SUBJECT, ...allSubs];
    };
  }, [canEdit, portalTeacher, currentUser]);

  const dailySubjects = useMemo(
    () => getAllowedSubjectsForClass(selectedClass),
    [getAllowedSubjectsForClass, selectedClass]
  );

  const [selectedSubject, setSelectedSubject] = useState<string>('');

  useEffect(() => {
    if (dailySubjects.length > 0 && !dailySubjects.includes(selectedSubject)) {
      setSelectedSubject(dailySubjects[0]);
    } else if (dailySubjects.length === 0 && selectedSubject !== '') {
      setSelectedSubject('');
    }
  }, [dailySubjects, selectedSubject]);

  // Scoped absences (professors only see absences in their assigned classes/subjects)
  const scopedAbsences = useMemo(() => {
    const allowedClassIds = new Set(scopedClasses.map((c) => c.id));
    return absences.filter((a) => {
      if (!allowedClassIds.has(a.classId)) return false;
      if (canEdit) {
        const cls = classMap.get(a.classId);
        const allowedSubs = getAllowedSubjectsForClass(cls);
        if (allowedSubs.length > 0 && !allowedSubs.includes(a.subject)) {
          // Still show if created by this exact teacher
          if (actorId && a.teacherId === actorId) return true;
          return false;
        }
      }
      return true;
    });
  }, [absences, scopedClasses, canEdit, classMap, getAllowedSubjectsForClass, actorId]);

  // Daily roll call students
  const dailyStudents = useMemo(() => {
    if (!selectedClassId) return [];
    const q = dailySearch.trim().toLowerCase();
    return students
      .filter((s) => s.classId === selectedClassId)
      .filter((s) => !q || s.name.toLowerCase().includes(q) || (s.bi || '').toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt'));
  }, [students, selectedClassId, dailySearch]);

  // Fast lookup map for selected date + class + subject
  const dailyAbsenceMap = useMemo(() => {
    const map = new Map<string, AbsenceRecord>();
    for (let i = 0; i < scopedAbsences.length; i++) {
      const a = scopedAbsences[i];
      if (a.classId === selectedClassId && a.date === selectedDate && a.subject === selectedSubject) {
        map.set(a.studentId, a);
      }
    }
    return map;
  }, [scopedAbsences, selectedClassId, selectedDate, selectedSubject]);

  // Cumulative absences count per student in selected period (for quick context in roll call)
  const studentPeriodTotals = useMemo(() => {
    const map = new Map<string, { inj: number; just: number; lessons: number }>();
    for (let i = 0; i < scopedAbsences.length; i++) {
      const a = scopedAbsences[i];
      if (a.period !== selectedPeriod) continue;
      const cur = map.get(a.studentId) || { inj: 0, just: 0, lessons: 0 };
      if (a.status === 'Justificada') cur.just += a.lessonsCount;
      else cur.inj += a.lessonsCount;
      cur.lessons += a.lessonsCount;
      map.set(a.studentId, cur);
    }
    return map;
  }, [scopedAbsences, selectedPeriod]);

  // Daily counters (over all students of selected class, independent of search box)
  const dailyStats = useMemo(() => {
    const allClassStudents = students.filter((s) => s.classId === selectedClassId);
    const activeStudents = allClassStudents.filter(
      (s) => s.enrollmentStatus !== 'Desistente' && s.enrollmentStatus !== 'Transferido'
    );
    let injCount = 0;
    let justCount = 0;
    let totalLessons = 0;
    dailyAbsenceMap.forEach((rec) => {
      if (rec.status === 'Justificada') justCount++;
      else injCount++;
      totalLessons += rec.lessonsCount;
    });
    const presentes = Math.max(0, activeStudents.length - injCount - justCount);
    return {
      totalActivos: activeStudents.length,
      presentes,
      injustificadas: injCount,
      justificadas: justCount,
      totalFaltasDia: injCount + justCount,
      totalTempos: totalLessons
    };
  }, [students, selectedClassId, dailyAbsenceMap]);

  // Guarded professor actions
  const handleMarkAbsent = (student: Student) => {
    if (!canEdit) {
      showToast?.('Acesso de leitura: apenas professores podem registar faltas.', 'error');
      return;
    }
    if (!selectedClassId || !selectedSubject) return;
    if (dailyAbsenceMap.has(student.id)) return;

    const record: AbsenceRecord = {
      id: `abs_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      studentId: student.id,
      classId: selectedClassId,
      subject: selectedSubject,
      date: selectedDate,
      period: selectedPeriod,
      lessonsCount: 1,
      status: 'Injustificada',
      teacherId: actorId,
      teacherName: actorName,
      schoolId: selectedClass?.schoolId || student.schoolId || portalTeacher?.schoolId || currentUser?.schoolId,
      createdAt: new Date().toISOString()
    };
    onSaveAbsence(record);
  };

  const handleAdjustLessons = (rec: AbsenceRecord, delta: number) => {
    if (!canEdit) {
      showToast?.('Acesso de leitura: apenas professores podem alterar faltas.', 'error');
      return;
    }
    const next = Math.min(8, Math.max(1, rec.lessonsCount + delta));
    if (next === rec.lessonsCount) return;
    onSaveAbsence({
      ...rec,
      lessonsCount: next,
      updatedAt: new Date().toISOString()
    });
  };

  const openJustifyModal = (rec: AbsenceRecord) => {
    if (!canEdit) {
      showToast?.('Acesso de leitura: apenas professores podem justificar faltas.', 'error');
      return;
    }
    setJustifyingRecord(rec);
    const existing = rec.justificationReason || '';
    const matchedPreset = JUSTIFICATION_PRESETS.find((p) => existing.startsWith(p));
    if (matchedPreset) {
      setJustifyPreset(matchedPreset);
      const rest = existing.slice(matchedPreset.length).replace(/^\s*[-—:]\s*/, '');
      setJustifyDetails(rest);
    } else if (existing) {
      setJustifyPreset('Outro motivo');
      setJustifyDetails(existing);
    } else {
      setJustifyPreset(JUSTIFICATION_PRESETS[0]);
      setJustifyDetails('');
    }
  };

  const handleConfirmJustify = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !justifyingRecord) return;
    const trimmedDetails = justifyDetails.trim();
    const reason =
      justifyPreset === 'Outro motivo'
        ? trimmedDetails || 'Outro motivo'
        : trimmedDetails
        ? `${justifyPreset} — ${trimmedDetails}`
        : justifyPreset;

    onSaveAbsence({
      ...justifyingRecord,
      status: 'Justificada',
      justificationReason: reason,
      justifiedAt: new Date().toISOString(),
      justifiedBy: actorName,
      updatedAt: new Date().toISOString()
    });
    setJustifyingRecord(null);
    setJustifyDetails('');
    showToast?.('Falta justificada com sucesso.', 'success');
  };

  const handleRevertJustify = (rec: AbsenceRecord) => {
    if (!canEdit) {
      showToast?.('Acesso de leitura: apenas professores podem alterar justificações.', 'error');
      return;
    }
    onSaveAbsence({
      ...rec,
      status: 'Injustificada',
      justificationReason: undefined,
      justifiedAt: undefined,
      justifiedBy: undefined,
      updatedAt: new Date().toISOString()
    });
    showToast?.('Justificação removida (falta marcada como injustificada).', 'info');
  };

  const handleConfirmDelete = () => {
    if (!canEdit || !deletingRecord) return;
    onDeleteAbsence(deletingRecord.id);
    setDeletingRecord(null);
  };

  const openQuickAdd = () => {
    if (!canEdit) return;
    const defaultClass = selectedClassId || scopedClasses[0]?.id || '';
    const cls = classMap.get(defaultClass);
    const subs = getAllowedSubjectsForClass(cls);
    setQuickAddClassId(defaultClass);
    setQuickAddSubject(subs[0] || GENERAL_SUBJECT);
    setQuickAddStudentId('');
    setQuickAddDate(selectedDate || getTodayISO());
    setQuickAddPeriod(selectedPeriod);
    setQuickAddLessons(1);
    setQuickAddNotes('');
    setIsQuickAddOpen(true);
  };

  const quickAddSubjects = useMemo(
    () => getAllowedSubjectsForClass(classMap.get(quickAddClassId)),
    [getAllowedSubjectsForClass, classMap, quickAddClassId]
  );

  const quickAddStudents = useMemo(
    () =>
      students
        .filter(
          (s) =>
            s.classId === quickAddClassId &&
            s.enrollmentStatus !== 'Desistente' &&
            s.enrollmentStatus !== 'Transferido'
        )
        .sort((a, b) => a.name.localeCompare(b.name, 'pt')),
    [students, quickAddClassId]
  );

  const handleConfirmQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !quickAddStudentId || !quickAddClassId || !quickAddSubject) return;
    const cls = classMap.get(quickAddClassId);
    const st = studentMap.get(quickAddStudentId);
    if (!st) return;

    const existing = scopedAbsences.find(
      (a) =>
        a.studentId === quickAddStudentId &&
        a.classId === quickAddClassId &&
        a.date === quickAddDate &&
        a.subject === quickAddSubject
    );

    if (existing) {
      onSaveAbsence({
        ...existing,
        lessonsCount: Math.min(8, existing.lessonsCount + quickAddLessons),
        notes: quickAddNotes.trim() || existing.notes,
        updatedAt: new Date().toISOString()
      });
      showToast?.(`Falta actualizada para ${st.name} (+${quickAddLessons} tempo(s)).`, 'success');
    } else {
      onSaveAbsence({
        id: `abs_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        studentId: quickAddStudentId,
        classId: quickAddClassId,
        subject: quickAddSubject,
        date: quickAddDate,
        period: quickAddPeriod,
        lessonsCount: Math.min(8, Math.max(1, quickAddLessons)),
        status: 'Injustificada',
        notes: quickAddNotes.trim() || undefined,
        teacherId: actorId,
        teacherName: actorName,
        schoolId: cls?.schoolId || st.schoolId || portalTeacher?.schoolId || currentUser?.schoolId,
        createdAt: new Date().toISOString()
      });
      showToast?.(`Falta registada para ${st.name}.`, 'success');
    }
    setIsQuickAddOpen(false);
  };

  // All distinct subjects in history
  const allHistorySubjects = useMemo(() => {
    const set = new Set<string>();
    scopedAbsences.forEach((a) => set.add(a.subject));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt'));
  }, [scopedAbsences]);

  // Filtered history list
  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return scopedAbsences
      .filter((a) => {
        if (subsystemFilter !== 'Todos') {
          const cls = classMap.get(a.classId);
          if (!cls || inferClassSubsystem(cls) !== subsystemFilter) return false;
        }
        if (historyClassFilter !== 'Todas' && a.classId !== historyClassFilter) return false;
        if (historySubjectFilter !== 'Todas' && a.subject !== historySubjectFilter) return false;
        if (historyPeriodFilter !== 'Todos' && a.period !== historyPeriodFilter) return false;
        if (historyStatusFilter !== 'Todas' && a.status !== historyStatusFilter) return false;
        if (historyMonthFilter && !a.date.startsWith(historyMonthFilter)) return false;
        if (q) {
          const stName = studentMap.get(a.studentId)?.name.toLowerCase() || '';
          const clsName = classMap.get(a.classId)?.name.toLowerCase() || '';
          const tName = (a.teacherName || '').toLowerCase();
          const reason = (a.justificationReason || '').toLowerCase();
          if (
            !stName.includes(q) &&
            !clsName.includes(q) &&
            !tName.includes(q) &&
            !reason.includes(q) &&
            !a.subject.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const d = b.date.localeCompare(a.date);
        if (d !== 0) return d;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }, [
    scopedAbsences,
    subsystemFilter,
    historyClassFilter,
    historySubjectFilter,
    historyPeriodFilter,
    historyStatusFilter,
    historyMonthFilter,
    historySearch,
    studentMap,
    classMap
  ]);

  // Global / filtered summary metrics for header KPI band
  const overviewStats = useMemo(() => {
    const list = activeTab === 'historico' ? filteredHistory : scopedAbsences;
    let totalRegistos = list.length;
    let totalTempos = 0;
    let injTempos = 0;
    let justTempos = 0;
    const affectedStudents = new Set<string>();

    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      affectedStudents.add(a.studentId);
      totalTempos += a.lessonsCount;
      if (a.status === 'Justificada') justTempos += a.lessonsCount;
      else injTempos += a.lessonsCount;
    }

    return {
      totalRegistos,
      totalTempos,
      injTempos,
      justTempos,
      alunosComFalta: affectedStudents.size
    };
  }, [activeTab, filteredHistory, scopedAbsences]);

  // Summary per student rows
  const studentSummaryRows = useMemo(() => {
    const allowedClassIds = new Set(scopedClasses.map((c) => c.id));
    const acc = new Map<
      string,
      { registos: number; injTempos: number; justTempos: number; totalTempos: number; lastDate: string }
    >();

    for (let i = 0; i < scopedAbsences.length; i++) {
      const a = scopedAbsences[i];
      if (summaryClassFilter !== 'Todas' && a.classId !== summaryClassFilter) continue;
      if (summaryPeriodFilter !== 'Todos' && a.period !== summaryPeriodFilter) continue;
      if (summaryMonthFilter && !a.date.startsWith(summaryMonthFilter)) continue;

      const cur = acc.get(a.studentId) || {
        registos: 0,
        injTempos: 0,
        justTempos: 0,
        totalTempos: 0,
        lastDate: ''
      };
      cur.registos += 1;
      cur.totalTempos += a.lessonsCount;
      if (a.status === 'Justificada') cur.justTempos += a.lessonsCount;
      else cur.injTempos += a.lessonsCount;
      if (!cur.lastDate || a.date > cur.lastDate) cur.lastDate = a.date;
      acc.set(a.studentId, cur);
    }

    const q = summarySearch.trim().toLowerCase();
    return students
      .filter((s) => {
        if (!allowedClassIds.has(s.classId)) return false;
        if (subsystemFilter !== 'Todos') {
          const cls = classMap.get(s.classId);
          if (!cls || inferClassSubsystem(cls) !== subsystemFilter) return false;
        }
        if (summaryClassFilter !== 'Todas' && s.classId !== summaryClassFilter) return false;
        if (q && !s.name.toLowerCase().includes(q) && !(classMap.get(s.classId)?.name.toLowerCase() || '').includes(q)) {
          return false;
        }
        return true;
      })
      .map((s) => {
        const stats = acc.get(s.id) || {
          registos: 0,
          injTempos: 0,
          justTempos: 0,
          totalTempos: 0,
          lastDate: ''
        };
        const cls = classMap.get(s.classId);
        const situacao =
          s.enrollmentStatus === 'Desistente'
            ? 'Desistente'
            : s.enrollmentStatus === 'Transferido'
            ? 'Transferido'
            : stats.injTempos >= 10
            ? 'Risco'
            : stats.injTempos >= 5
            ? 'Atenção'
            : 'Regular';

        return {
          student: s,
          className: cls?.name || '—',
          level: cls?.level || '—',
          ...stats,
          situacao
        };
      })
      .sort((a, b) => {
        if (b.injTempos !== a.injTempos) return b.injTempos - a.injTempos;
        if (b.totalTempos !== a.totalTempos) return b.totalTempos - a.totalTempos;
        return a.student.name.localeCompare(b.student.name, 'pt');
      });
  }, [
    scopedClasses,
    scopedAbsences,
    students,
    classMap,
    subsystemFilter,
    summaryClassFilter,
    summaryPeriodFilter,
    summaryMonthFilter,
    summarySearch
  ]);

  const detailStudent = detailStudentId ? studentMap.get(detailStudentId) : undefined;
  const detailStudentAbsences = useMemo(() => {
    if (!detailStudentId) return [];
    return scopedAbsences
      .filter((a) => a.studentId === detailStudentId)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [scopedAbsences, detailStudentId]);

  // Export Excel
  const handleExportExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      const histRows = (activeTab === 'historico' ? filteredHistory : scopedAbsences).map((a) => ({
        Data: formatDatePT(a.date),
        Aluno: studentMap.get(a.studentId)?.name || '—',
        Turma: classMap.get(a.classId)?.name || '—',
        Classe: classMap.get(a.classId)?.level || '—',
        Disciplina: a.subject,
        Trimestre: a.period,
        Tempos: a.lessonsCount,
        Estado: a.status,
        Motivo_Justificacao: a.justificationReason || '',
        Justificado_Por: a.justifiedBy || '',
        Observacoes: a.notes || '',
        Registado_Por: a.teacherName
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(histRows), 'Registo_Faltas');

      const sumRows = studentSummaryRows.map((r, i) => ({
        Nº: i + 1,
        Aluno: r.student.name,
        Turma: r.className,
        Classe: r.level,
        Faltas_Injustificadas_Tempos: r.injTempos,
        Faltas_Justificadas_Tempos: r.justTempos,
        Total_Tempos: r.totalTempos,
        Total_Registos: r.registos,
        Ultima_Falta: r.lastDate ? formatDatePT(r.lastDate) : '—',
        Situacao: r.situacao
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sumRows), 'Resumo_Alunos');

      const filename = `Registo_Faltas_${selectedDate}_${(schoolSettings.anoLectivo || 'Ano').replace(/\//g, '-')}.xlsx`;
      XLSX.writeFile(wb, filename);
      showToast?.('Registo de faltas exportado para Excel!', 'success');
    } catch (err) {
      console.error('Erro ao exportar faltas:', err);
      showToast?.('Erro ao exportar Excel.', 'error');
    }
  };

  // Export Official PDF
  const handleExportPDF = async () => {
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const insignia = await loadInsigniaDataUrl(schoolSettings.logoBase64);

      if (insignia) {
        try {
          doc.addImage(insignia, getImageFormat(insignia), pageWidth / 2 - 7, 6, 14, 14);
        } catch {
          // ignore
        }
      }

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(45, 55, 72);
      doc.text((schoolSettings.republica || 'REPÚBLICA DE ANGOLA').toUpperCase(), pageWidth / 2, 23, { align: 'center' });
      if (schoolSettings.governoProvincia) {
        doc.setFontSize(8);
        doc.text(schoolSettings.governoProvincia.toUpperCase(), pageWidth / 2, 26.8, { align: 'center' });
      }
      doc.setFontSize(8);
      doc.text((schoolSettings.direccaoMunicipal || 'DIRECÇÃO MUNICIPAL DA EDUCAÇÃO').toUpperCase(), pageWidth / 2, 30.4, { align: 'center' });
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      const schoolLines = doc.splitTextToSize((schoolSettings.nomeEscola || 'INSTITUIÇÃO DE ENSINO').toUpperCase(), pageWidth - 36) as string[];
      let schoolY = 35;
      schoolLines.forEach((line, idx) => {
        doc.text(line, pageWidth / 2, schoolY, { align: 'center' });
        if (idx < schoolLines.length - 1) schoolY += 4.4;
      });
      const extraY = schoolY - 35;

      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.35);
      doc.line(14, 37.8 + extraY, pageWidth - 14, 37.8 + extraY);

      const title =
        activeTab === 'diario'
          ? `FOLHA DE CHAMADA E FALTAS DIÁRIAS — ${formatDatePT(selectedDate)}`
          : activeTab === 'resumo'
          ? 'MAPA RESUMO DE FALTAS POR ALUNO'
          : 'RELATÓRIO CRONOLÓGICO DE FALTAS';

      doc.setFontSize(11);
      doc.text(title, pageWidth / 2, 43.2 + extraY, { align: 'center' });

      const subtitleParts =
        activeTab === 'diario'
          ? [
              `Turma: ${selectedClass?.name || '—'}`,
              `Disciplina: ${selectedSubject || '—'}`,
              `Período: ${selectedPeriod}`,
              `Ano Lectivo: ${schoolSettings.anoLectivo || '—'}`
            ]
          : [
              `Ano Lectivo: ${schoolSettings.anoLectivo || '—'}`,
              `Emissão: ${new Date().toLocaleDateString('pt-PT')}`
            ];
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(71, 85, 105);
      doc.text(subtitleParts.join('   |   '), pageWidth / 2, 47.6 + extraY, { align: 'center' });

      if (activeTab === 'diario') {
        autoTable(doc, {
          startY: 51,
          head: [['Nº', 'Nome do Aluno', 'Gén.', 'Situação no Dia', 'Tempos', 'Motivo / Justificação', 'Registado Por']],
          body: dailyStudents.map((st, idx) => {
            const rec = dailyAbsenceMap.get(st.id);
            const inactive = st.enrollmentStatus === 'Desistente' || st.enrollmentStatus === 'Transferido';
            return [
              idx + 1,
              st.name,
              st.gender,
              inactive
                ? st.enrollmentStatus
                : rec
                ? `Falta ${rec.status}`
                : 'Presente',
              rec ? rec.lessonsCount : '—',
              rec?.justificationReason || rec?.notes || '—',
              rec?.teacherName || '—'
            ];
          }),
          theme: 'grid',
          styles: { fontSize: 7.8, cellPadding: 2.2, textColor: [30, 41, 59] },
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.4 },
          columnStyles: {
            0: { cellWidth: 10, halign: 'center' },
            2: { cellWidth: 12, halign: 'center' },
            3: { halign: 'center' },
            4: { cellWidth: 16, halign: 'center' }
          },
          margin: { left: 14, right: 14 }
        });
      } else if (activeTab === 'resumo') {
        autoTable(doc, {
          startY: 51,
          head: [['Nº', 'Nome do Aluno', 'Turma', 'Injustificadas', 'Justificadas', 'Total Tempos', 'Última Falta', 'Situação']],
          body: studentSummaryRows.map((r, idx) => [
            idx + 1,
            r.student.name,
            r.className,
            r.injTempos,
            r.justTempos,
            r.totalTempos,
            r.lastDate ? formatDatePT(r.lastDate) : '—',
            r.situacao
          ]),
          theme: 'grid',
          styles: { fontSize: 7.8, cellPadding: 2.2, textColor: [30, 41, 59] },
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.4 },
          columnStyles: {
            0: { cellWidth: 10, halign: 'center' },
            3: { halign: 'center' },
            4: { halign: 'center' },
            5: { halign: 'center' },
            6: { halign: 'center' },
            7: { halign: 'center' }
          },
          margin: { left: 14, right: 14 }
        });
      } else {
        autoTable(doc, {
          startY: 51,
          head: [['Data', 'Aluno', 'Turma', 'Disciplina', 'Período', 'Tempos', 'Estado', 'Justificação / Obs.', 'Professor']],
          body: filteredHistory.map((a) => [
            formatDatePT(a.date),
            studentMap.get(a.studentId)?.name || '—',
            classMap.get(a.classId)?.name || '—',
            a.subject,
            a.period,
            a.lessonsCount,
            a.status,
            a.justificationReason || a.notes || '—',
            a.teacherName
          ]),
          theme: 'grid',
          styles: { fontSize: 7.4, cellPadding: 2, textColor: [30, 41, 59] },
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.2 },
          columnStyles: {
            0: { cellWidth: 21, halign: 'center' },
            5: { cellWidth: 14, halign: 'center' },
            6: { cellWidth: 22, halign: 'center' }
          },
          margin: { left: 14, right: 14 }
        });
      }

      let sigY = ((doc as any).lastAutoTable?.finalY || 120) + 14;
      if (sigY > pageHeight - 28) {
        doc.addPage();
        sigY = 26;
      } else {
        sigY = Math.max(sigY, pageHeight - 32);
      }

      const leftCenter = pageWidth * 0.28;
      const rightCenter = pageWidth * 0.72;
      doc.setDrawColor(100, 116, 139);
      doc.setLineWidth(0.3);

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);
      doc.text('O Subdirector Pedagógico', leftCenter, sigY, { align: 'center' });
      doc.line(leftCenter - 38, sigY + 11, leftCenter + 38, sigY + 11);
      if (schoolSettings.subdirectorName) {
        doc.setFontSize(8);
        doc.setTextColor(15, 23, 42);
        doc.text(schoolSettings.subdirectorName.toUpperCase(), leftCenter, sigY + 16, { align: 'center' });
      }

      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);
      doc.text('O Director da Escola', rightCenter, sigY, { align: 'center' });
      doc.line(rightCenter - 38, sigY + 11, rightCenter + 38, sigY + 11);
      if (schoolSettings.directorName) {
        doc.setFontSize(8);
        doc.setTextColor(15, 23, 42);
        doc.text(schoolSettings.directorName.toUpperCase(), rightCenter, sigY + 16, { align: 'center' });
      }

      const totalPages = doc.getNumberOfPages();
      for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(148, 163, 184);
        doc.text(
          `${schoolSettings.nomeEscola || 'Escola'}  ·  Ano Lectivo ${schoolSettings.anoLectivo || ''}  ·  Página ${i} de ${totalPages}`,
          pageWidth / 2,
          pageHeight - 6,
          { align: 'center' }
        );
      }

      doc.save(`Faltas_${activeTab}_${selectedDate}.pdf`);
      showToast?.('PDF oficial de faltas gerado com sucesso!', 'success');
    } catch (err) {
      console.error('Erro ao gerar PDF de faltas:', err);
      showToast?.('Erro ao gerar PDF.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Print-Only Official Header */}
      <div className="hidden print:block text-center pb-4 border-b border-neutral-300 mb-4">
        <img
          src={schoolSettings.logoBase64 || ANGOLA_INSIGNIA_URL}
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = ANGOLA_INSIGNIA_FALLBACK;
          }}
          alt="Insígnia da República de Angola"
          className="w-14 h-14 object-contain mx-auto mb-2"
        />
        <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-700">
          {schoolSettings.republica || 'República de Angola'}
        </p>
        {schoolSettings.governoProvincia && (
          <p className="text-[10px] font-semibold uppercase text-neutral-600">{schoolSettings.governoProvincia}</p>
        )}
        <p className="text-[10px] font-semibold uppercase text-neutral-600">
          {schoolSettings.direccaoMunicipal || 'Direcção Municipal da Educação'}
        </p>
        <p className="w-full text-center text-sm font-bold uppercase text-neutral-900 mt-0.5">
          {schoolSettings.nomeEscola || 'Instituição de Ensino'}
        </p>
        <h2 className="text-base font-bold text-neutral-900 mt-3">
          {activeTab === 'diario'
            ? `Registo de Faltas Diárias — ${formatDatePT(selectedDate)}`
            : activeTab === 'resumo'
            ? 'Mapa Resumo de Faltas por Aluno'
            : 'Histórico de Faltas'}
        </h2>
        <p className="text-[11px] text-neutral-600 mt-1">
          {activeTab === 'diario'
            ? `Turma: ${selectedClass?.name || '—'} · Disciplina: ${selectedSubject || '—'} · ${selectedPeriod}`
            : `Ano Lectivo: ${schoolSettings.anoLectivo || '—'} · Emitido em ${new Date().toLocaleDateString('pt-PT')}`}
        </p>
      </div>

      {/* Role Read-Only Notice for Administrators / Non-Teachers */}
      {!canEdit && (
        <div className="no-print bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-slate-700">
            <Lock size={16} className="text-slate-500 shrink-0" />
            <p className="text-xs sm:text-sm font-medium">
              <span className="font-semibold text-slate-900">Acesso de leitura.</span> Apenas os professores podem registar, justificar ou apagar faltas diárias.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500">
            Perfil: {currentUser?.role || 'Administrador'}
          </span>
        </div>
      )}

      {/* Top Navigation Tabs & Export Actions */}
      <div className="no-print bg-white border border-neutral-200 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-neutral-100 rounded-xl w-fit">
          {(
            [
              ['diario', 'Chamada Diária'],
              ['historico', `Histórico (${scopedAbsences.length})`],
              ['resumo', 'Resumo por Aluno']
            ] as Array<[AttendanceTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === id ? 'bg-slate-900 text-white shadow-sm' : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && scopedClasses.length > 0 && (
            <button
              type="button"
              onClick={openQuickAdd}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <Plus size={15} />
              Registar Falta
            </button>
          )}
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800 transition-colors cursor-pointer"
          >
            <FileSpreadsheet size={15} className="text-emerald-700" />
            Excel
          </button>
          <button
            type="button"
            onClick={handleExportPDF}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800 transition-colors cursor-pointer"
          >
            <FileDown size={15} className="text-rose-700" />
            PDF Oficial
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 transition-colors cursor-pointer"
            title="Imprimir"
          >
            <Printer size={15} />
            Imprimir
          </button>
        </div>
      </div>

      {/* Empty state if professor has no assigned classes */}
      {scopedClasses.length === 0 ? (
        <div className="bg-white border border-neutral-200 rounded-2xl p-12 text-center">
          <p className="text-sm font-semibold text-neutral-800">
            {canEdit
              ? 'Nenhuma turma atribuída ao seu perfil de professor.'
              : 'Nenhuma turma registada nesta escola.'}
          </p>
          <p className="text-xs text-neutral-500 mt-1">
            {canEdit
              ? 'Solicite à Direcção da Escola a atribuição das suas turmas para efectuar o registo de faltas.'
              : 'Crie turmas na secção Classes & Turmas para acompanhar a assiduidade.'}
          </p>
        </div>
      ) : activeTab === 'diario' ? (
        /* TAB 1: CHAMADA DIÁRIA */
        <div className="space-y-5">
          {/* Date, Class, Subject, Period Controls */}
          <div className="no-print bg-white border border-neutral-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
              {/* Subsistema */}
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1.5">Subsistema</label>
                <div className="relative">
                  <select
                    value={subsystemFilter}
                    onChange={(e) => {
                      setSubsystemFilter(e.target.value);
                      setHistoryClassFilter('Todas');
                      setSummaryClassFilter('Todas');
                    }}
                    aria-label="Filtrar chamada por subsistema"
                    className="w-full appearance-none pl-3 pr-8 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-900 outline-none focus:border-emerald-600 cursor-pointer"
                  >
                    <option value="Todos">Todos os Subsistemas</option>
                    {availableSubsystems.map((sub) => (
                      <option key={sub.id} value={sub.id}>{sub.shortName}</option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                </div>
              </div>

              {/* Date selector with prev/next */}
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1.5">Data da Aula</label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedDate((d) => shiftDateISO(d, -1))}
                    className="p-2 rounded-xl border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-neutral-700 cursor-pointer"
                    title="Dia anterior"
                    aria-label="Dia anterior"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value || getTodayISO())}
                    className="flex-1 min-w-0 px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-900 font-mono outline-none focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedDate((d) => shiftDateISO(d, 1))}
                    className="p-2 rounded-xl border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-neutral-700 cursor-pointer"
                    title="Dia seguinte"
                    aria-label="Dia seguinte"
                  >
                    <ChevronRight size={16} />
                  </button>
                  {selectedDate !== getTodayISO() && (
                    <button
                      type="button"
                      onClick={() => setSelectedDate(getTodayISO())}
                      className="px-2.5 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-[11px] font-semibold text-emerald-700 cursor-pointer"
                    >
                      Hoje
                    </button>
                  )}
                </div>
              </div>

              {/* Class */}
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1.5">Turma</label>
                <div className="relative">
                  <select
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="w-full appearance-none pl-3 pr-8 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-900 outline-none focus:border-emerald-600 cursor-pointer"
                  >
                    {subsystemFilteredClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · {c.level} ({c.shift})
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                </div>
              </div>

              {/* Subject */}
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1.5">Disciplina</label>
                <div className="relative">
                  <select
                    value={selectedSubject}
                    onChange={(e) => setSelectedSubject(e.target.value)}
                    className="w-full appearance-none pl-3 pr-8 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-900 outline-none focus:border-emerald-600 cursor-pointer"
                  >
                    {dailySubjects.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                </div>
              </div>

              {/* Period */}
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1.5">Trimestre</label>
                <div className="relative">
                  <select
                    value={selectedPeriod}
                    onChange={(e) => setSelectedPeriod(e.target.value as TrimesterPeriod)}
                    className="w-full appearance-none pl-3 pr-8 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-900 outline-none focus:border-emerald-600 cursor-pointer"
                  >
                    {TRIMESTERS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                </div>
              </div>
            </div>
          </div>

          {/* Daily Summary Strip */}
          <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-neutral-100 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-neutral-600">
                <span className="font-bold text-neutral-900 capitalize">{formatDateLongPT(selectedDate)}</span>
                <span className="mx-2 text-neutral-300" aria-hidden="true">·</span>
                <span>{selectedClass?.name}</span>
                <span className="mx-2 text-neutral-300" aria-hidden="true">·</span>
                <span>{selectedSubject}</span>
              </div>
              <div className="no-print relative w-full sm:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  value={dailySearch}
                  onChange={(e) => setDailySearch(e.target.value)}
                  placeholder="Pesquisar aluno..."
                  className="w-full pl-8 pr-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-lg text-xs outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-neutral-100 border-b border-neutral-100">
              <div className="px-5 py-3.5">
                <p className="text-xs text-neutral-500">Alunos Activos</p>
                <p className="text-xl font-bold font-mono tabular-nums text-neutral-900 mt-0.5">{dailyStats.totalActivos}</p>
              </div>
              <div className="px-5 py-3.5">
                <p className="text-xs text-neutral-500">Presentes</p>
                <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">{dailyStats.presentes}</p>
              </div>
              <div className="px-5 py-3.5">
                <p className="text-xs text-neutral-500">Injustificadas</p>
                <p className="text-xl font-bold font-mono tabular-nums text-rose-700 mt-0.5">{dailyStats.injustificadas}</p>
              </div>
              <div className="px-5 py-3.5">
                <p className="text-xs text-neutral-500">Justificadas</p>
                <p className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-0.5">{dailyStats.justificadas}</p>
              </div>
              <div className="px-5 py-3.5">
                <p className="text-xs text-neutral-500">Tempos de Falta</p>
                <p className="text-xl font-bold font-mono tabular-nums text-slate-800 mt-0.5">{dailyStats.totalTempos}</p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                    <th className="px-4 py-3 w-12 text-neutral-400">Nº</th>
                    <th className="px-4 py-3">Nome do Aluno</th>
                    <th className="px-3 py-3 text-center w-14">Gén.</th>
                    <th className="px-3 py-3 text-center">Estado no Dia</th>
                    <th className="px-3 py-3 text-center">Tempos</th>
                    <th className="px-3 py-3 text-right">Acum. ({selectedPeriod.replace(' Trimestre', 'T')})</th>
                    <th className="px-4 py-3">Justificação / Prof.</th>
                    {canEdit && <th className="no-print px-4 py-3 text-right">Acções</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 text-sm">
                  {dailyStudents.map((st, idx) => {
                    const rec = dailyAbsenceMap.get(st.id);
                    const isInactive =
                      st.enrollmentStatus === 'Desistente' || st.enrollmentStatus === 'Transferido';
                    const cum = studentPeriodTotals.get(st.id);

                    return (
                      <tr
                        key={st.id}
                        className={`transition-colors ${
                          isInactive
                            ? 'bg-neutral-50/70 text-neutral-400'
                            : rec?.status === 'Injustificada'
                            ? 'bg-rose-50/40 hover:bg-rose-50/70'
                            : rec?.status === 'Justificada'
                            ? 'bg-amber-50/35 hover:bg-amber-50/60'
                            : 'hover:bg-neutral-50'
                        }`}
                      >
                        <td className="px-4 py-3 text-xs font-mono tabular-nums text-neutral-400">{idx + 1}</td>
                        <td className="px-4 py-3">
                          <p className={`font-semibold ${isInactive ? 'text-neutral-400 line-through' : 'text-neutral-900'}`}>
                            {st.name}
                          </p>
                          {st.bi && <p className="text-[11px] font-mono text-neutral-400">{st.bi}</p>}
                        </td>
                        <td className="px-3 py-3 text-center text-xs text-neutral-500">{st.gender}</td>
                        <td className="px-3 py-3 text-center text-xs font-semibold whitespace-nowrap">
                          {isInactive ? (
                            <span className="text-neutral-400">{st.enrollmentStatus}</span>
                          ) : rec ? (
                            <span className={rec.status === 'Justificada' ? 'text-amber-700' : 'text-rose-700'}>
                              Falta {rec.status}
                            </span>
                          ) : (
                            <span className="text-emerald-700">Presente</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-center">
                          {rec ? (
                            canEdit ? (
                              <div className="no-print inline-flex items-center gap-1 border border-neutral-200 bg-white rounded-lg p-0.5">
                                <button
                                  type="button"
                                  onClick={() => handleAdjustLessons(rec, -1)}
                                  disabled={rec.lessonsCount <= 1}
                                  className="p-1 rounded hover:bg-neutral-100 text-neutral-600 disabled:opacity-30 cursor-pointer"
                                  aria-label="Diminuir tempos"
                                >
                                  <Minus size={12} />
                                </button>
                                <span className="w-6 text-center text-xs font-mono font-bold tabular-nums text-neutral-900">
                                  {rec.lessonsCount}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleAdjustLessons(rec, 1)}
                                  disabled={rec.lessonsCount >= 8}
                                  className="p-1 rounded hover:bg-neutral-100 text-neutral-600 disabled:opacity-30 cursor-pointer"
                                  aria-label="Aumentar tempos"
                                >
                                  <Plus size={12} />
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs font-mono font-semibold tabular-nums text-neutral-800">
                                {rec.lessonsCount}
                              </span>
                            )
                          ) : (
                            <span className="text-xs text-neutral-300">—</span>
                          )}
                          {rec && canEdit && (
                            <span className="hidden print:inline text-xs font-mono tabular-nums">{rec.lessonsCount}</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right text-xs font-mono tabular-nums text-neutral-600 whitespace-nowrap">
                          {cum ? (
                            <span>
                              <span className={cum.inj > 0 ? 'text-rose-700 font-semibold' : ''}>{cum.inj} inj.</span>
                              {' · '}
                              <span className={cum.just > 0 ? 'text-amber-700' : ''}>{cum.just} just.</span>
                            </span>
                          ) : (
                            <span className="text-neutral-300">0</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-neutral-600 max-w-[260px]">
                          {rec ? (
                            <div className="space-y-0.5">
                              {rec.justificationReason && (
                                <p className="text-amber-800 font-medium truncate" title={rec.justificationReason}>
                                  {rec.justificationReason}
                                </p>
                              )}
                              {!rec.justificationReason && rec.notes && (
                                <p className="text-neutral-600 truncate" title={rec.notes}>
                                  {rec.notes}
                                </p>
                              )}
                              <p className="text-[11px] text-neutral-400 truncate">
                                Prof. {rec.teacherName}
                                {rec.justifiedBy ? ` · Justif. por ${rec.justifiedBy}` : ''}
                              </p>
                            </div>
                          ) : (
                            <span className="text-neutral-300">—</span>
                          )}
                        </td>
                        {canEdit && (
                          <td className="no-print px-4 py-3 text-right whitespace-nowrap">
                            {isInactive ? (
                              <span className="text-[11px] text-neutral-400">Inactivo</span>
                            ) : !rec ? (
                              <button
                                type="button"
                                onClick={() => handleMarkAbsent(st)}
                                className="px-3 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-600 hover:text-white hover:border-rose-600 text-rose-700 text-xs font-semibold transition-colors cursor-pointer"
                              >
                                Marcar Falta
                              </button>
                            ) : (
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {rec.status === 'Injustificada' ? (
                                  <button
                                    type="button"
                                    onClick={() => openJustifyModal(rec)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-white hover:bg-amber-600 hover:text-white hover:border-amber-600 text-amber-800 text-xs font-semibold transition-colors cursor-pointer"
                                    title="Justificar falta"
                                  >
                                    <CheckCircle2 size={13} />
                                    Justificar
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openJustifyModal(rec)}
                                      className="px-2 py-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-100 text-neutral-700 text-xs font-medium transition-colors cursor-pointer"
                                      title="Editar motivo da justificação"
                                    >
                                      Editar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRevertJustify(rec)}
                                      className="p-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-100 text-neutral-600 transition-colors cursor-pointer"
                                      title="Reverter para injustificada"
                                      aria-label="Reverter justificação"
                                    >
                                      <RotateCcw size={13} />
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setDeletingRecord(rec)}
                                  className="p-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-neutral-500 transition-colors cursor-pointer"
                                  title="Apagar falta"
                                  aria-label="Apagar falta"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {dailyStudents.length === 0 && (
                    <tr>
                      <td colSpan={canEdit ? 8 : 7} className="px-6 py-12 text-center text-sm text-neutral-500">
                        Nenhum aluno encontrado nesta turma.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : activeTab === 'historico' ? (
        /* TAB 2: HISTÓRICO DE FALTAS */
        <div className="space-y-5">
          <div className="no-print bg-white border border-neutral-200 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Pesquisar aluno, professor ou motivo..."
                className="w-full pl-9 pr-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs outline-none focus:border-emerald-600"
              />
            </div>

            <select
              value={subsystemFilter}
              onChange={(e) => {
                setSubsystemFilter(e.target.value);
                setHistoryClassFilter('Todas');
              }}
              aria-label="Filtrar histórico por subsistema"
              className="px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-800 outline-none focus:border-emerald-600"
            >
              <option value="Todos">Todos os Subsistemas</option>
              {availableSubsystems.map((sub) => (
                <option key={sub.id} value={sub.id}>{sub.shortName}</option>
              ))}
            </select>

            <select
              value={historyClassFilter}
              onChange={(e) => setHistoryClassFilter(e.target.value)}
              className="px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-800 outline-none focus:border-emerald-600"
            >
              <option value="Todas">Todas as Turmas</option>
              {subsystemFilteredClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={historySubjectFilter}
              onChange={(e) => setHistorySubjectFilter(e.target.value)}
              className="px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-800 outline-none focus:border-emerald-600 max-w-[180px]"
            >
              <option value="Todas">Todas as Disciplinas</option>
              {allHistorySubjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>

            <select
              value={historyPeriodFilter}
              onChange={(e) => setHistoryPeriodFilter(e.target.value)}
              className="px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-800 outline-none focus:border-emerald-600"
            >
              <option value="Todos">Todos os Trimestres</option>
              {TRIMESTERS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <select
              value={historyStatusFilter}
              onChange={(e) => setHistoryStatusFilter(e.target.value)}
              className="px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-800 outline-none focus:border-emerald-600"
            >
              <option value="Todas">Estado: Todos</option>
              <option value="Injustificada">Injustificadas</option>
              <option value="Justificada">Justificadas</option>
            </select>

            <input
              type="month"
              value={historyMonthFilter}
              onChange={(e) => setHistoryMonthFilter(e.target.value)}
              aria-label="Filtrar por mês"
              className="px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold font-mono text-neutral-800 outline-none focus:border-emerald-600"
            />

            {(subsystemFilter !== 'Todos' ||
              historyClassFilter !== 'Todas' ||
              historySubjectFilter !== 'Todas' ||
              historyPeriodFilter !== 'Todos' ||
              historyStatusFilter !== 'Todas' ||
              historyMonthFilter ||
              historySearch) && (
              <button
                type="button"
                onClick={() => {
                  setSubsystemFilter('Todos');
                  setHistoryClassFilter('Todas');
                  setHistorySubjectFilter('Todas');
                  setHistoryPeriodFilter('Todos');
                  setHistoryStatusFilter('Todas');
                  setHistoryMonthFilter('');
                  setHistorySearch('');
                }}
                className="px-2.5 py-2 text-xs font-semibold text-neutral-500 hover:text-neutral-900 cursor-pointer"
              >
                Limpar
              </button>
            )}
          </div>

          <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-neutral-100 border-b border-neutral-100">
              <div className="px-5 py-3.5">
                <p className="text-xs text-neutral-500">Registos</p>
                <p className="text-xl font-bold font-mono tabular-nums text-neutral-900 mt-0.5">{overviewStats.totalRegistos}</p>
              </div>
              <div className="px-5 py-3.5">
                <p className="text-xs text-neutral-500">Tempos Injustificados</p>
                <p className="text-xl font-bold font-mono tabular-nums text-rose-700 mt-0.5">{overviewStats.injTempos}</p>
              </div>
              <div className="px-5 py-3.5">
                <p className="text-xs text-neutral-500">Tempos Justificados</p>
                <p className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-0.5">{overviewStats.justTempos}</p>
              </div>
              <div className="px-5 py-3.5">
                <p className="text-xs text-neutral-500">Alunos c/ Faltas</p>
                <p className="text-xl font-bold font-mono tabular-nums text-slate-800 mt-0.5">{overviewStats.alunosComFalta}</p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[920px]">
                <thead>
                  <tr className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                    <th className="px-4 py-3">Data</th>
                    <th className="px-4 py-3">Aluno</th>
                    <th className="px-3 py-3">Turma</th>
                    <th className="px-3 py-3">Disciplina</th>
                    <th className="px-3 py-3 text-center">Tempos</th>
                    <th className="px-3 py-3 text-center">Estado</th>
                    <th className="px-4 py-3">Justificação / Observação</th>
                    <th className="px-3 py-3">Registado por</th>
                    {canEdit && <th className="no-print px-4 py-3 text-right">Acções</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 text-xs sm:text-sm">
                  {filteredHistory.map((rec) => {
                    const st = studentMap.get(rec.studentId);
                    const cls = classMap.get(rec.classId);
                    return (
                      <tr key={rec.id} className="hover:bg-neutral-50 transition-colors">
                        <td className="px-4 py-3 font-mono tabular-nums text-xs text-neutral-700 whitespace-nowrap">
                          <p className="font-semibold text-neutral-900">{formatDatePT(rec.date)}</p>
                          <p className="text-[10px] text-neutral-400">{rec.period.replace(' Trimestre', 'º Trim.')}</p>
                        </td>
                        <td className="px-4 py-3 font-semibold text-neutral-900">
                          {st?.name || 'Aluno removido'}
                        </td>
                        <td className="px-3 py-3 text-xs text-neutral-600 whitespace-nowrap">
                          {cls?.name || '—'}
                        </td>
                        <td className="px-3 py-3 text-xs text-neutral-600">{rec.subject}</td>
                        <td className="px-3 py-3 text-center font-mono tabular-nums font-semibold text-neutral-800">
                          {rec.lessonsCount}
                        </td>
                        <td className="px-3 py-3 text-center text-xs font-semibold whitespace-nowrap">
                          <span className={rec.status === 'Justificada' ? 'text-amber-700' : 'text-rose-700'}>
                            {rec.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-neutral-600 max-w-[240px]">
                          {rec.justificationReason ? (
                            <div>
                              <p className="text-amber-800 font-medium">{rec.justificationReason}</p>
                              {rec.justifiedBy && (
                                <p className="text-[10px] text-neutral-400 mt-0.5">
                                  Justif. por {rec.justifiedBy}
                                  {rec.justifiedAt ? ` em ${formatDatePT(rec.justifiedAt.slice(0, 10))}` : ''}
                                </p>
                              )}
                            </div>
                          ) : rec.notes ? (
                            <span>{rec.notes}</span>
                          ) : (
                            <span className="text-neutral-300">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-xs text-neutral-500 whitespace-nowrap">
                          {rec.teacherName}
                        </td>
                        {canEdit && (
                          <td className="no-print px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {rec.status === 'Injustificada' ? (
                                <button
                                  type="button"
                                  onClick={() => openJustifyModal(rec)}
                                  className="px-2.5 py-1 rounded-lg border border-amber-200 bg-white hover:bg-amber-600 hover:text-white text-amber-800 text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  Justificar
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openJustifyModal(rec)}
                                    className="px-2 py-1 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-100 text-neutral-700 text-xs font-medium cursor-pointer"
                                  >
                                    Editar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRevertJustify(rec)}
                                    className="p-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-100 text-neutral-600 cursor-pointer"
                                    title="Reverter para injustificada"
                                  >
                                    <RotateCcw size={12} />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => setDeletingRecord(rec)}
                                className="p-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-rose-50 hover:text-rose-700 text-neutral-500 cursor-pointer"
                                title="Apagar falta"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {filteredHistory.length === 0 && (
                    <tr>
                      <td colSpan={canEdit ? 9 : 8} className="px-6 py-12 text-center text-sm text-neutral-500">
                        Nenhuma falta registada para os filtros seleccionados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* TAB 3: RESUMO POR ALUNO */
        <div className="space-y-5">
          <div className="no-print bg-white border border-neutral-200 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={summarySearch}
                onChange={(e) => setSummarySearch(e.target.value)}
                placeholder="Pesquisar aluno ou turma..."
                className="w-full pl-9 pr-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs outline-none focus:border-emerald-600"
              />
            </div>

            <select
              value={subsystemFilter}
              onChange={(e) => {
                setSubsystemFilter(e.target.value);
                setSummaryClassFilter('Todas');
              }}
              aria-label="Filtrar resumo por subsistema"
              className="px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-800 outline-none focus:border-emerald-600"
            >
              <option value="Todos">Todos os Subsistemas</option>
              {availableSubsystems.map((sub) => (
                <option key={sub.id} value={sub.id}>{sub.shortName}</option>
              ))}
            </select>

            <select
              value={summaryClassFilter}
              onChange={(e) => setSummaryClassFilter(e.target.value)}
              className="px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-800 outline-none focus:border-emerald-600"
            >
              <option value="Todas">Todas as Turmas</option>
              {subsystemFilteredClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={summaryPeriodFilter}
              onChange={(e) => setSummaryPeriodFilter(e.target.value)}
              className="px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-800 outline-none focus:border-emerald-600"
            >
              <option value="Todos">Todos os Trimestres</option>
              {TRIMESTERS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <input
              type="month"
              value={summaryMonthFilter}
              onChange={(e) => setSummaryMonthFilter(e.target.value)}
              aria-label="Filtrar resumo por mês"
              className="px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold font-mono text-neutral-800 outline-none focus:border-emerald-600"
            />
          </div>

          <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-neutral-100 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
              <span className="font-semibold text-neutral-900">Assiduidade Consolidada por Aluno</span>
              <span className="tabular-nums">
                Ordenado por faltas injustificadas · Atenção ≥ 5 · Risco ≥ 10 tempos
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead>
                  <tr className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                    <th className="px-4 py-3 w-12 text-neutral-400">Nº</th>
                    <th className="px-4 py-3">Nome do Aluno</th>
                    <th className="px-3 py-3">Turma</th>
                    <th className="px-3 py-3 text-right">Injustificadas</th>
                    <th className="px-3 py-3 text-right">Justificadas</th>
                    <th className="px-3 py-3 text-right">Total Tempos</th>
                    <th className="px-3 py-3 text-center">Última Falta</th>
                    <th className="px-3 py-3 text-center">Situação</th>
                    <th className="no-print px-4 py-3 text-right">Detalhe</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 text-sm">
                  {studentSummaryRows.map((row, idx) => (
                    <tr
                      key={row.student.id}
                      onClick={() => setDetailStudentId(row.student.id)}
                      className="hover:bg-neutral-50 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 text-xs font-mono tabular-nums text-neutral-400">{idx + 1}</td>
                      <td className="px-4 py-3 font-semibold text-neutral-900">{row.student.name}</td>
                      <td className="px-3 py-3 text-xs text-neutral-600">{row.className}</td>
                      <td
                        className={`px-3 py-3 text-right font-mono tabular-nums font-semibold ${
                          row.injTempos > 0 ? 'text-rose-700' : 'text-neutral-400'
                        }`}
                      >
                        {row.injTempos}
                      </td>
                      <td
                        className={`px-3 py-3 text-right font-mono tabular-nums ${
                          row.justTempos > 0 ? 'text-amber-700 font-semibold' : 'text-neutral-400'
                        }`}
                      >
                        {row.justTempos}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-semibold text-neutral-900">
                        {row.totalTempos}
                      </td>
                      <td className="px-3 py-3 text-center font-mono tabular-nums text-xs text-neutral-500">
                        {row.lastDate ? formatDatePT(row.lastDate) : '—'}
                      </td>
                      <td className="px-3 py-3 text-center text-xs font-semibold">
                        <span
                          className={
                            row.situacao === 'Risco'
                              ? 'text-rose-700'
                              : row.situacao === 'Atenção'
                              ? 'text-amber-700'
                              : row.situacao === 'Regular'
                              ? 'text-emerald-700'
                              : 'text-neutral-400'
                          }
                        >
                          {row.situacao}
                        </span>
                      </td>
                      <td className="no-print px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDetailStudentId(row.student.id);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          <Eye size={13} />
                          Ver
                        </button>
                      </td>
                    </tr>
                  ))}
                  {studentSummaryRows.length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-6 py-12 text-center text-sm text-neutral-500">
                        Nenhum aluno encontrado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Print-Only Signatures */}
      <div className="hidden print:grid grid-cols-2 gap-16 pt-14 text-center">
        <div>
          <p className="text-xs font-bold text-neutral-800">O Subdirector Pedagógico</p>
          <div className="w-60 mx-auto border-b border-neutral-600 mt-10 mb-1.5" />
          {schoolSettings.subdirectorName && (
            <p className="text-xs font-bold uppercase text-neutral-900">{schoolSettings.subdirectorName}</p>
          )}
        </div>
        <div>
          <p className="text-xs font-bold text-neutral-800">O Director da Escola</p>
          <div className="w-60 mx-auto border-b border-neutral-600 mt-10 mb-1.5" />
          {schoolSettings.directorName && (
            <p className="text-xs font-bold uppercase text-neutral-900">{schoolSettings.directorName}</p>
          )}
        </div>
      </div>

      {/* Modal: Justificar Falta (Professor Only) */}
      {canEdit && justifyingRecord && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setJustifyingRecord(null)}
        >
          <div
            className="bg-white border border-neutral-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-neutral-900">Justificar Falta</h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {studentMap.get(justifyingRecord.studentId)?.name || 'Aluno'} · {formatDatePT(justifyingRecord.date)} · {justifyingRecord.subject}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setJustifyingRecord(null)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmJustify} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Motivo da Justificação</label>
                <select
                  value={justifyPreset}
                  onChange={(e) => setJustifyPreset(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-sm outline-none focus:border-emerald-600"
                >
                  {JUSTIFICATION_PRESETS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Detalhes adicionais {justifyPreset === 'Outro motivo' ? '(obrigatório)' : '(opcional)'}
                </label>
                <textarea
                  rows={3}
                  required={justifyPreset === 'Outro motivo'}
                  value={justifyDetails}
                  onChange={(e) => setJustifyDetails(e.target.value)}
                  placeholder="Ex: Atestado apresentado pelo encarregado de educação..."
                  className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-sm outline-none focus:border-emerald-600 resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setJustifyingRecord(null)}
                  className="px-4 py-2 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-600 hover:bg-neutral-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-xs font-semibold text-white cursor-pointer"
                >
                  Confirmar Justificação
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirmar Eliminação de Falta (Professor Only) */}
      {canEdit && deletingRecord && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setDeletingRecord(null)}
        >
          <div
            className="bg-white border border-neutral-200 rounded-2xl w-full max-w-sm p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-bold text-neutral-900">Apagar Falta</h3>
              <p className="text-sm text-neutral-600 mt-1.5">
                Tem a certeza que deseja apagar a falta de{' '}
                <span className="font-semibold text-neutral-900">
                  {studentMap.get(deletingRecord.studentId)?.name || 'este aluno'}
                </span>{' '}
                do dia <span className="font-mono">{formatDatePT(deletingRecord.date)}</span> ({deletingRecord.subject})?
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingRecord(null)}
                className="px-4 py-2 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-600 hover:bg-neutral-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white cursor-pointer"
              >
                Apagar Falta
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Registo Rápido de Falta (Professor Only) */}
      {canEdit && isQuickAddOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setIsQuickAddOpen(false)}
        >
          <div
            className="bg-white border border-neutral-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-neutral-900">Registar Falta</h3>
              <button
                type="button"
                onClick={() => setIsQuickAddOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmQuickAdd} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Turma</label>
                <select
                  required
                  value={quickAddClassId}
                  onChange={(e) => {
                    const cid = e.target.value;
                    setQuickAddClassId(cid);
                    setQuickAddStudentId('');
                    const subs = getAllowedSubjectsForClass(classMap.get(cid));
                    setQuickAddSubject(subs[0] || GENERAL_SUBJECT);
                  }}
                  className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-sm outline-none focus:border-emerald-600"
                >
                  {scopedClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.level} ({c.shift})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Aluno</label>
                <select
                  required
                  value={quickAddStudentId}
                  onChange={(e) => setQuickAddStudentId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-sm outline-none focus:border-emerald-600"
                >
                  <option value="">Seleccionar aluno...</option>
                  {quickAddStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Disciplina</label>
                <select
                  required
                  value={quickAddSubject}
                  onChange={(e) => setQuickAddSubject(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-sm outline-none focus:border-emerald-600"
                >
                  {quickAddSubjects.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Data</label>
                  <input
                    type="date"
                    required
                    value={quickAddDate}
                    onChange={(e) => setQuickAddDate(e.target.value)}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-mono outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Tempos</label>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    required
                    value={quickAddLessons}
                    onChange={(e) => setQuickAddLessons(Math.min(8, Math.max(1, Number(e.target.value) || 1)))}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-mono text-center outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Trimestre</label>
                <select
                  value={quickAddPeriod}
                  onChange={(e) => setQuickAddPeriod(e.target.value as TrimesterPeriod)}
                  className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-sm outline-none focus:border-emerald-600"
                >
                  {TRIMESTERS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Observação (opcional)</label>
                <input
                  type="text"
                  value={quickAddNotes}
                  onChange={(e) => setQuickAddNotes(e.target.value)}
                  placeholder="Ex: Saiu após o intervalo"
                  className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-sm outline-none focus:border-emerald-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsQuickAddOpen(false)}
                  className="px-4 py-2 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-600 hover:bg-neutral-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white cursor-pointer"
                >
                  Guardar Falta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Detalhe de Faltas do Aluno */}
      {detailStudent && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setDetailStudentId(null)}
        >
          <div
            className="bg-white border border-neutral-200 rounded-2xl w-full max-w-3xl max-h-[82vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-neutral-200 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-neutral-900">{detailStudent.name}</h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {classMap.get(detailStudent.classId)?.name || '—'} · {detailStudentAbsences.length}{' '}
                  {detailStudentAbsences.length === 1 ? 'registo de falta' : 'registos de faltas'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailStudentId(null)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="overflow-y-auto flex-1">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                  <tr>
                    <th className="px-5 py-3">Data</th>
                    <th className="px-3 py-3">Disciplina</th>
                    <th className="px-3 py-3 text-center">Tempos</th>
                    <th className="px-3 py-3 text-center">Estado</th>
                    <th className="px-3 py-3">Motivo / Professor</th>
                    {canEdit && <th className="px-5 py-3 text-right">Acções</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 text-xs">
                  {detailStudentAbsences.map((rec) => (
                    <tr key={rec.id} className="hover:bg-neutral-50">
                      <td className="px-5 py-3 font-mono tabular-nums whitespace-nowrap">
                        <p className="font-semibold text-neutral-900">{formatDatePT(rec.date)}</p>
                        <p className="text-[10px] text-neutral-400">{rec.period.replace(' Trimestre', 'T')}</p>
                      </td>
                      <td className="px-3 py-3 text-neutral-700">{rec.subject}</td>
                      <td className="px-3 py-3 text-center font-mono tabular-nums font-semibold">{rec.lessonsCount}</td>
                      <td className="px-3 py-3 text-center font-semibold">
                        <span className={rec.status === 'Justificada' ? 'text-amber-700' : 'text-rose-700'}>
                          {rec.status}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-neutral-600">
                        {rec.justificationReason && (
                          <p className="text-amber-800 font-medium">{rec.justificationReason}</p>
                        )}
                        <p className="text-[11px] text-neutral-400">Prof. {rec.teacherName}</p>
                      </td>
                      {canEdit && (
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {rec.status === 'Injustificada' ? (
                              <button
                                type="button"
                                onClick={() => openJustifyModal(rec)}
                                className="px-2 py-1 rounded-lg border border-amber-200 text-amber-800 hover:bg-amber-600 hover:text-white font-semibold cursor-pointer"
                              >
                                Justificar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleRevertJustify(rec)}
                                className="p-1 rounded-lg border border-neutral-200 text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                                title="Reverter justificação"
                              >
                                <RotateCcw size={12} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeletingRecord(rec)}
                              className="p-1 rounded-lg border border-neutral-200 text-neutral-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                              title="Apagar falta"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                  {detailStudentAbsences.length === 0 && (
                    <tr>
                      <td colSpan={canEdit ? 6 : 5} className="px-6 py-10 text-center text-sm text-neutral-400">
                        Este aluno não tem faltas registadas.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
