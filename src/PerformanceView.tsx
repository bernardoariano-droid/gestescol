import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  FileDown,
  Printer,
  ChevronDown,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  X,
  Search
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LineChart,
  Line
} from 'recharts';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Student, Class, Grade, SchoolSettings, SystemUser, AngolanEducationSubsystem } from './types';
import { ANGOLA_EDUCATION_SUBSYSTEMS, ANGOLA_INSIGNIA_URL, ANGOLA_INSIGNIA_FALLBACK, inferClassSubsystem } from './constants';

export type PerformancePeriod = '1º Trimestre' | '2º Trimestre' | '3º Trimestre' | 'Anual';
type ViewPeriodMode = PerformancePeriod | 'Comparativo';
type GroupByMode = 'turma' | 'classe';
type ChartMode = 'quantidades' | 'taxas';

export interface PerformanceMetrics {
  Total_Matriculados: number;
  Total_Matriculados_F: number;
  Avaliados: number;
  Avaliados_F: number;
  Aprovados: number;
  Aprovados_F: number;
  Reprovados: number;
  Reprovados_F: number;
  Desistentes: number;
  Desistentes_F: number;
  Transferidos: number;
  Transferidos_F: number;
  Nao_Avaliados: number;
  Nao_Avaliados_F: number;
  Taxa_Aprovacao: number;
  Taxa_Aprovacao_F: number;
  Taxa_Reprovacao: number;
  Taxa_Reprovacao_F: number;
  Taxa_Abandono: number;
  Taxa_Abandono_F: number;
}

interface StudentEvaluation {
  student: Student;
  className: string;
  level: string;
  shift: string;
  average: number | null;
  threshold: number;
  maxScale: number;
  classification: 'Aprovado' | 'Reprovado' | 'Não Avaliado' | 'Desistente' | 'Transferido';
  evaluatedSubjects: number;
  totalSubjects: number;
}

interface TurmaRow extends PerformanceMetrics {
  id: string;
  name: string;
  level: string;
  shift: string;
  room: string;
  course?: string;
  isUnassigned?: boolean;
  students: StudentEvaluation[];
  subjectBreakdown: Array<{ subject: string } & PerformanceMetrics>;
}

interface ClasseRow extends PerformanceMetrics {
  level: string;
  turmaCount: number;
  turmaNames: string[];
  students: StudentEvaluation[];
}

type SortKey =
  | 'label'
  | 'Total_Matriculados'
  | 'Total_Matriculados_F'
  | 'Avaliados'
  | 'Avaliados_F'
  | 'Aprovados'
  | 'Aprovados_F'
  | 'Reprovados'
  | 'Reprovados_F'
  | 'Desistentes'
  | 'Desistentes_F'
  | 'Transferidos'
  | 'Transferidos_F'
  | 'Taxa_Aprovacao'
  | 'Taxa_Aprovacao_F'
  | 'Taxa_Reprovacao'
  | 'Taxa_Reprovacao_F'
  | 'Taxa_Abandono'
  | 'Taxa_Abandono_F';

interface PerformanceViewProps {
  classes: Class[];
  students: Student[];
  grades: Grade[];
  getGrade: (
    studentId: string,
    subjectId: string,
    period: string,
    type?: 'MAC' | 'NPT' | 'AC1' | 'AC2' | 'AC3' | 'Exame' | 'REC'
  ) => number;
  schoolSettings: SchoolSettings;
  schoolSubsystems?: AngolanEducationSubsystem[];
  currentUser: SystemUser | null;
  showToast?: (message: string, type: 'success' | 'error' | 'info' | 'warning') => void;
}

const PERIODS: PerformancePeriod[] = ['1º Trimestre', '2º Trimestre', '3º Trimestre', 'Anual'];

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
  if (a === 'Sem Turma') return 1;
  if (b === 'Sem Turma') return -1;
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

function isExamClass(level: string = ''): boolean {
  if (!level) return false;
  return (
    /6ª\s*Classe|9ª\s*Classe|12ª\s*Classe/i.test(level) ||
    /\b(6|9|12)[ªaºo]?\s*classe\b/i.test(level) ||
    /\b(6|9|12)[ªa]\b/i.test(level)
  );
}

function getGradeScale(level: string): { max: number; threshold: number } {
  if (
    level.match(/^[1-6]ª Classe/) ||
    level.includes('Inicia') ||
    level.includes('Etapa') ||
    level.includes('Módulo') ||
    level.includes('Modulo') ||
    level.includes('EJA') ||
    level.includes('Ensino Primário')
  ) {
    return { max: 10, threshold: 5 };
  }
  return { max: 20, threshold: 10 };
}

function roundGrade(val: number): number {
  if (isNaN(val) || val === null || val === undefined) return 0;
  return Math.round(val);
}

function calcMT(
  studentId: string,
  subjectId: string,
  period: string,
  getGrade: PerformanceViewProps['getGrade'],
  level: string
): number {
  if (isExamClass(level) && period === '3º Trimestre') {
    const mt1 = calcMT(studentId, subjectId, '1º Trimestre', getGrade, level);
    const mt2 = calcMT(studentId, subjectId, '2º Trimestre', getGrade, level);
    const mac3 = getGrade(studentId, subjectId, '3º Trimestre', 'MAC');
    return roundGrade((mt1 + mt2 + mac3) / 3);
  }
  const mac = getGrade(studentId, subjectId, period, 'MAC');
  const npt = getGrade(studentId, subjectId, period, 'NPT');
  return roundGrade((mac + npt) / 2);
}

function calcAnnual(
  studentId: string,
  subjectId: string,
  getGrade: PerformanceViewProps['getGrade'],
  level: string
): number {
  const mt1 = calcMT(studentId, subjectId, '1º Trimestre', getGrade, level);
  const mt2 = calcMT(studentId, subjectId, '2º Trimestre', getGrade, level);
  const mt3 = calcMT(studentId, subjectId, '3º Trimestre', getGrade, level);
  if (isExamClass(level)) {
    const en = getGrade(studentId, subjectId, 'Exame', 'Exame') || getGrade(studentId, subjectId, 'Exame', 'NPT') || 0;
    const rec =
      getGrade(studentId, subjectId, 'Recurso', 'REC') ||
      getGrade(studentId, subjectId, 'Recurso', 'Exame') ||
      getGrade(studentId, subjectId, 'Exame', 'REC') ||
      0;
    if (rec > 0) return roundGrade(rec);
    if (en > 0) return roundGrade(0.6 * mt3 + 0.4 * en);
    return roundGrade(mt3);
  }
  return roundGrade((mt1 + mt2 + mt3) / 3);
}

function isFemaleStudent(st: Student): boolean {
  return String(st.gender || '').trim().toUpperCase().startsWith('F');
}

function buildMetrics(
  total: number,
  avaliados: number,
  aprovados: number,
  reprovados: number,
  desistentes: number,
  transferidos: number,
  totalF: number = 0,
  avaliadosF: number = 0,
  aprovadosF: number = 0,
  reprovadosF: number = 0,
  desistentesF: number = 0,
  transferidosF: number = 0
): PerformanceMetrics {
  const naoAvaliados = Math.max(0, total - desistentes - transferidos - avaliados);
  const naoAvaliadosF = Math.max(0, totalF - desistentesF - transferidosF - avaliadosF);
  const taxaAprov = avaliados > 0 ? Number(((aprovados / avaliados) * 100).toFixed(1)) : 0;
  const taxaAprovF = avaliadosF > 0 ? Number(((aprovadosF / avaliadosF) * 100).toFixed(1)) : 0;
  const taxaReprov = avaliados > 0 ? Number(((reprovados / avaliados) * 100).toFixed(1)) : 0;
  const taxaReprovF = avaliadosF > 0 ? Number(((reprovadosF / avaliadosF) * 100).toFixed(1)) : 0;
  const taxaAband = total > 0 ? Number(((desistentes / total) * 100).toFixed(1)) : 0;
  const taxaAbandF = totalF > 0 ? Number(((desistentesF / totalF) * 100).toFixed(1)) : 0;
  return {
    Total_Matriculados: total,
    Total_Matriculados_F: totalF,
    Avaliados: avaliados,
    Avaliados_F: avaliadosF,
    Aprovados: aprovados,
    Aprovados_F: aprovadosF,
    Reprovados: reprovados,
    Reprovados_F: reprovadosF,
    Desistentes: desistentes,
    Desistentes_F: desistentesF,
    Transferidos: transferidos,
    Transferidos_F: transferidosF,
    Nao_Avaliados: naoAvaliados,
    Nao_Avaliados_F: naoAvaliadosF,
    Taxa_Aprovacao: taxaAprov,
    Taxa_Aprovacao_F: taxaAprovF,
    Taxa_Reprovacao: taxaReprov,
    Taxa_Reprovacao_F: taxaReprovF,
    Taxa_Abandono: taxaAband,
    Taxa_Abandono_F: taxaAbandF
  };
}

function formatPct(val: number): string {
  return `${val.toFixed(1).replace('.', ',')}%`;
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
    // ignore storage read error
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

export function PerformanceView({
  classes,
  students,
  grades,
  getGrade,
  schoolSettings,
  schoolSubsystems,
  currentUser,
  showToast
}: PerformanceViewProps) {
  const [periodMode, setPeriodMode] = useState<ViewPeriodMode>('1º Trimestre');
  const [groupBy, setGroupBy] = useState<GroupByMode>('turma');
  const [subsystemFilter, setSubsystemFilter] = useState<string>('Todos');
  const [levelFilter, setLevelFilter] = useState<string>('Todos');
  const [classFilter, setClassFilter] = useState<string>('Todas');
  const [shiftFilter, setShiftFilter] = useState<string>('Todos');
  const [genderFilter, setGenderFilter] = useState<'Todos' | 'M' | 'F'>('Todos');
  const [chartMode, setChartMode] = useState<ChartMode>('taxas');
  const [sortKey, setSortKey] = useState<SortKey>('label');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [detailTarget, setDetailTarget] = useState<
    | { type: 'turma'; row: TurmaRow }
    | { type: 'classe'; row: ClasseRow }
    | null
  >(null);
  const [detailTab, setDetailTab] = useState<'alunos' | 'disciplinas'>('alunos');
  const [detailSearch, setDetailSearch] = useState('');
  const [detailStatusFilter, setDetailStatusFilter] = useState<string>('Todos');

  // Scope classes for teacher role
  const scopedClasses = useMemo(() => {
    const base =
      currentUser?.role === 'Professor' && currentUser.assignedClassIds && currentUser.assignedClassIds.length > 0
        ? classes.filter((c) => currentUser.assignedClassIds?.includes(c.id))
        : classes;
    return [...base].sort((a, b) => {
      const lv = sortLevels(a.level, b.level);
      if (lv !== 0) return lv;
      return a.name.localeCompare(b.name, 'pt', { numeric: true });
    });
  }, [classes, currentUser]);

  const scopedClassIds = useMemo(() => new Set(scopedClasses.map((c) => c.id)), [scopedClasses]);

  const availableSubsystems = useMemo(() => {
    const set = new Set<AngolanEducationSubsystem>(schoolSubsystems || []);
    scopedClasses.forEach((c) => set.add(inferClassSubsystem(c)));
    return ANGOLA_EDUCATION_SUBSYSTEMS.filter((m) => set.size === 0 || set.has(m.id));
  }, [schoolSubsystems, scopedClasses]);

  const availableLevels = useMemo(() => {
    const set = new Set<string>();
    scopedClasses.forEach((c) => {
      if (subsystemFilter !== 'Todos' && inferClassSubsystem(c) !== subsystemFilter) return;
      set.add(c.level);
    });
    return Array.from(set).sort(sortLevels);
  }, [scopedClasses, subsystemFilter]);

  const classOptionsForFilter = useMemo(() => {
    return scopedClasses.filter((c) => {
      if (subsystemFilter !== 'Todos' && inferClassSubsystem(c) !== subsystemFilter) return false;
      if (levelFilter !== 'Todos' && c.level !== levelFilter) return false;
      if (shiftFilter !== 'Todos' && c.shift !== shiftFilter) return false;
      return true;
    });
  }, [scopedClasses, subsystemFilter, levelFilter, shiftFilter]);

  // Pre-index evaluated student & subject pairs in a single O(G) pass
  const gradePresence = useMemo(() => {
    const byStudentPeriod = new Set<string>(); // `${studentId}\0${period}`
    const byStudentAny = new Set<string>(); // `${studentId}`
    const byStudentSubPeriod = new Set<string>(); // `${studentId}\0${subjectId}\0${period}`
    const byStudentSubAny = new Set<string>(); // `${studentId}\0${subjectId}`

    for (let i = 0; i < grades.length; i++) {
      const g = grades[i];
      const hasVal =
        (typeof g.value === 'number' && g.value > 0) ||
        (typeof g.notaExame === 'number' && g.notaExame > 0) ||
        (typeof g.notaRecurso === 'number' && g.notaRecurso > 0);
      if (!hasVal) continue;

      byStudentAny.add(g.studentId);
      byStudentSubAny.add(`${g.studentId}\0${g.subjectId}`);

      if (g.period === '1º Trimestre' || g.period === '2º Trimestre' || g.period === '3º Trimestre') {
        if (typeof g.value === 'number' && g.value > 0) {
          byStudentPeriod.add(`${g.studentId}\0${g.period}`);
          byStudentSubPeriod.add(`${g.studentId}\0${g.subjectId}\0${g.period}`);
        }
      }
    }

    return { byStudentPeriod, byStudentAny, byStudentSubPeriod, byStudentSubAny };
  }, [grades]);

  // Filtered students list
  const scopedStudents = useMemo(() => {
    const isTeacherScoped =
      currentUser?.role === 'Professor' && currentUser.assignedClassIds && currentUser.assignedClassIds.length > 0;
    return students.filter((s) => {
      if (isTeacherScoped && !scopedClassIds.has(s.classId)) return false;
      if (genderFilter !== 'Todos' && s.gender !== genderFilter) return false;
      return true;
    });
  }, [students, currentUser, scopedClassIds, genderFilter]);

  // Core period computation function (returns turmaRows, classeRows, totals)
  const allPeriodData = useMemo(() => {
    const visibleClasses = scopedClasses.filter((c) => {
      if (subsystemFilter !== 'Todos' && inferClassSubsystem(c) !== subsystemFilter) return false;
      if (levelFilter !== 'Todos' && c.level !== levelFilter) return false;
      if (classFilter !== 'Todas' && c.id !== classFilter) return false;
      if (shiftFilter !== 'Todos' && c.shift !== shiftFilter) return false;
      return true;
    });

    const studentsByClass = new Map<string, Student[]>();
    const unassignedStudents: Student[] = [];

    for (let i = 0; i < scopedStudents.length; i++) {
      const st = scopedStudents[i];
      if (!st.classId || !scopedClassIds.has(st.classId)) {
        if (subsystemFilter === 'Todos' && levelFilter === 'Todos' && classFilter === 'Todas' && shiftFilter === 'Todos') {
          unassignedStudents.push(st);
        }
        continue;
      }
      const list = studentsByClass.get(st.classId);
      if (list) list.push(st);
      else studentsByClass.set(st.classId, [st]);
    }

    const computeForPeriod = (period: PerformancePeriod) => {
      const turmaRows: TurmaRow[] = [];
      const classAcc = new Map<
        string,
        {
          turmaCount: number;
          turmaNames: string[];
          total: number;
          totalF: number;
          avaliados: number;
          avaliadosF: number;
          aprovados: number;
          aprovadosF: number;
          reprovados: number;
          reprovadosF: number;
          desistentes: number;
          desistentesF: number;
          transferidos: number;
          transferidosF: number;
          students: StudentEvaluation[];
        }
      >();

      let grandTotal = 0;
      let grandTotalF = 0;
      let grandAvaliados = 0;
      let grandAvaliadosF = 0;
      let grandAprovados = 0;
      let grandAprovadosF = 0;
      let grandReprovados = 0;
      let grandReprovadosF = 0;
      let grandDesistentes = 0;
      let grandDesistentesF = 0;
      let grandTransferidos = 0;
      let grandTransferidosF = 0;

      for (let ci = 0; ci < visibleClasses.length; ci++) {
        const cls = visibleClasses[ci];
        const clsStudents = (studentsByClass.get(cls.id) || []).slice().sort((a, b) => a.name.localeCompare(b.name, 'pt'));
        const subjects = getSubjectsForClass(cls);
        const { threshold, max: maxScale } = getGradeScale(cls.level);

        let totalF = 0;
        let avaliados = 0;
        let avaliadosF = 0;
        let aprovados = 0;
        let aprovadosF = 0;
        let reprovados = 0;
        let reprovadosF = 0;
        let desistentes = 0;
        let desistentesF = 0;
        let transferidos = 0;
        let transferidosF = 0;

        // Per-subject counters
        const subCounters = subjects.map((subject) => ({
          subject,
          avaliados: 0,
          avaliadosF: 0,
          aprovados: 0,
          aprovadosF: 0,
          reprovados: 0,
          reprovadosF: 0,
          desistentes: 0,
          desistentesF: 0,
          transferidos: 0,
          transferidosF: 0
        }));

        const evaluatedList: StudentEvaluation[] = [];

        for (let si = 0; si < clsStudents.length; si++) {
          const st = clsStudents[si];
          const isFem = isFemaleStudent(st);
          if (isFem) totalF++;
          const status = st.enrollmentStatus;

          if (status === 'Desistente') {
            desistentes++;
            if (isFem) desistentesF++;
            for (let k = 0; k < subCounters.length; k++) {
              subCounters[k].desistentes++;
              if (isFem) subCounters[k].desistentesF++;
            }
            evaluatedList.push({
              student: st,
              className: cls.name,
              level: cls.level,
              shift: cls.shift,
              average: null,
              threshold,
              maxScale,
              classification: 'Desistente',
              evaluatedSubjects: 0,
              totalSubjects: subjects.length
            });
            continue;
          }

          if (status === 'Transferido') {
            transferidos++;
            if (isFem) transferidosF++;
            for (let k = 0; k < subCounters.length; k++) {
              subCounters[k].transferidos++;
              if (isFem) subCounters[k].transferidosF++;
            }
            evaluatedList.push({
              student: st,
              className: cls.name,
              level: cls.level,
              shift: cls.shift,
              average: null,
              threshold,
              maxScale,
              classification: 'Transferido',
              evaluatedSubjects: 0,
              totalSubjects: subjects.length
            });
            continue;
          }

          const hasAnyGrade =
            period === 'Anual'
              ? gradePresence.byStudentAny.has(st.id)
              : gradePresence.byStudentPeriod.has(`${st.id}\0${period}`);

          let sumScores = 0;
          let studentEvalSubs = 0;

          if (hasAnyGrade && subjects.length > 0) {
            for (let k = 0; k < subjects.length; k++) {
              const sub = subjects[k];
              const subHasGrade =
                period === 'Anual'
                  ? gradePresence.byStudentSubAny.has(`${st.id}\0${sub}`)
                  : gradePresence.byStudentSubPeriod.has(`${st.id}\0${sub}\0${period}`);

              const score =
                period === 'Anual'
                  ? calcAnnual(st.id, sub, getGrade, cls.level)
                  : calcMT(st.id, sub, period, getGrade, cls.level);

              sumScores += score;

              if (subHasGrade) {
                studentEvalSubs++;
                subCounters[k].avaliados++;
                if (isFem) subCounters[k].avaliadosF++;
                if (score >= threshold) {
                  subCounters[k].aprovados++;
                  if (isFem) subCounters[k].aprovadosF++;
                } else {
                  subCounters[k].reprovados++;
                  if (isFem) subCounters[k].reprovadosF++;
                }
              }
            }
          }

          if (!hasAnyGrade || subjects.length === 0) {
            evaluatedList.push({
              student: st,
              className: cls.name,
              level: cls.level,
              shift: cls.shift,
              average: null,
              threshold,
              maxScale,
              classification: 'Não Avaliado',
              evaluatedSubjects: 0,
              totalSubjects: subjects.length
            });
            continue;
          }

          const avg = sumScores / subjects.length;
          avaliados++;
          if (isFem) avaliadosF++;
          const isApproved = avg >= threshold;
          if (isApproved) {
            aprovados++;
            if (isFem) aprovadosF++;
          } else {
            reprovados++;
            if (isFem) reprovadosF++;
          }

          evaluatedList.push({
            student: st,
            className: cls.name,
            level: cls.level,
            shift: cls.shift,
            average: Number(avg.toFixed(1)),
            threshold,
            maxScale,
            classification: isApproved ? 'Aprovado' : 'Reprovado',
            evaluatedSubjects: studentEvalSubs,
            totalSubjects: subjects.length
          });
        }

        const total = clsStudents.length;
        const metrics = buildMetrics(
          total,
          avaliados,
          aprovados,
          reprovados,
          desistentes,
          transferidos,
          totalF,
          avaliadosF,
          aprovadosF,
          reprovadosF,
          desistentesF,
          transferidosF
        );

        const subjectBreakdown = subCounters.map((sc) => ({
          subject: sc.subject,
          ...buildMetrics(
            total,
            sc.avaliados,
            sc.aprovados,
            sc.reprovados,
            sc.desistentes,
            sc.transferidos,
            totalF,
            sc.avaliadosF,
            sc.aprovadosF,
            sc.reprovadosF,
            sc.desistentesF,
            sc.transferidosF
          )
        }));

        turmaRows.push({
          id: cls.id,
          name: cls.name,
          level: cls.level,
          shift: cls.shift,
          room: cls.room,
          course: cls.course,
          students: evaluatedList,
          subjectBreakdown,
          ...metrics
        });

        const existingLvl = classAcc.get(cls.level);
        if (existingLvl) {
          existingLvl.turmaCount += 1;
          existingLvl.turmaNames.push(cls.name);
          existingLvl.total += total;
          existingLvl.totalF += totalF;
          existingLvl.avaliados += avaliados;
          existingLvl.avaliadosF += avaliadosF;
          existingLvl.aprovados += aprovados;
          existingLvl.aprovadosF += aprovadosF;
          existingLvl.reprovados += reprovados;
          existingLvl.reprovadosF += reprovadosF;
          existingLvl.desistentes += desistentes;
          existingLvl.desistentesF += desistentesF;
          existingLvl.transferidos += transferidos;
          existingLvl.transferidosF += transferidosF;
          existingLvl.students.push(...evaluatedList);
        } else {
          classAcc.set(cls.level, {
            turmaCount: 1,
            turmaNames: [cls.name],
            total,
            totalF,
            avaliados,
            avaliadosF,
            aprovados,
            aprovadosF,
            reprovados,
            reprovadosF,
            desistentes,
            desistentesF,
            transferidos,
            transferidosF,
            students: [...evaluatedList]
          });
        }

        grandTotal += total;
        grandTotalF += totalF;
        grandAvaliados += avaliados;
        grandAvaliadosF += avaliadosF;
        grandAprovados += aprovados;
        grandAprovadosF += aprovadosF;
        grandReprovados += reprovados;
        grandReprovadosF += reprovadosF;
        grandDesistentes += desistentes;
        grandDesistentesF += desistentesF;
        grandTransferidos += transferidos;
        grandTransferidosF += transferidosF;
      }

      if (unassignedStudents.length > 0) {
        let totalF = 0;
        let des = 0;
        let desF = 0;
        let trans = 0;
        let transF = 0;
        const list: StudentEvaluation[] = unassignedStudents.map((st) => {
          const isFem = isFemaleStudent(st);
          if (isFem) totalF++;
          const isDes = st.enrollmentStatus === 'Desistente';
          const isTrans = st.enrollmentStatus === 'Transferido';
          if (isDes) {
            des++;
            if (isFem) desF++;
          }
          if (isTrans) {
            trans++;
            if (isFem) transF++;
          }
          return {
            student: st,
            className: 'Sem Turma',
            level: 'Sem Turma',
            shift: '—',
            average: null,
            threshold: 10,
            maxScale: 20,
            classification: isDes ? 'Desistente' : isTrans ? 'Transferido' : 'Não Avaliado',
            evaluatedSubjects: 0,
            totalSubjects: 0
          };
        });
        const total = unassignedStudents.length;
        const m = buildMetrics(total, 0, 0, 0, des, trans, totalF, 0, 0, 0, desF, transF);
        turmaRows.push({
          id: '__unassigned__',
          name: 'Sem Turma Atribuída',
          level: 'Sem Turma',
          shift: '—',
          room: '—',
          isUnassigned: true,
          students: list,
          subjectBreakdown: [],
          ...m
        });
        classAcc.set('Sem Turma', {
          turmaCount: 0,
          turmaNames: ['Sem Turma Atribuída'],
          total,
          totalF,
          avaliados: 0,
          avaliadosF: 0,
          aprovados: 0,
          aprovadosF: 0,
          reprovados: 0,
          reprovadosF: 0,
          desistentes: des,
          desistentesF: desF,
          transferidos: trans,
          transferidosF: transF,
          students: list
        });
        grandTotal += total;
        grandTotalF += totalF;
        grandDesistentes += des;
        grandDesistentesF += desF;
        grandTransferidos += trans;
        grandTransferidosF += transF;
      }

      const classeRows: ClasseRow[] = Array.from(classAcc.entries())
        .sort(([la], [lb]) => sortLevels(la, lb))
        .map(([level, acc]) => ({
          level,
          turmaCount: acc.turmaCount,
          turmaNames: acc.turmaNames,
          students: acc.students,
          ...buildMetrics(
            acc.total,
            acc.avaliados,
            acc.aprovados,
            acc.reprovados,
            acc.desistentes,
            acc.transferidos,
            acc.totalF,
            acc.avaliadosF,
            acc.aprovadosF,
            acc.reprovadosF,
            acc.desistentesF,
            acc.transferidosF
          )
        }));

      const totals = buildMetrics(
        grandTotal,
        grandAvaliados,
        grandAprovados,
        grandReprovados,
        grandDesistentes,
        grandTransferidos,
        grandTotalF,
        grandAvaliadosF,
        grandAprovadosF,
        grandReprovadosF,
        grandDesistentesF,
        grandTransferidosF
      );

      return { turmaRows, classeRows, totals };
    };

    return {
      '1º Trimestre': computeForPeriod('1º Trimestre'),
      '2º Trimestre': computeForPeriod('2º Trimestre'),
      '3º Trimestre': computeForPeriod('3º Trimestre'),
      Anual: computeForPeriod('Anual')
    };
  }, [scopedClasses, scopedClassIds, scopedStudents, subsystemFilter, levelFilter, classFilter, shiftFilter, gradePresence, getGrade]);

  const activePeriod: PerformancePeriod = periodMode === 'Comparativo' ? 'Anual' : periodMode;
  const activeData = allPeriodData[activePeriod];

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'label' ? 'asc' : 'desc');
    }
  };

  const sortedTurmaRows = useMemo(() => {
    const rows = [...activeData.turmaRows];
    rows.sort((a, b) => {
      if (sortKey === 'label') {
        const lv = sortLevels(a.level, b.level);
        const cmp = lv !== 0 ? lv : a.name.localeCompare(b.name, 'pt', { numeric: true });
        return sortDir === 'asc' ? cmp : -cmp;
      }
      const diff = a[sortKey] - b[sortKey];
      return sortDir === 'asc' ? diff : -diff;
    });
    return rows;
  }, [activeData.turmaRows, sortKey, sortDir]);

  const sortedClasseRows = useMemo(() => {
    const rows = [...activeData.classeRows];
    rows.sort((a, b) => {
      if (sortKey === 'label') {
        const cmp = sortLevels(a.level, b.level);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      const diff = a[sortKey] - b[sortKey];
      return sortDir === 'asc' ? diff : -diff;
    });
    return rows;
  }, [activeData.classeRows, sortKey, sortDir]);

  // Period evolution data for chart & comparative table
  const evolutionData = useMemo(
    () =>
      PERIODS.map((p) => ({
        periodo: p === 'Anual' ? 'Anual' : p.replace(' Trimestre', ' T.'),
        periodoCompleto: p,
        ...allPeriodData[p].totals
      })),
    [allPeriodData]
  );

  // Bar chart data (by turma or classe)
  const groupChartData = useMemo(() => {
    if (groupBy === 'classe') {
      return sortedClasseRows
        .filter((r) => r.level !== 'Sem Turma')
        .map((r) => ({
          name: r.level.replace(' Classe', 'ª').replace('ªª', 'ª'),
          fullName: r.level,
          Aprovados: r.Aprovados,
          Aprovados_F: r.Aprovados_F,
          Reprovados: r.Reprovados,
          Reprovados_F: r.Reprovados_F,
          Desistentes: r.Desistentes,
          Desistentes_F: r.Desistentes_F,
          Transferidos: r.Transferidos,
          Transferidos_F: r.Transferidos_F,
          Taxa_Aprovacao: r.Taxa_Aprovacao,
          Taxa_Aprovacao_F: r.Taxa_Aprovacao_F,
          Taxa_Reprovacao: r.Taxa_Reprovacao,
          Taxa_Reprovacao_F: r.Taxa_Reprovacao_F,
          Taxa_Abandono: r.Taxa_Abandono,
          Taxa_Abandono_F: r.Taxa_Abandono_F
        }));
    }
    return sortedTurmaRows
      .filter((r) => !r.isUnassigned)
      .slice(0, 18)
      .map((r) => ({
        name: r.name.replace(' Classe - ', 'ª ').replace(' Classe ', 'ª '),
        fullName: `${r.name} (${r.shift})`,
        Aprovados: r.Aprovados,
        Aprovados_F: r.Aprovados_F,
        Reprovados: r.Reprovados,
        Reprovados_F: r.Reprovados_F,
        Desistentes: r.Desistentes,
        Desistentes_F: r.Desistentes_F,
        Transferidos: r.Transferidos,
        Transferidos_F: r.Transferidos_F,
        Taxa_Aprovacao: r.Taxa_Aprovacao,
        Taxa_Aprovacao_F: r.Taxa_Aprovacao_F,
        Taxa_Reprovacao: r.Taxa_Reprovacao,
        Taxa_Reprovacao_F: r.Taxa_Reprovacao_F,
        Taxa_Abandono: r.Taxa_Abandono,
        Taxa_Abandono_F: r.Taxa_Abandono_F
      }));
  }, [groupBy, sortedClasseRows, sortedTurmaRows]);

  // Comparative matrix rows (1T, 2T, 3T, Anual per turma or classe)
  const comparativeMatrix = useMemo(() => {
    if (groupBy === 'classe') {
      return allPeriodData.Anual.classeRows.map((base) => {
        const byP = (p: PerformancePeriod) =>
          allPeriodData[p].classeRows.find((r) => r.level === base.level) || base;
        return {
          key: base.level,
          label: base.level,
          meta: base.turmaCount === 1 ? '1 turma' : `${base.turmaCount} turmas`,
          Total_Matriculados: base.Total_Matriculados,
          Total_Matriculados_F: base.Total_Matriculados_F,
          Desistentes: base.Desistentes,
          Desistentes_F: base.Desistentes_F,
          Transferidos: base.Transferidos,
          Transferidos_F: base.Transferidos_F,
          Taxa_Abandono: base.Taxa_Abandono,
          Taxa_Abandono_F: base.Taxa_Abandono_F,
          t1: byP('1º Trimestre'),
          t2: byP('2º Trimestre'),
          t3: byP('3º Trimestre'),
          anual: byP('Anual')
        };
      });
    }
    return allPeriodData.Anual.turmaRows.map((base) => {
      const byP = (p: PerformancePeriod) =>
        allPeriodData[p].turmaRows.find((r) => r.id === base.id) || base;
      return {
        key: base.id,
        label: base.name,
        meta: `${base.level} · ${base.shift}`,
        Total_Matriculados: base.Total_Matriculados,
        Total_Matriculados_F: base.Total_Matriculados_F,
        Desistentes: base.Desistentes,
        Desistentes_F: base.Desistentes_F,
        Transferidos: base.Transferidos,
        Transferidos_F: base.Transferidos_F,
        Taxa_Abandono: base.Taxa_Abandono,
        Taxa_Abandono_F: base.Taxa_Abandono_F,
        t1: byP('1º Trimestre'),
        t2: byP('2º Trimestre'),
        t3: byP('3º Trimestre'),
        anual: byP('Anual')
      };
    });
  }, [allPeriodData, groupBy]);

  // Export to Excel (.xlsx) with MF and F columns for every indicator
  const handleExportExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      const buildMetricCols = (m: PerformanceMetrics) => ({
        Total_Matriculados_MF: m.Total_Matriculados,
        Total_Matriculados_F: m.Total_Matriculados_F,
        Avaliados_MF: m.Avaliados,
        Avaliados_F: m.Avaliados_F,
        Aprovados_MF: m.Aprovados,
        Aprovados_F: m.Aprovados_F,
        Reprovados_MF: m.Reprovados,
        Reprovados_F: m.Reprovados_F,
        Desistentes_MF: m.Desistentes,
        Desistentes_F: m.Desistentes_F,
        Transferidos_MF: m.Transferidos,
        Transferidos_F: m.Transferidos_F,
        Taxa_Aprovacao_MF: `${m.Taxa_Aprovacao.toFixed(1)}%`,
        Taxa_Aprovacao_F: `${m.Taxa_Aprovacao_F.toFixed(1)}%`,
        Taxa_Reprovacao_MF: `${m.Taxa_Reprovacao.toFixed(1)}%`,
        Taxa_Reprovacao_F: `${m.Taxa_Reprovacao_F.toFixed(1)}%`,
        Taxa_Abandono_MF: `${m.Taxa_Abandono.toFixed(1)}%`,
        Taxa_Abandono_F: `${m.Taxa_Abandono_F.toFixed(1)}%`
      });

      const resumoSheetData = PERIODS.map((p) => ({
        Periodo: p,
        ...buildMetricCols(allPeriodData[p].totals)
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumoSheetData), 'Resumo_Periodos');

      const mapTurmaRow = (r: TurmaRow, periodo: string) => ({
        Periodo: periodo,
        Turma: r.name,
        Classe: r.level,
        Turno: r.shift,
        ...buildMetricCols(r)
      });

      const mapClasseRow = (r: ClasseRow, periodo: string) => ({
        Periodo: periodo,
        Classe: r.level,
        Turmas: r.turmaCount,
        ...buildMetricCols(r)
      });

      const turmaRowsExport = [
        ...sortedTurmaRows.map((r) => mapTurmaRow(r, activePeriod)),
        {
          Periodo: activePeriod,
          Turma: 'TOTAL GERAL',
          Classe: '—',
          Turno: '—',
          ...buildMetricCols(activeData.totals)
        }
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(turmaRowsExport), 'Por_Turma');

      const classeRowsExport = [
        ...sortedClasseRows.map((r) => mapClasseRow(r, activePeriod)),
        {
          Periodo: activePeriod,
          Classe: 'TOTAL GERAL',
          Turmas: activeData.turmaRows.filter((t) => !t.isUnassigned).length,
          ...buildMetricCols(activeData.totals)
        }
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(classeRowsExport), 'Por_Classe');

      const allTurmasAllPeriods = PERIODS.flatMap((p) =>
        allPeriodData[p].turmaRows.map((r) => mapTurmaRow(r, p))
      );
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(allTurmasAllPeriods), 'Completo_Turmas');

      const allClassesAllPeriods = PERIODS.flatMap((p) =>
        allPeriodData[p].classeRows.map((r) => mapClasseRow(r, p))
      );
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(allClassesAllPeriods), 'Completo_Classes');

      const safePeriod = periodMode.replace(/[^a-zA-Z0-9]/g, '_');
      const fileName = `Mapa_Aproveitamento_${safePeriod}_${(schoolSettings.anoLectivo || 'Ano').replace(/\//g, '-')}.xlsx`;
      XLSX.writeFile(wb, fileName);
      showToast?.('Mapa de aproveitamento exportado para Excel com sucesso!', 'success');
    } catch (err) {
      console.error('Erro ao exportar Excel:', err);
      showToast?.('Não foi possível exportar o ficheiro Excel.', 'error');
    }
  };

  // Export Official PDF (with Angola insignia above header & registered signatures underneath)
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
          // ignore draw image error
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
      doc.line(10, 37.8 + extraY, pageWidth - 10, 37.8 + extraY);

      const titleText =
        periodMode === 'Comparativo'
          ? `MAPA COMPARATIVO DE APROVEITAMENTO ESCOLAR (${groupBy === 'classe' ? 'POR CLASSE' : 'POR TURMA'})`
          : `MAPA DE APROVEITAMENTO ESCOLAR — ${periodMode.toUpperCase()} (${groupBy === 'classe' ? 'POR CLASSE' : 'POR TURMA'})`;

      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(titleText, pageWidth / 2, 43.2 + extraY, { align: 'center' });

      const filterParts = [
        `Ano Lectivo: ${schoolSettings.anoLectivo || '—'}`,
        `Classe: ${levelFilter}`,
        `Turno: ${shiftFilter}`,
        `Género: ${genderFilter === 'Todos' ? 'Todos (MF e F)' : genderFilter === 'M' ? 'Masculino' : 'Feminino'}`,
        `Emissão: ${new Date().toLocaleDateString('pt-PT')}`
      ];
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(71, 85, 105);
      doc.text(filterParts.join('   |   '), pageWidth / 2, 47.6 + extraY, { align: 'center' });

      const mfSubHeaders = Array.from({ length: 9 }, () => ['MF', 'F']).flat();
      const indicatorHeaders = [
        { content: 'Matricul.', colSpan: 2 },
        { content: 'Avaliados', colSpan: 2 },
        { content: 'Aprovados', colSpan: 2 },
        { content: 'Reprovados', colSpan: 2 },
        { content: 'Desist.', colSpan: 2 },
        { content: 'Transf.', colSpan: 2 },
        { content: 'Tx. Aprov.', colSpan: 2 },
        { content: 'Tx. Repr.', colSpan: 2 },
        { content: 'Tx. Aband.', colSpan: 2 }
      ];

      const metricCells = (m: PerformanceMetrics) => [
        m.Total_Matriculados,
        m.Total_Matriculados_F,
        m.Avaliados,
        m.Avaliados_F,
        m.Aprovados,
        m.Aprovados_F,
        m.Reprovados,
        m.Reprovados_F,
        m.Desistentes,
        m.Desistentes_F,
        m.Transferidos,
        m.Transferidos_F,
        formatPct(m.Taxa_Aprovacao),
        formatPct(m.Taxa_Aprovacao_F),
        formatPct(m.Taxa_Reprovacao),
        formatPct(m.Taxa_Reprovacao_F),
        formatPct(m.Taxa_Abandono),
        formatPct(m.Taxa_Abandono_F)
      ];

      if (periodMode === 'Comparativo') {
        autoTable(doc, {
          startY: 51,
          head: [[{ content: 'Período', rowSpan: 2 }, ...indicatorHeaders], mfSubHeaders],
          body: PERIODS.map((p) => [p, ...metricCells(allPeriodData[p].totals)]),
          theme: 'grid',
          styles: { fontSize: 6.4, halign: 'center', cellPadding: 1.7, textColor: [30, 41, 59] },
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 6.2 },
          columnStyles: { 0: { halign: 'left', fontStyle: 'bold', cellWidth: 24 } },
          margin: { left: 10, right: 10 }
        });

        const nextY = ((doc as any).lastAutoTable?.finalY || 82) + 7;
        const fmtPair = (mf: number | string, f: number | string) => `${mf} / ${f}`;
        autoTable(doc, {
          startY: nextY,
          head: [
            [
              { content: groupBy === 'classe' ? 'Classe' : 'Turma', rowSpan: 2 },
              { content: 'Matr. (MF/F)', rowSpan: 2 },
              { content: 'Des. (MF/F)', rowSpan: 2 },
              { content: 'Trans. (MF/F)', rowSpan: 2 },
              { content: 'Tx. Ab. (MF/F)', rowSpan: 2 },
              { content: '1º Trimestre (MF / F)', colSpan: 3 },
              { content: '2º Trimestre (MF / F)', colSpan: 3 },
              { content: '3º Trimestre (MF / F)', colSpan: 3 },
              { content: 'Anual (MF / F)', colSpan: 3 }
            ],
            [
              'Aval.',
              'Apr.',
              'Tx. Apr.',
              'Aval.',
              'Apr.',
              'Tx. Apr.',
              'Aval.',
              'Apr.',
              'Tx. Apr.',
              'Aval.',
              'Apr.',
              'Tx. Apr.'
            ]
          ],
          body: comparativeMatrix.map((row) => [
            row.label,
            fmtPair(row.Total_Matriculados, row.Total_Matriculados_F),
            fmtPair(row.Desistentes, row.Desistentes_F),
            fmtPair(row.Transferidos, row.Transferidos_F),
            fmtPair(formatPct(row.Taxa_Abandono), formatPct(row.Taxa_Abandono_F)),
            fmtPair(row.t1.Avaliados, row.t1.Avaliados_F),
            fmtPair(row.t1.Aprovados, row.t1.Aprovados_F),
            fmtPair(formatPct(row.t1.Taxa_Aprovacao), formatPct(row.t1.Taxa_Aprovacao_F)),
            fmtPair(row.t2.Avaliados, row.t2.Avaliados_F),
            fmtPair(row.t2.Aprovados, row.t2.Aprovados_F),
            fmtPair(formatPct(row.t2.Taxa_Aprovacao), formatPct(row.t2.Taxa_Aprovacao_F)),
            fmtPair(row.t3.Avaliados, row.t3.Avaliados_F),
            fmtPair(row.t3.Aprovados, row.t3.Aprovados_F),
            fmtPair(formatPct(row.t3.Taxa_Aprovacao), formatPct(row.t3.Taxa_Aprovacao_F)),
            fmtPair(row.anual.Avaliados, row.anual.Avaliados_F),
            fmtPair(row.anual.Aprovados, row.anual.Aprovados_F),
            fmtPair(formatPct(row.anual.Taxa_Aprovacao), formatPct(row.anual.Taxa_Aprovacao_F))
          ]),
          theme: 'grid',
          styles: { fontSize: 6.2, halign: 'center', cellPadding: 1.5, textColor: [30, 41, 59] },
          headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 6 },
          columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
          margin: { left: 10, right: 10 }
        });
      } else {
        const isClasse = groupBy === 'classe';
        const head = isClasse
          ? [
              [
                { content: 'Nº', rowSpan: 2 },
                { content: 'Classe', rowSpan: 2 },
                { content: 'Turmas', rowSpan: 2 },
                ...indicatorHeaders
              ],
              mfSubHeaders
            ]
          : [
              [
                { content: 'Nº', rowSpan: 2 },
                { content: 'Turma', rowSpan: 2 },
                { content: 'Classe', rowSpan: 2 },
                { content: 'Turno', rowSpan: 2 },
                ...indicatorHeaders
              ],
              mfSubHeaders
            ];

        const body = isClasse
          ? sortedClasseRows.map((r, idx) => [idx + 1, r.level, r.turmaCount, ...metricCells(r)])
          : sortedTurmaRows.map((r, idx) => [idx + 1, r.name, r.level, r.shift, ...metricCells(r)]);

        const t = activeData.totals;
        const foot = isClasse
          ? [['', 'TOTAL GERAL', activeData.turmaRows.filter((tr) => !tr.isUnassigned).length, ...metricCells(t)]]
          : [['', 'TOTAL GERAL', '—', '—', ...metricCells(t)]];

        autoTable(doc, {
          startY: 51,
          head,
          body,
          foot,
          theme: 'grid',
          styles: { fontSize: 6.2, halign: 'center', cellPadding: 1.6, textColor: [30, 41, 59] },
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 5.9 },
          footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 6.2 },
          columnStyles: {
            0: { cellWidth: 7 },
            1: { halign: 'left', fontStyle: 'bold', cellWidth: isClasse ? 26 : 25 },
            ...(isClasse ? { 2: { cellWidth: 11 } } : { 2: { halign: 'left', cellWidth: 17 }, 3: { cellWidth: 12 } })
          },
          margin: { left: 10, right: 10 }
        });
      }

      let finalY = ((doc as any).lastAutoTable?.finalY || 120) + 5;
      doc.setFont('Helvetica', 'italic');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(
        'MF = Masculino + Feminino (Total)   |   F = Feminino   |   Taxa Aprovação = (Aprovados ÷ Avaliados) × 100   |   Taxa Reprovação = (Reprovados ÷ Avaliados) × 100   |   Taxa Abandono = (Desistentes ÷ Matriculados) × 100',
        10,
        finalY
      );

      // Signatures block
      let sigY = finalY + 12;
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

      // Page numbers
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

      const safePeriod = periodMode.replace(/[^a-zA-Z0-9]/g, '_');
      doc.save(`Mapa_Aproveitamento_${safePeriod}_${groupBy}.pdf`);
      showToast?.('PDF oficial do mapa de aproveitamento gerado!', 'success');
    } catch (err) {
      console.error('Erro ao gerar PDF:', err);
      showToast?.('Não foi possível gerar o PDF.', 'error');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown size={12} className="text-neutral-300 shrink-0" />;
    return sortDir === 'asc' ? (
      <ArrowUp size={12} className="text-slate-900 shrink-0" />
    ) : (
      <ArrowDown size={12} className="text-slate-900 shrink-0" />
    );
  };

  const t = activeData.totals;

  const filteredDetailStudents = useMemo(() => {
    if (!detailTarget) return [];
    const q = detailSearch.trim().toLowerCase();
    return detailTarget.row.students.filter((ev) => {
      if (detailStatusFilter !== 'Todos' && ev.classification !== detailStatusFilter) return false;
      if (q && !ev.student.name.toLowerCase().includes(q) && !ev.className.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [detailTarget, detailSearch, detailStatusFilter]);

  return (
    <div className="space-y-6">
      {/* Print-Only Official Angolan Document Header */}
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
          Mapa de Aproveitamento Escolar — {periodMode === 'Comparativo' ? 'Comparativo Trimestral e Anual' : periodMode} ({groupBy === 'classe' ? 'Por Classe' : 'Por Turma'})
        </h2>
        <p className="text-[11px] text-neutral-600 mt-1">
          Ano Lectivo: {schoolSettings.anoLectivo || '—'} · Classe: {levelFilter} · Turno: {shiftFilter} · Emitido em {new Date().toLocaleDateString('pt-PT')}
        </p>
      </div>

      {/* Primary Controls & Export Bar */}
      <div className="no-print bg-white border border-neutral-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          {/* Period Segmented Selector */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-neutral-100 rounded-xl w-fit">
            {(['1º Trimestre', '2º Trimestre', '3º Trimestre', 'Anual', 'Comparativo'] as ViewPeriodMode[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriodMode(p)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  periodMode === p
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                {p === 'Comparativo' ? 'Comparativo (1T–Anual)' : p}
              </button>
            ))}
          </div>

          {/* Export Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800 transition-colors cursor-pointer"
            >
              <FileSpreadsheet size={15} className="text-emerald-700" />
              Exportar Excel
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <FileDown size={15} />
              Exportar PDF Oficial
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 transition-colors cursor-pointer"
              title="Imprimir mapa"
            >
              <Printer size={15} />
              Imprimir
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-neutral-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Grouping Toggle */}
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-neutral-500">Agrupar:</span>
            <div className="inline-flex items-center gap-1 p-1 bg-neutral-100 rounded-lg">
              <button
                type="button"
                onClick={() => setGroupBy('turma')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  groupBy === 'turma' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                Por Turma
              </button>
              <button
                type="button"
                onClick={() => setGroupBy('classe')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  groupBy === 'classe' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                Por Classe
              </button>
            </div>
          </div>

          {/* Scope Filters */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <select
                value={subsystemFilter}
                onChange={(e) => {
                  setSubsystemFilter(e.target.value);
                  setLevelFilter('Todos');
                  setClassFilter('Todas');
                }}
                aria-label="Filtrar por subsistema"
                className="appearance-none pl-3 pr-8 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-800 outline-none focus:border-emerald-600 cursor-pointer"
              >
                <option value="Todos">Todos os Subsistemas</option>
                {availableSubsystems.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.shortName}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
            </div>

            <div className="relative">
              <select
                value={levelFilter}
                onChange={(e) => {
                  setLevelFilter(e.target.value);
                  setClassFilter('Todas');
                }}
                aria-label="Filtrar por classe"
                className="appearance-none pl-3 pr-8 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-800 outline-none focus:border-emerald-600 cursor-pointer"
              >
                <option value="Todos">Todas as Classes</option>
                {availableLevels.map((lv) => (
                  <option key={lv} value={lv}>
                    {lv}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
            </div>

            <div className="relative">
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                aria-label="Filtrar por turma"
                className="appearance-none pl-3 pr-8 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-800 outline-none focus:border-emerald-600 cursor-pointer max-w-[200px]"
              >
                <option value="Todas">Todas as Turmas</option>
                {classOptionsForFilter.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.shift})
                  </option>
                ))}
              </select>
              <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
            </div>

            <div className="relative">
              <select
                value={shiftFilter}
                onChange={(e) => {
                  setShiftFilter(e.target.value);
                  setClassFilter('Todas');
                }}
                aria-label="Filtrar por turno"
                className="appearance-none pl-3 pr-8 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-800 outline-none focus:border-emerald-600 cursor-pointer"
              >
                <option value="Todos">Todos os Turnos</option>
                <option value="Manhã">Manhã</option>
                <option value="Tarde">Tarde</option>
                <option value="Noite">Noite</option>
              </select>
              <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
            </div>

            <div className="relative">
              <select
                value={genderFilter}
                onChange={(e) => setGenderFilter(e.target.value as 'Todos' | 'M' | 'F')}
                aria-label="Filtrar por género"
                className="appearance-none pl-3 pr-8 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-800 outline-none focus:border-emerald-600 cursor-pointer"
              >
                <option value="Todos">Género: Todos</option>
                <option value="M">Masculino</option>
                <option value="F">Feminino</option>
              </select>
              <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
            </div>

            {(subsystemFilter !== 'Todos' || levelFilter !== 'Todos' || classFilter !== 'Todas' || shiftFilter !== 'Todos' || genderFilter !== 'Todos') && (
              <button
                type="button"
                onClick={() => {
                  setSubsystemFilter('Todos');
                  setLevelFilter('Todos');
                  setClassFilter('Todas');
                  setShiftFilter('Todos');
                  setGenderFilter('Todos');
                }}
                className="px-2.5 py-2 text-xs font-semibold text-neutral-500 hover:text-neutral-900 transition-colors cursor-pointer"
              >
                Limpar
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Unified Summary Band — All 9 Indicators (MF & F) */}
      <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-neutral-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-neutral-900">
              Síntese do Aproveitamento · {activePeriod}
            </h3>
            <span className="text-[11px] font-medium text-neutral-500">
              (MF = Masculino + Feminino · F = Feminino)
            </span>
          </div>
          <div className="text-xs text-neutral-500 flex flex-wrap items-center gap-2 tabular-nums">
            <span>{activeData.classeRows.filter((r) => r.level !== 'Sem Turma').length} classes</span>
            <span aria-hidden="true">·</span>
            <span>{activeData.turmaRows.filter((r) => !r.isUnassigned).length} turmas</span>
            {t.Nao_Avaliados > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-700 font-medium">
                  {t.Nao_Avaliados} {t.Nao_Avaliados === 1 ? 'aluno sem notas' : 'alunos sem notas'} (F: {t.Nao_Avaliados_F})
                </span>
              </>
            )}
          </div>
        </div>

        {/* 3 Primary Percentage Rates (MF & F) */}
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-neutral-100 border-b border-neutral-100">
          <div className="p-5" title="Taxa_Aprovacao (MF e F)">
            <span className="text-xs font-medium text-neutral-500">Taxa de Aprovação</span>
            <div className="mt-1.5 flex items-baseline justify-between gap-4">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400 block">MF</span>
                <p className="text-3xl font-bold text-emerald-700 font-mono tabular-nums">
                  {formatPct(t.Taxa_Aprovacao)}
                </p>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400 block">F</span>
                <p className="text-xl font-bold text-emerald-600 font-mono tabular-nums">
                  {formatPct(t.Taxa_Aprovacao_F)}
                </p>
              </div>
            </div>
            <div className="w-full h-1.5 bg-neutral-100 rounded-full overflow-hidden mt-3">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, t.Taxa_Aprovacao)}%` }}
              />
            </div>
            <p className="text-xs text-neutral-500 tabular-nums mt-2">
              MF: {t.Aprovados}/{t.Avaliados} avaliados · F: {t.Aprovados_F}/{t.Avaliados_F}
            </p>
          </div>

          <div className="p-5" title="Taxa_Reprovacao (MF e F)">
            <span className="text-xs font-medium text-neutral-500">Taxa de Reprovação</span>
            <div className="mt-1.5 flex items-baseline justify-between gap-4">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400 block">MF</span>
                <p className="text-3xl font-bold text-rose-700 font-mono tabular-nums">
                  {formatPct(t.Taxa_Reprovacao)}
                </p>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400 block">F</span>
                <p className="text-xl font-bold text-rose-600 font-mono tabular-nums">
                  {formatPct(t.Taxa_Reprovacao_F)}
                </p>
              </div>
            </div>
            <div className="w-full h-1.5 bg-neutral-100 rounded-full overflow-hidden mt-3">
              <div
                className="h-full bg-rose-600 rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, t.Taxa_Reprovacao)}%` }}
              />
            </div>
            <p className="text-xs text-neutral-500 tabular-nums mt-2">
              MF: {t.Reprovados}/{t.Avaliados} avaliados · F: {t.Reprovados_F}/{t.Avaliados_F}
            </p>
          </div>

          <div className="p-5" title="Taxa_Abandono (MF e F)">
            <span className="text-xs font-medium text-neutral-500">Taxa de Abandono</span>
            <div className="mt-1.5 flex items-baseline justify-between gap-4">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400 block">MF</span>
                <p className="text-3xl font-bold text-amber-700 font-mono tabular-nums">
                  {formatPct(t.Taxa_Abandono)}
                </p>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400 block">F</span>
                <p className="text-xl font-bold text-amber-600 font-mono tabular-nums">
                  {formatPct(t.Taxa_Abandono_F)}
                </p>
              </div>
            </div>
            <div className="w-full h-1.5 bg-neutral-100 rounded-full overflow-hidden mt-3">
              <div
                className="h-full bg-amber-500 rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, t.Taxa_Abandono)}%` }}
              />
            </div>
            <p className="text-xs text-neutral-500 tabular-nums mt-2">
              MF: {t.Desistentes}/{t.Total_Matriculados} matriculados · F: {t.Desistentes_F}/{t.Total_Matriculados_F}
            </p>
          </div>
        </div>

        {/* 6 Count Indicators (MF & F) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-neutral-100">
          {[
            { label: 'Total Matriculados', code: 'Total_Matriculados', mf: t.Total_Matriculados, f: t.Total_Matriculados_F, color: 'text-neutral-900' },
            { label: 'Avaliados', code: 'Avaliados', mf: t.Avaliados, f: t.Avaliados_F, color: 'text-slate-800' },
            { label: 'Aprovados', code: 'Aprovados', mf: t.Aprovados, f: t.Aprovados_F, color: 'text-emerald-700' },
            { label: 'Reprovados', code: 'Reprovados', mf: t.Reprovados, f: t.Reprovados_F, color: 'text-rose-700' },
            { label: 'Desistentes', code: 'Desistentes', mf: t.Desistentes, f: t.Desistentes_F, color: 'text-amber-700' },
            { label: 'Transferidos', code: 'Transferidos', mf: t.Transferidos, f: t.Transferidos_F, color: 'text-indigo-700' }
          ].map((item) => (
            <div key={item.code} title={`${item.code} (MF e F)`} className="px-4 py-3.5">
              <p className="text-xs font-medium text-neutral-500 truncate">{item.label}</p>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <div>
                  <span className="text-[10px] font-semibold text-neutral-400 uppercase block">MF</span>
                  <span className={`text-xl font-bold font-mono tabular-nums ${item.color}`}>{item.mf}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-semibold text-neutral-400 uppercase block">F</span>
                  <span className="text-base font-semibold font-mono tabular-nums text-neutral-700">{item.f}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main Content: Single Period OR Comparative */}
      {periodMode === 'Comparativo' ? (
        <div className="space-y-6">
          {/* Period-by-Period Summary Table (MF & F) */}
          <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-100">
              <h3 className="text-sm font-bold text-neutral-900">
                Resumo Comparativo por Período (Trimestral e Anual)
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Todos os indicadores desagregados em MF (Total) e F (Feminino)
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[1180px]">
                <thead>
                  <tr className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-700">
                    <th rowSpan={2} className="px-5 py-3 border-r border-neutral-200">Período</th>
                    {[
                      'Matriculados',
                      'Avaliados',
                      'Aprovados',
                      'Reprovados',
                      'Desistentes',
                      'Transferidos',
                      'Taxa Aprov.',
                      'Taxa Reprov.',
                      'Taxa Aband.'
                    ].map((lbl, idx) => (
                      <th
                        key={lbl}
                        colSpan={2}
                        className={`px-2 py-2.5 text-center ${idx < 8 ? 'border-r border-neutral-200' : ''}`}
                      >
                        {lbl}
                      </th>
                    ))}
                  </tr>
                  <tr className="bg-neutral-50 border-b border-neutral-200 text-[11px] font-semibold text-neutral-500">
                    {Array.from({ length: 9 }).map((_, idx) => (
                      <React.Fragment key={idx}>
                        <th className="px-2 py-1.5 text-right">MF</th>
                        <th className={`px-2 py-1.5 text-right ${idx < 8 ? 'border-r border-neutral-200' : 'pr-4'}`}>F</th>
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 text-xs sm:text-sm">
                  {PERIODS.map((p) => {
                    const m = allPeriodData[p].totals;
                    const isAnnual = p === 'Anual';
                    return (
                      <tr
                        key={p}
                        onClick={() => setPeriodMode(p)}
                        className={`cursor-pointer transition-colors hover:bg-neutral-50 ${
                          isAnnual ? 'bg-slate-50/70 font-semibold' : ''
                        }`}
                      >
                        <td className="px-5 py-3 text-neutral-900 font-semibold border-r border-neutral-100 whitespace-nowrap">{p}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-neutral-900">{m.Total_Matriculados}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-neutral-600 border-r border-neutral-100">{m.Total_Matriculados_F}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-neutral-800">{m.Avaliados}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-neutral-600 border-r border-neutral-100">{m.Avaliados_F}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">{m.Aprovados}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-emerald-600 border-r border-neutral-100">{m.Aprovados_F}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-rose-700 font-semibold">{m.Reprovados}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-rose-600 border-r border-neutral-100">{m.Reprovados_F}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-amber-700">{m.Desistentes}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-amber-600 border-r border-neutral-100">{m.Desistentes_F}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-indigo-700">{m.Transferidos}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-indigo-600 border-r border-neutral-100">{m.Transferidos_F}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">{formatPct(m.Taxa_Aprovacao)}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-emerald-600 border-r border-neutral-100">{formatPct(m.Taxa_Aprovacao_F)}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-rose-700 font-semibold">{formatPct(m.Taxa_Reprovacao)}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-rose-600 border-r border-neutral-100">{formatPct(m.Taxa_Reprovacao_F)}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-amber-700">{formatPct(m.Taxa_Abandono)}</td>
                        <td className="px-2 pr-4 py-3 text-right font-mono tabular-nums text-amber-600">{formatPct(m.Taxa_Abandono_F)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Per-Group Comparative Matrix (MF & F in every indicator) */}
          <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-100">
              <h3 className="text-sm font-bold text-neutral-900">
                Evolução {groupBy === 'classe' ? 'por Classe' : 'por Turma'} (1ºT, 2ºT, 3ºT e Anual)
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Comparação directa ao longo do ano lectivo com MF (Total) e F (Feminino) por indicador
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[1160px]">
                <thead>
                  <tr className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                    <th rowSpan={2} className="px-5 py-3 border-r border-neutral-200">
                      {groupBy === 'classe' ? 'Classe' : 'Turma'}
                    </th>
                    <th rowSpan={2} className="px-2.5 py-3 text-right">Matr. (MF/F)</th>
                    <th rowSpan={2} className="px-2.5 py-3 text-right">Des. (MF/F)</th>
                    <th rowSpan={2} className="px-2.5 py-3 text-right">Trans. (MF/F)</th>
                    <th rowSpan={2} className="px-2.5 py-3 text-right border-r border-neutral-200">Tx. Ab. (MF/F)</th>
                    <th colSpan={3} className="px-2 py-2 text-center border-r border-neutral-200">1º Trimestre</th>
                    <th colSpan={3} className="px-2 py-2 text-center border-r border-neutral-200">2º Trimestre</th>
                    <th colSpan={3} className="px-2 py-2 text-center border-r border-neutral-200">3º Trimestre</th>
                    <th colSpan={3} className="px-2 py-2 text-center bg-slate-100/70 text-slate-900">Anual</th>
                  </tr>
                  <tr className="bg-neutral-50 border-b border-neutral-200 text-[11px] font-medium text-neutral-500">
                    {PERIODS.map((p, idx) => (
                      <React.Fragment key={p}>
                        <th className={`px-2 py-2 text-right ${idx === 3 ? 'bg-slate-100/70' : ''}`}>Aval.</th>
                        <th className={`px-2 py-2 text-right ${idx === 3 ? 'bg-slate-100/70' : ''}`}>Apr.</th>
                        <th
                          className={`px-2 py-2 text-right ${
                            idx < 3 ? 'border-r border-neutral-200' : 'bg-slate-100/70 pr-4'
                          }`}
                        >
                          Tx. Apr.
                        </th>
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 text-xs">
                  {comparativeMatrix.map((row) => (
                    <tr key={row.key} className="hover:bg-neutral-50 transition-colors">
                      <td className="px-5 py-2.5 border-r border-neutral-100">
                        <p className="font-semibold text-neutral-900">{row.label}</p>
                        <p className="text-[11px] text-neutral-400">{row.meta}</p>
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-neutral-900">
                        <span className="font-semibold">{row.Total_Matriculados}</span>
                        <span className="block text-[10px] text-neutral-500">F: {row.Total_Matriculados_F}</span>
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-amber-700">
                        <span>{row.Desistentes}</span>
                        <span className="block text-[10px] text-amber-600/80">F: {row.Desistentes_F}</span>
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-indigo-700">
                        <span>{row.Transferidos}</span>
                        <span className="block text-[10px] text-indigo-600/80">F: {row.Transferidos_F}</span>
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-amber-700 border-r border-neutral-100">
                        <span>{formatPct(row.Taxa_Abandono)}</span>
                        <span className="block text-[10px] text-amber-600/80">F: {formatPct(row.Taxa_Abandono_F)}</span>
                      </td>
                      {[row.t1, row.t2, row.t3, row.anual].map((pm, idx) => (
                        <React.Fragment key={idx}>
                          <td className={`px-2 py-2.5 text-right font-mono tabular-nums text-neutral-700 ${idx === 3 ? 'bg-slate-50/70' : ''}`}>
                            <span>{pm.Avaliados}</span>
                            <span className="block text-[10px] text-neutral-400">F: {pm.Avaliados_F}</span>
                          </td>
                          <td className={`px-2 py-2.5 text-right font-mono tabular-nums text-emerald-700 ${idx === 3 ? 'bg-slate-50/70 font-semibold' : ''}`}>
                            <span>{pm.Aprovados}</span>
                            <span className="block text-[10px] text-emerald-600/80 font-normal">F: {pm.Aprovados_F}</span>
                          </td>
                          <td
                            className={`px-2 py-2.5 text-right font-mono tabular-nums font-semibold ${
                              pm.Avaliados === 0
                                ? 'text-neutral-400'
                                : pm.Taxa_Aprovacao >= 70
                                ? 'text-emerald-700'
                                : pm.Taxa_Aprovacao >= 50
                                ? 'text-amber-700'
                                : 'text-rose-700'
                            } ${idx < 3 ? 'border-r border-neutral-100' : 'bg-slate-50/70 pr-4'}`}
                          >
                            <span>{pm.Avaliados > 0 ? formatPct(pm.Taxa_Aprovacao) : '—'}</span>
                            <span className="block text-[10px] font-normal text-neutral-500">
                              {pm.Avaliados_F > 0 ? `F: ${formatPct(pm.Taxa_Aprovacao_F)}` : 'F: —'}
                            </span>
                          </td>
                        </React.Fragment>
                      ))}
                    </tr>
                  ))}
                  {comparativeMatrix.length === 0 && (
                    <tr>
                      <td colSpan={17} className="px-6 py-10 text-center text-sm text-neutral-500">
                        Nenhuma turma ou classe encontrada para os filtros aplicados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* Single Period Detailed Table (Por Turma / Por Classe) with MF and F per Indicator */
        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-neutral-900">
                Mapa de Aproveitamento {groupBy === 'classe' ? 'por Classe' : 'por Turma'} — {periodMode}
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Cada indicador integra MF (Masculino + Feminino) e F (Feminino) · Clique numa linha para detalhe{groupBy === 'turma' ? ' de alunos e por disciplina' : ''}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1340px]">
              <thead>
                <tr className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-700">
                  <th rowSpan={2} className="px-3.5 py-3 w-9 text-neutral-400 border-r border-neutral-100">#</th>
                  <th rowSpan={2} className="px-4 py-3 border-r border-neutral-100">
                    <button
                      type="button"
                      onClick={() => toggleSort('label')}
                      className="inline-flex items-center gap-1.5 hover:text-neutral-900 cursor-pointer"
                    >
                      {groupBy === 'classe' ? 'Classe' : 'Turma'}
                      {renderSortIcon('label')}
                    </button>
                  </th>
                  {groupBy === 'turma' ? (
                    <th rowSpan={2} className="px-3 py-3 text-neutral-500 font-medium border-r border-neutral-200">Classe · Turno</th>
                  ) : (
                    <th rowSpan={2} className="px-3 py-3 text-center text-neutral-500 font-medium border-r border-neutral-200">Turmas</th>
                  )}
                  {(
                    [
                      ['Total_Matriculados', 'Matriculados'],
                      ['Avaliados', 'Avaliados'],
                      ['Aprovados', 'Aprovados'],
                      ['Reprovados', 'Reprovados'],
                      ['Desistentes', 'Desistentes'],
                      ['Transferidos', 'Transferidos'],
                      ['Taxa_Aprovacao', 'Taxa Aprov.'],
                      ['Taxa_Reprovacao', 'Taxa Reprov.'],
                      ['Taxa_Abandono', 'Taxa Aband.']
                    ] as Array<[SortKey, string]>
                  ).map(([key, label], idx) => (
                    <th
                      key={key}
                      colSpan={2}
                      className={`px-2 py-2.5 text-center whitespace-nowrap ${idx < 8 ? 'border-r border-neutral-200' : ''}`}
                      title={`${key} (MF e F)`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort(key)}
                        className="inline-flex items-center justify-center gap-1 hover:text-neutral-900 cursor-pointer"
                      >
                        <span>{label}</span>
                        {renderSortIcon(key)}
                      </button>
                    </th>
                  ))}
                  <th rowSpan={2} className="no-print px-2.5 py-3 w-8" />
                </tr>
                <tr className="bg-neutral-50 border-b border-neutral-200 text-[11px] font-semibold text-neutral-500">
                  {(
                    [
                      ['Total_Matriculados', 'Total_Matriculados_F'],
                      ['Avaliados', 'Avaliados_F'],
                      ['Aprovados', 'Aprovados_F'],
                      ['Reprovados', 'Reprovados_F'],
                      ['Desistentes', 'Desistentes_F'],
                      ['Transferidos', 'Transferidos_F'],
                      ['Taxa_Aprovacao', 'Taxa_Aprovacao_F'],
                      ['Taxa_Reprovacao', 'Taxa_Reprovacao_F'],
                      ['Taxa_Abandono', 'Taxa_Abandono_F']
                    ] as Array<[SortKey, SortKey]>
                  ).map(([mfKey, fKey], idx) => (
                    <React.Fragment key={mfKey}>
                      <th className="px-2 py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort(mfKey)}
                          className={`inline-flex items-center gap-0.5 hover:text-neutral-900 cursor-pointer ml-auto ${
                            sortKey === mfKey ? 'text-neutral-900 font-bold' : ''
                          }`}
                        >
                          MF
                        </button>
                      </th>
                      <th className={`px-2 py-1.5 text-right ${idx < 8 ? 'border-r border-neutral-200' : ''}`}>
                        <button
                          type="button"
                          onClick={() => toggleSort(fKey)}
                          className={`inline-flex items-center gap-0.5 hover:text-neutral-900 cursor-pointer ml-auto ${
                            sortKey === fKey ? 'text-neutral-900 font-bold' : ''
                          }`}
                        >
                          F
                        </button>
                      </th>
                    </React.Fragment>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-neutral-100 text-xs sm:text-sm">
                {groupBy === 'turma'
                  ? sortedTurmaRows.map((row, idx) => (
                      <tr
                        key={row.id}
                        onClick={() => {
                          setDetailTarget({ type: 'turma', row });
                          setDetailTab('alunos');
                          setDetailSearch('');
                          setDetailStatusFilter('Todos');
                        }}
                        className="hover:bg-neutral-50 transition-colors cursor-pointer group"
                      >
                        <td className="px-3.5 py-3 text-xs font-mono tabular-nums text-neutral-400 border-r border-neutral-100">{idx + 1}</td>
                        <td className="px-4 py-3 border-r border-neutral-100">
                          <p className="font-semibold text-neutral-900 group-hover:text-emerald-700 transition-colors whitespace-nowrap">
                            {row.name}
                          </p>
                          {row.room && row.room !== '—' && (
                            <p className="text-[11px] text-neutral-400">{row.room}</p>
                          )}
                        </td>
                        <td className="px-3 py-3 text-xs text-neutral-500 whitespace-nowrap border-r border-neutral-200">
                          {row.level} · {row.shift}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums font-semibold text-neutral-900">{row.Total_Matriculados}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-neutral-600 border-r border-neutral-100">{row.Total_Matriculados_F}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-neutral-800">{row.Avaliados}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-neutral-600 border-r border-neutral-100">{row.Avaliados_F}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums font-semibold text-emerald-700">{row.Aprovados}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-emerald-600 border-r border-neutral-100">{row.Aprovados_F}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums font-semibold text-rose-700">{row.Reprovados}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-rose-600 border-r border-neutral-100">{row.Reprovados_F}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-amber-700">{row.Desistentes}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-amber-600 border-r border-neutral-100">{row.Desistentes_F}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-indigo-700">{row.Transferidos}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-indigo-600 border-r border-neutral-100">{row.Transferidos_F}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums font-semibold text-emerald-700">{formatPct(row.Taxa_Aprovacao)}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-emerald-600 border-r border-neutral-100">{formatPct(row.Taxa_Aprovacao_F)}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums font-semibold text-rose-700">{formatPct(row.Taxa_Reprovacao)}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-rose-600 border-r border-neutral-100">{formatPct(row.Taxa_Reprovacao_F)}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-amber-700">{formatPct(row.Taxa_Abandono)}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-amber-600">{formatPct(row.Taxa_Abandono_F)}</td>
                        <td className="no-print px-2.5 py-3 text-neutral-300 group-hover:text-neutral-600">
                          <ChevronRight size={15} />
                        </td>
                      </tr>
                    ))
                  : sortedClasseRows.map((row, idx) => (
                      <tr
                        key={row.level}
                        onClick={() => {
                          setDetailTarget({ type: 'classe', row });
                          setDetailTab('alunos');
                          setDetailSearch('');
                          setDetailStatusFilter('Todos');
                        }}
                        className="hover:bg-neutral-50 transition-colors cursor-pointer group"
                      >
                        <td className="px-3.5 py-3 text-xs font-mono tabular-nums text-neutral-400 border-r border-neutral-100">{idx + 1}</td>
                        <td className="px-4 py-3 font-semibold text-neutral-900 group-hover:text-emerald-700 transition-colors border-r border-neutral-100 whitespace-nowrap">
                          {row.level}
                        </td>
                        <td className="px-3 py-3 text-center font-mono tabular-nums text-xs text-neutral-500 border-r border-neutral-200">
                          {row.turmaCount}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums font-semibold text-neutral-900">{row.Total_Matriculados}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-neutral-600 border-r border-neutral-100">{row.Total_Matriculados_F}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-neutral-800">{row.Avaliados}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-neutral-600 border-r border-neutral-100">{row.Avaliados_F}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums font-semibold text-emerald-700">{row.Aprovados}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-emerald-600 border-r border-neutral-100">{row.Aprovados_F}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums font-semibold text-rose-700">{row.Reprovados}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-rose-600 border-r border-neutral-100">{row.Reprovados_F}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-amber-700">{row.Desistentes}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-amber-600 border-r border-neutral-100">{row.Desistentes_F}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-indigo-700">{row.Transferidos}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-indigo-600 border-r border-neutral-100">{row.Transferidos_F}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums font-semibold text-emerald-700">{formatPct(row.Taxa_Aprovacao)}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-emerald-600 border-r border-neutral-100">{formatPct(row.Taxa_Aprovacao_F)}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums font-semibold text-rose-700">{formatPct(row.Taxa_Reprovacao)}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-rose-600 border-r border-neutral-100">{formatPct(row.Taxa_Reprovacao_F)}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-amber-700">{formatPct(row.Taxa_Abandono)}</td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-amber-600">{formatPct(row.Taxa_Abandono_F)}</td>
                        <td className="no-print px-2.5 py-3 text-neutral-300 group-hover:text-neutral-600">
                          <ChevronRight size={15} />
                        </td>
                      </tr>
                    ))}

                {(groupBy === 'turma' ? sortedTurmaRows.length : sortedClasseRows.length) === 0 && (
                  <tr>
                    <td colSpan={22} className="px-6 py-12 text-center text-sm text-neutral-500">
                      Nenhum registo encontrado para os filtros seleccionados.
                    </td>
                  </tr>
                )}
              </tbody>

              {(groupBy === 'turma' ? sortedTurmaRows.length : sortedClasseRows.length) > 0 && (
                <tfoot>
                  <tr className="bg-slate-50 border-t-2 border-neutral-200 text-xs sm:text-sm font-bold text-neutral-900">
                    <td className="px-3.5 py-3 border-r border-neutral-100" />
                    <td className="px-4 py-3 border-r border-neutral-100 whitespace-nowrap">TOTAL GERAL</td>
                    <td className="px-3 py-3 text-xs text-neutral-500 text-center font-medium border-r border-neutral-200 whitespace-nowrap">
                      {groupBy === 'classe'
                        ? activeData.turmaRows.filter((tr) => !tr.isUnassigned).length
                        : `${activeData.turmaRows.filter((tr) => !tr.isUnassigned).length} turmas`}
                    </td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums">{t.Total_Matriculados}</td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-neutral-600 border-r border-neutral-200">{t.Total_Matriculados_F}</td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums">{t.Avaliados}</td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-neutral-600 border-r border-neutral-200">{t.Avaliados_F}</td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-emerald-700">{t.Aprovados}</td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-emerald-600 border-r border-neutral-200">{t.Aprovados_F}</td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-rose-700">{t.Reprovados}</td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-rose-600 border-r border-neutral-200">{t.Reprovados_F}</td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-amber-700">{t.Desistentes}</td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-amber-600 border-r border-neutral-200">{t.Desistentes_F}</td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-indigo-700">{t.Transferidos}</td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-indigo-600 border-r border-neutral-200">{t.Transferidos_F}</td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-emerald-700">{formatPct(t.Taxa_Aprovacao)}</td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-emerald-600 border-r border-neutral-200">{formatPct(t.Taxa_Aprovacao_F)}</td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-rose-700">{formatPct(t.Taxa_Reprovacao)}</td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-rose-600 border-r border-neutral-200">{formatPct(t.Taxa_Reprovacao_F)}</td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-amber-700">{formatPct(t.Taxa_Abandono)}</td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-amber-600">{formatPct(t.Taxa_Abandono_F)}</td>
                    <td className="no-print px-2.5 py-3" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          <div className="px-5 py-3 border-t border-neutral-100 bg-neutral-50/60 text-[11px] text-neutral-500 flex flex-wrap gap-x-4 gap-y-1">
            <span>MF = Masculino + Feminino (Total)</span>
            <span>·</span>
            <span>F = Feminino</span>
            <span>·</span>
            <span>Taxa_Aprovacao = (Aprovados ÷ Avaliados) × 100</span>
            <span>·</span>
            <span>Taxa_Reprovacao = (Reprovados ÷ Avaliados) × 100</span>
            <span>·</span>
            <span>Taxa_Abandono = (Desistentes ÷ Total_Matriculados) × 100</span>
          </div>
        </div>
      )}

      {/* Charts Section (Hidden on print for crisp official table sheet) */}
      <div className="no-print grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-white border border-neutral-200 rounded-2xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-sm font-bold text-neutral-900">
                Distribuição {groupBy === 'classe' ? 'por Classe' : 'por Turma'} · {activePeriod}
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                {groupBy === 'turma' && sortedTurmaRows.length > 18
                  ? 'A mostrar as primeiras 18 turmas ordenadas'
                  : 'Comparação directa dos indicadores'}
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 bg-neutral-100 rounded-lg w-fit">
              <button
                type="button"
                onClick={() => setChartMode('taxas')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  chartMode === 'taxas' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600'
                }`}
              >
                Taxas (%)
              </button>
              <button
                type="button"
                onClick={() => setChartMode('quantidades')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  chartMode === 'quantidades' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600'
                }`}
              >
                Alunos
              </button>
            </div>
          </div>

          {groupChartData.length > 0 ? (
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={groupChartData} margin={{ top: 8, right: 12, left: -12, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    angle={groupChartData.length > 8 ? -28 : 0}
                    textAnchor={groupChartData.length > 8 ? 'end' : 'middle'}
                    interval={0}
                    height={groupChartData.length > 8 ? 50 : 28}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    domain={chartMode === 'taxas' ? [0, 100] : [0, 'auto']}
                    unit={chartMode === 'taxas' ? '%' : ''}
                  />
                  <Tooltip
                    formatter={(val: any, name: string) =>
                      chartMode === 'taxas' ? [`${Number(val).toFixed(1)}%`, name] : [val, name]
                    }
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                      boxShadow: '0 4px 12px rgba(15,23,42,0.06)'
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                  {chartMode === 'taxas' ? (
                    <>
                      <Bar dataKey="Taxa_Aprovacao" name="Taxa Aprovação (MF)" fill="#059669" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Taxa_Aprovacao_F" name="Taxa Aprovação (F)" fill="#34d399" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Taxa_Reprovacao" name="Taxa Reprovação (MF)" fill="#e11d48" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Taxa_Abandono" name="Taxa Abandono (MF)" fill="#d97706" radius={[4, 4, 0, 0]} />
                    </>
                  ) : (
                    <>
                      <Bar dataKey="Aprovados" name="Aprovados (MF)" fill="#059669" stackId="a" />
                      <Bar dataKey="Reprovados" name="Reprovados (MF)" fill="#e11d48" stackId="a" />
                      <Bar dataKey="Desistentes" name="Desistentes (MF)" fill="#d97706" stackId="a" />
                      <Bar dataKey="Transferidos" name="Transferidos (MF)" fill="#4f46e5" stackId="a" radius={[4, 4, 0, 0]} />
                    </>
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[260px] flex items-center justify-center text-sm text-neutral-400">
              Sem dados para apresentar gráfico.
            </div>
          )}
        </div>

        <div className="xl:col-span-5 bg-white border border-neutral-200 rounded-2xl p-5">
          <div className="mb-5">
            <h3 className="text-sm font-bold text-neutral-900">Evolução Trimestral e Anual</h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              Variação percentual das taxas (MF e F) nos 3 trimestres e resultado anual
            </p>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={evolutionData} margin={{ top: 8, right: 16, left: -12, bottom: 12 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="periodo" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(val: any, name: string) => [`${Number(val).toFixed(1)}%`, name]}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(15,23,42,0.06)'
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                <Line
                  type="monotone"
                  dataKey="Taxa_Aprovacao"
                  name="Aprovação (MF)"
                  stroke="#059669"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                  activeDot={{ r: 6 }}
                />
                <Line
                  type="monotone"
                  dataKey="Taxa_Aprovacao_F"
                  name="Aprovação (F)"
                  stroke="#10b981"
                  strokeWidth={2}
                  strokeDasharray="5 3"
                  dot={{ r: 3.5 }}
                />
                <Line
                  type="monotone"
                  dataKey="Taxa_Reprovacao"
                  name="Reprovação (MF)"
                  stroke="#e11d48"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                  activeDot={{ r: 6 }}
                />
                <Line
                  type="monotone"
                  dataKey="Taxa_Abandono"
                  name="Abandono (MF)"
                  stroke="#d97706"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={{ r: 3.5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Print-Only Signatures Block */}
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

      {/* Drill-Down Detail Modal */}
      {detailTarget && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setDetailTarget(null)}
        >
          <div
            className="bg-white border border-neutral-200 rounded-2xl w-full max-w-4xl max-h-[86vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-neutral-200 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-neutral-900">
                  {detailTarget.type === 'turma' ? detailTarget.row.name : detailTarget.row.level} · {activePeriod}
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5 tabular-nums">
                  Matr.: {detailTarget.row.Total_Matriculados} (F: {detailTarget.row.Total_Matriculados_F}) · Aval.: {detailTarget.row.Avaliados} (F: {detailTarget.row.Avaliados_F}) ·{' '}
                  Aprov.: {detailTarget.row.Aprovados} (F: {detailTarget.row.Aprovados_F} · {formatPct(detailTarget.row.Taxa_Aprovacao)}) ·{' '}
                  Reprov.: {detailTarget.row.Reprovados} (F: {detailTarget.row.Reprovados_F} · {formatPct(detailTarget.row.Taxa_Reprovacao)}) ·{' '}
                  Desist.: {detailTarget.row.Desistentes} (F: {detailTarget.row.Desistentes_F} · {formatPct(detailTarget.row.Taxa_Abandono)}) ·{' '}
                  Transf.: {detailTarget.row.Transferidos} (F: {detailTarget.row.Transferidos_F})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="p-2 rounded-lg text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 transition-colors cursor-pointer"
                aria-label="Fechar detalhe"
              >
                <X size={18} />
              </button>
            </div>

            {detailTarget.type === 'turma' && detailTarget.row.subjectBreakdown.length > 0 && (
              <div className="px-6 py-2.5 border-b border-neutral-100 bg-neutral-50/70 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDetailTab('alunos')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    detailTab === 'alunos' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-900'
                  }`}
                >
                  Lista de Alunos ({detailTarget.row.students.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('disciplinas')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    detailTab === 'disciplinas' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-900'
                  }`}
                >
                  Por Disciplina ({detailTarget.row.subjectBreakdown.length})
                </button>
              </div>
            )}

            {detailTab === 'alunos' ? (
              <>
                <div className="px-6 py-3 border-b border-neutral-100 flex flex-wrap items-center gap-3">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="text"
                      value={detailSearch}
                      onChange={(e) => setDetailSearch(e.target.value)}
                      placeholder="Pesquisar aluno..."
                      className="w-full pl-9 pr-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-medium outline-none focus:border-emerald-600"
                    />
                  </div>
                  <select
                    value={detailStatusFilter}
                    onChange={(e) => setDetailStatusFilter(e.target.value)}
                    className="px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-700 outline-none focus:border-emerald-600"
                  >
                    <option value="Todos">Todos os estados</option>
                    <option value="Aprovado">Aprovados</option>
                    <option value="Reprovado">Reprovados</option>
                    <option value="Não Avaliado">Sem notas no período</option>
                    <option value="Desistente">Desistentes</option>
                    <option value="Transferido">Transferidos</option>
                  </select>
                </div>

                <div className="overflow-y-auto flex-1">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                      <tr>
                        <th className="px-5 py-3 w-10">#</th>
                        <th className="px-4 py-3">Nome do Aluno</th>
                        {detailTarget.type === 'classe' && <th className="px-4 py-3">Turma</th>}
                        <th className="px-3 py-3 text-center">Gén.</th>
                        <th className="px-3 py-3 text-right">Média</th>
                        <th className="px-5 py-3 text-right">Situação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 text-sm">
                      {filteredDetailStudents.map((ev, idx) => (
                        <tr key={ev.student.id} className="hover:bg-neutral-50">
                          <td className="px-5 py-2.5 text-xs font-mono tabular-nums text-neutral-400">{idx + 1}</td>
                          <td className="px-4 py-2.5 font-medium text-neutral-900">{ev.student.name}</td>
                          {detailTarget.type === 'classe' && (
                            <td className="px-4 py-2.5 text-xs text-neutral-500">{ev.className}</td>
                          )}
                          <td className="px-3 py-2.5 text-center text-xs text-neutral-500">{ev.student.gender}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-neutral-800">
                            {ev.average !== null ? `${ev.average.toFixed(1)} / ${ev.maxScale}` : '—'}
                          </td>
                          <td
                            className={`px-5 py-2.5 text-right text-xs font-semibold ${
                              ev.classification === 'Aprovado'
                                ? 'text-emerald-700'
                                : ev.classification === 'Reprovado'
                                ? 'text-rose-700'
                                : ev.classification === 'Desistente'
                                ? 'text-amber-700'
                                : ev.classification === 'Transferido'
                                ? 'text-indigo-700'
                                : 'text-neutral-400'
                            }`}
                          >
                            {ev.classification}
                          </td>
                        </tr>
                      ))}
                      {filteredDetailStudents.length === 0 && (
                        <tr>
                          <td colSpan={detailTarget.type === 'classe' ? 6 : 5} className="px-6 py-10 text-center text-sm text-neutral-400">
                            Nenhum aluno corresponde ao filtro.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              detailTarget.type === 'turma' && (
                <div className="overflow-auto flex-1">
                  <table className="w-full text-left border-collapse min-w-[1160px]">
                    <thead className="sticky top-0 bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                      <tr>
                        <th rowSpan={2} className="px-4 py-2.5 border-r border-neutral-200">Disciplina</th>
                        {[
                          'Matriculados',
                          'Avaliados',
                          'Aprovados',
                          'Reprovados',
                          'Desistentes',
                          'Transferidos',
                          'Tx. Aprov.',
                          'Tx. Reprov.',
                          'Tx. Aband.'
                        ].map((lbl, idx) => (
                          <th
                            key={lbl}
                            colSpan={2}
                            className={`px-2 py-2 text-center whitespace-nowrap ${idx < 8 ? 'border-r border-neutral-200' : ''}`}
                          >
                            {lbl}
                          </th>
                        ))}
                      </tr>
                      <tr className="bg-neutral-50 border-b border-neutral-200 text-[11px] font-medium text-neutral-500">
                        {Array.from({ length: 9 }).map((_, idx) => (
                          <React.Fragment key={idx}>
                            <th className="px-2 py-1.5 text-right">MF</th>
                            <th className={`px-2 py-1.5 text-right ${idx < 8 ? 'border-r border-neutral-200' : 'pr-4'}`}>F</th>
                          </React.Fragment>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 text-xs">
                      {detailTarget.row.subjectBreakdown.map((sb) => (
                        <tr key={sb.subject} className="hover:bg-neutral-50">
                          <td className="px-4 py-2.5 font-semibold text-neutral-900 border-r border-neutral-100 whitespace-nowrap">{sb.subject}</td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums">{sb.Total_Matriculados}</td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-neutral-500 border-r border-neutral-100">{sb.Total_Matriculados_F}</td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums">{sb.Avaliados}</td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-neutral-500 border-r border-neutral-100">{sb.Avaliados_F}</td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-emerald-700 font-semibold">{sb.Aprovados}</td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-emerald-600 border-r border-neutral-100">{sb.Aprovados_F}</td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-rose-700 font-semibold">{sb.Reprovados}</td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-rose-600 border-r border-neutral-100">{sb.Reprovados_F}</td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-amber-700">{sb.Desistentes}</td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-amber-600 border-r border-neutral-100">{sb.Desistentes_F}</td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-indigo-700">{sb.Transferidos}</td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-indigo-600 border-r border-neutral-100">{sb.Transferidos_F}</td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-emerald-700 font-semibold">{formatPct(sb.Taxa_Aprovacao)}</td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-emerald-600 border-r border-neutral-100">{formatPct(sb.Taxa_Aprovacao_F)}</td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-rose-700 font-semibold">{formatPct(sb.Taxa_Reprovacao)}</td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-rose-600 border-r border-neutral-100">{formatPct(sb.Taxa_Reprovacao_F)}</td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-amber-700">{formatPct(sb.Taxa_Abandono)}</td>
                          <td className="px-2 pr-4 py-2.5 text-right font-mono tabular-nums text-amber-600">{formatPct(sb.Taxa_Abandono_F)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
