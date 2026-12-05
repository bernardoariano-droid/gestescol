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
import { Student, Class, Grade, SchoolSettings, SystemUser } from './types';
import { ANGOLA_INSIGNIA_URL, ANGOLA_INSIGNIA_FALLBACK } from './constants';

export type PerformancePeriod = '1º Trimestre' | '2º Trimestre' | '3º Trimestre' | 'Anual';
type ViewPeriodMode = PerformancePeriod | 'Comparativo';
type GroupByMode = 'turma' | 'classe';
type ChartMode = 'quantidades' | 'taxas';

export interface PerformanceMetrics {
  Total_Matriculados: number;
  Avaliados: number;
  Aprovados: number;
  Reprovados: number;
  Desistentes: number;
  Transferidos: number;
  Nao_Avaliados: number;
  Taxa_Aprovacao: number;
  Taxa_Reprovacao: number;
  Taxa_Abandono: number;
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
  | 'Avaliados'
  | 'Aprovados'
  | 'Reprovados'
  | 'Desistentes'
  | 'Transferidos'
  | 'Taxa_Aprovacao'
  | 'Taxa_Reprovacao'
  | 'Taxa_Abandono';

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

function buildMetrics(
  total: number,
  avaliados: number,
  aprovados: number,
  reprovados: number,
  desistentes: number,
  transferidos: number
): PerformanceMetrics {
  const naoAvaliados = Math.max(0, total - desistentes - transferidos - avaliados);
  const taxaAprov = avaliados > 0 ? Number(((aprovados / avaliados) * 100).toFixed(1)) : 0;
  const taxaReprov = avaliados > 0 ? Number(((reprovados / avaliados) * 100).toFixed(1)) : 0;
  const taxaAband = total > 0 ? Number(((desistentes / total) * 100).toFixed(1)) : 0;
  return {
    Total_Matriculados: total,
    Avaliados: avaliados,
    Aprovados: aprovados,
    Reprovados: reprovados,
    Desistentes: desistentes,
    Transferidos: transferidos,
    Nao_Avaliados: naoAvaliados,
    Taxa_Aprovacao: taxaAprov,
    Taxa_Reprovacao: taxaReprov,
    Taxa_Abandono: taxaAband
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
  currentUser,
  showToast
}: PerformanceViewProps) {
  const [periodMode, setPeriodMode] = useState<ViewPeriodMode>('1º Trimestre');
  const [groupBy, setGroupBy] = useState<GroupByMode>('turma');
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

  const availableLevels = useMemo(() => {
    const set = new Set<string>();
    scopedClasses.forEach((c) => set.add(c.level));
    return Array.from(set).sort(sortLevels);
  }, [scopedClasses]);

  const classOptionsForFilter = useMemo(() => {
    return scopedClasses.filter((c) => {
      if (levelFilter !== 'Todos' && c.level !== levelFilter) return false;
      if (shiftFilter !== 'Todos' && c.shift !== shiftFilter) return false;
      return true;
    });
  }, [scopedClasses, levelFilter, shiftFilter]);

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
        if (levelFilter === 'Todos' && classFilter === 'Todas' && shiftFilter === 'Todos') {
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
          avaliados: number;
          aprovados: number;
          reprovados: number;
          desistentes: number;
          transferidos: number;
          students: StudentEvaluation[];
        }
      >();

      let grandTotal = 0;
      let grandAvaliados = 0;
      let grandAprovados = 0;
      let grandReprovados = 0;
      let grandDesistentes = 0;
      let grandTransferidos = 0;

      for (let ci = 0; ci < visibleClasses.length; ci++) {
        const cls = visibleClasses[ci];
        const clsStudents = (studentsByClass.get(cls.id) || []).slice().sort((a, b) => a.name.localeCompare(b.name, 'pt'));
        const subjects = getSubjectsForClass(cls);
        const { threshold, max: maxScale } = getGradeScale(cls.level);

        let avaliados = 0;
        let aprovados = 0;
        let reprovados = 0;
        let desistentes = 0;
        let transferidos = 0;

        // Per-subject counters
        const subCounters = subjects.map((subject) => ({
          subject,
          avaliados: 0,
          aprovados: 0,
          reprovados: 0,
          desistentes: 0,
          transferidos: 0
        }));

        const evaluatedList: StudentEvaluation[] = [];

        for (let si = 0; si < clsStudents.length; si++) {
          const st = clsStudents[si];
          const status = st.enrollmentStatus;

          if (status === 'Desistente') {
            desistentes++;
            for (let k = 0; k < subCounters.length; k++) subCounters[k].desistentes++;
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
            for (let k = 0; k < subCounters.length; k++) subCounters[k].transferidos++;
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
                if (score >= threshold) subCounters[k].aprovados++;
                else subCounters[k].reprovados++;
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
          const isApproved = avg >= threshold;
          if (isApproved) aprovados++;
          else reprovados++;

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
        const metrics = buildMetrics(total, avaliados, aprovados, reprovados, desistentes, transferidos);

        const subjectBreakdown = subCounters.map((sc) => ({
          subject: sc.subject,
          ...buildMetrics(total, sc.avaliados, sc.aprovados, sc.reprovados, sc.desistentes, sc.transferidos)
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
          existingLvl.avaliados += avaliados;
          existingLvl.aprovados += aprovados;
          existingLvl.reprovados += reprovados;
          existingLvl.desistentes += desistentes;
          existingLvl.transferidos += transferidos;
          existingLvl.students.push(...evaluatedList);
        } else {
          classAcc.set(cls.level, {
            turmaCount: 1,
            turmaNames: [cls.name],
            total,
            avaliados,
            aprovados,
            reprovados,
            desistentes,
            transferidos,
            students: [...evaluatedList]
          });
        }

        grandTotal += total;
        grandAvaliados += avaliados;
        grandAprovados += aprovados;
        grandReprovados += reprovados;
        grandDesistentes += desistentes;
        grandTransferidos += transferidos;
      }

      if (unassignedStudents.length > 0) {
        let des = 0;
        let trans = 0;
        const list: StudentEvaluation[] = unassignedStudents.map((st) => {
          const isDes = st.enrollmentStatus === 'Desistente';
          const isTrans = st.enrollmentStatus === 'Transferido';
          if (isDes) des++;
          if (isTrans) trans++;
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
        const m = buildMetrics(total, 0, 0, 0, des, trans);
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
          avaliados: 0,
          aprovados: 0,
          reprovados: 0,
          desistentes: des,
          transferidos: trans,
          students: list
        });
        grandTotal += total;
        grandDesistentes += des;
        grandTransferidos += trans;
      }

      const classeRows: ClasseRow[] = Array.from(classAcc.entries())
        .sort(([la], [lb]) => sortLevels(la, lb))
        .map(([level, acc]) => ({
          level,
          turmaCount: acc.turmaCount,
          turmaNames: acc.turmaNames,
          students: acc.students,
          ...buildMetrics(acc.total, acc.avaliados, acc.aprovados, acc.reprovados, acc.desistentes, acc.transferidos)
        }));

      const totals = buildMetrics(
        grandTotal,
        grandAvaliados,
        grandAprovados,
        grandReprovados,
        grandDesistentes,
        grandTransferidos
      );

      return { turmaRows, classeRows, totals };
    };

    return {
      '1º Trimestre': computeForPeriod('1º Trimestre'),
      '2º Trimestre': computeForPeriod('2º Trimestre'),
      '3º Trimestre': computeForPeriod('3º Trimestre'),
      Anual: computeForPeriod('Anual')
    };
  }, [scopedClasses, scopedClassIds, scopedStudents, levelFilter, classFilter, shiftFilter, gradePresence, getGrade]);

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
          Reprovados: r.Reprovados,
          Desistentes: r.Desistentes,
          Transferidos: r.Transferidos,
          Taxa_Aprovacao: r.Taxa_Aprovacao,
          Taxa_Reprovacao: r.Taxa_Reprovacao,
          Taxa_Abandono: r.Taxa_Abandono
        }));
    }
    return sortedTurmaRows
      .filter((r) => !r.isUnassigned)
      .slice(0, 18)
      .map((r) => ({
        name: r.name.replace(' Classe - ', 'ª ').replace(' Classe ', 'ª '),
        fullName: `${r.name} (${r.shift})`,
        Aprovados: r.Aprovados,
        Reprovados: r.Reprovados,
        Desistentes: r.Desistentes,
        Transferidos: r.Transferidos,
        Taxa_Aprovacao: r.Taxa_Aprovacao,
        Taxa_Reprovacao: r.Taxa_Reprovacao,
        Taxa_Abandono: r.Taxa_Abandono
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
          Desistentes: base.Desistentes,
          Transferidos: base.Transferidos,
          Taxa_Abandono: base.Taxa_Abandono,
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
        Desistentes: base.Desistentes,
        Transferidos: base.Transferidos,
        Taxa_Abandono: base.Taxa_Abandono,
        t1: byP('1º Trimestre'),
        t2: byP('2º Trimestre'),
        t3: byP('3º Trimestre'),
        anual: byP('Anual')
      };
    });
  }, [allPeriodData, groupBy]);

  // Export to Excel (.xlsx) with exact column identifiers requested
  const handleExportExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      const resumoSheetData = PERIODS.map((p) => {
        const m = allPeriodData[p].totals;
        return {
          Periodo: p,
          Total_Matriculados: m.Total_Matriculados,
          Avaliados: m.Avaliados,
          Aprovados: m.Aprovados,
          Reprovados: m.Reprovados,
          Desistentes: m.Desistentes,
          Transferidos: m.Transferidos,
          Taxa_Aprovacao: `${m.Taxa_Aprovacao.toFixed(1)}%`,
          Taxa_Reprovacao: `${m.Taxa_Reprovacao.toFixed(1)}%`,
          Taxa_Abandono: `${m.Taxa_Abandono.toFixed(1)}%`
        };
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumoSheetData), 'Resumo_Periodos');

      const mapTurmaRow = (r: TurmaRow, periodo: string) => ({
        Periodo: periodo,
        Turma: r.name,
        Classe: r.level,
        Turno: r.shift,
        Total_Matriculados: r.Total_Matriculados,
        Avaliados: r.Avaliados,
        Aprovados: r.Aprovados,
        Reprovados: r.Reprovados,
        Desistentes: r.Desistentes,
        Transferidos: r.Transferidos,
        Taxa_Aprovacao: `${r.Taxa_Aprovacao.toFixed(1)}%`,
        Taxa_Reprovacao: `${r.Taxa_Reprovacao.toFixed(1)}%`,
        Taxa_Abandono: `${r.Taxa_Abandono.toFixed(1)}%`
      });

      const mapClasseRow = (r: ClasseRow, periodo: string) => ({
        Periodo: periodo,
        Classe: r.level,
        Turmas: r.turmaCount,
        Total_Matriculados: r.Total_Matriculados,
        Avaliados: r.Avaliados,
        Aprovados: r.Aprovados,
        Reprovados: r.Reprovados,
        Desistentes: r.Desistentes,
        Transferidos: r.Transferidos,
        Taxa_Aprovacao: `${r.Taxa_Aprovacao.toFixed(1)}%`,
        Taxa_Reprovacao: `${r.Taxa_Reprovacao.toFixed(1)}%`,
        Taxa_Abandono: `${r.Taxa_Abandono.toFixed(1)}%`
      });

      const turmaRowsExport = [
        ...sortedTurmaRows.map((r) => mapTurmaRow(r, activePeriod)),
        {
          Periodo: activePeriod,
          Turma: 'TOTAL GERAL',
          Classe: '—',
          Turno: '—',
          Total_Matriculados: activeData.totals.Total_Matriculados,
          Avaliados: activeData.totals.Avaliados,
          Aprovados: activeData.totals.Aprovados,
          Reprovados: activeData.totals.Reprovados,
          Desistentes: activeData.totals.Desistentes,
          Transferidos: activeData.totals.Transferidos,
          Taxa_Aprovacao: `${activeData.totals.Taxa_Aprovacao.toFixed(1)}%`,
          Taxa_Reprovacao: `${activeData.totals.Taxa_Reprovacao.toFixed(1)}%`,
          Taxa_Abandono: `${activeData.totals.Taxa_Abandono.toFixed(1)}%`
        }
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(turmaRowsExport), 'Por_Turma');

      const classeRowsExport = [
        ...sortedClasseRows.map((r) => mapClasseRow(r, activePeriod)),
        {
          Periodo: activePeriod,
          Classe: 'TOTAL GERAL',
          Turmas: activeData.turmaRows.filter((t) => !t.isUnassigned).length,
          Total_Matriculados: activeData.totals.Total_Matriculados,
          Avaliados: activeData.totals.Avaliados,
          Aprovados: activeData.totals.Aprovados,
          Reprovados: activeData.totals.Reprovados,
          Desistentes: activeData.totals.Desistentes,
          Transferidos: activeData.totals.Transferidos,
          Taxa_Aprovacao: `${activeData.totals.Taxa_Aprovacao.toFixed(1)}%`,
          Taxa_Reprovacao: `${activeData.totals.Taxa_Reprovacao.toFixed(1)}%`,
          Taxa_Abandono: `${activeData.totals.Taxa_Abandono.toFixed(1)}%`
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
      doc.text((schoolSettings.nomeEscola || 'INSTITUIÇÃO DE ENSINO').toUpperCase(), pageWidth / 2, 35, { align: 'center' });

      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.35);
      doc.line(14, 37.8, pageWidth - 14, 37.8);

      const titleText =
        periodMode === 'Comparativo'
          ? `MAPA COMPARATIVO DE APROVEITAMENTO ESCOLAR (${groupBy === 'classe' ? 'POR CLASSE' : 'POR TURMA'})`
          : `MAPA DE APROVEITAMENTO ESCOLAR — ${periodMode.toUpperCase()} (${groupBy === 'classe' ? 'POR CLASSE' : 'POR TURMA'})`;

      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(titleText, pageWidth / 2, 43.2, { align: 'center' });

      const filterParts = [
        `Ano Lectivo: ${schoolSettings.anoLectivo || '—'}`,
        `Classe: ${levelFilter}`,
        `Turno: ${shiftFilter}`,
        `Género: ${genderFilter === 'Todos' ? 'Todos' : genderFilter === 'M' ? 'Masculino' : 'Feminino'}`,
        `Emissão: ${new Date().toLocaleDateString('pt-PT')}`
      ];
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(71, 85, 105);
      doc.text(filterParts.join('   |   '), pageWidth / 2, 47.6, { align: 'center' });

      if (periodMode === 'Comparativo') {
        autoTable(doc, {
          startY: 51,
          head: [
            [
              'Período',
              'Total Matriculados',
              'Avaliados',
              'Aprovados',
              'Reprovados',
              'Desistentes',
              'Transferidos',
              'Taxa Aprovação',
              'Taxa Reprovação',
              'Taxa Abandono'
            ]
          ],
          body: PERIODS.map((p) => {
            const m = allPeriodData[p].totals;
            return [
              p,
              m.Total_Matriculados,
              m.Avaliados,
              m.Aprovados,
              m.Reprovados,
              m.Desistentes,
              m.Transferidos,
              formatPct(m.Taxa_Aprovacao),
              formatPct(m.Taxa_Reprovacao),
              formatPct(m.Taxa_Abandono)
            ];
          }),
          theme: 'grid',
          styles: { fontSize: 8, halign: 'center', cellPadding: 2.4, textColor: [30, 41, 59] },
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.5 },
          columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
          margin: { left: 14, right: 14 }
        });

        const nextY = ((doc as any).lastAutoTable?.finalY || 82) + 7;
        autoTable(doc, {
          startY: nextY,
          head: [
            [
              { content: groupBy === 'classe' ? 'Classe' : 'Turma', rowSpan: 2 },
              { content: 'Matr.', rowSpan: 2 },
              { content: 'Des.', rowSpan: 2 },
              { content: 'Trans.', rowSpan: 2 },
              { content: 'Tx. Aband.', rowSpan: 2 },
              { content: '1º Trimestre', colSpan: 3 },
              { content: '2º Trimestre', colSpan: 3 },
              { content: '3º Trimestre', colSpan: 3 },
              { content: 'Anual', colSpan: 3 }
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
            row.Total_Matriculados,
            row.Desistentes,
            row.Transferidos,
            formatPct(row.Taxa_Abandono),
            row.t1.Avaliados,
            row.t1.Aprovados,
            formatPct(row.t1.Taxa_Aprovacao),
            row.t2.Avaliados,
            row.t2.Aprovados,
            formatPct(row.t2.Taxa_Aprovacao),
            row.t3.Avaliados,
            row.t3.Aprovados,
            formatPct(row.t3.Taxa_Aprovacao),
            row.anual.Avaliados,
            row.anual.Aprovados,
            formatPct(row.anual.Taxa_Aprovacao)
          ]),
          theme: 'grid',
          styles: { fontSize: 7, halign: 'center', cellPadding: 1.8, textColor: [30, 41, 59] },
          headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 6.8 },
          columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
          margin: { left: 14, right: 14 }
        });
      } else {
        const isClasse = groupBy === 'classe';
        const head = isClasse
          ? [
              'Nº',
              'Classe',
              'Turmas',
              'Total Matriculados',
              'Avaliados',
              'Aprovados',
              'Reprovados',
              'Desistentes',
              'Transferidos',
              'Taxa Aprovação',
              'Taxa Reprovação',
              'Taxa Abandono'
            ]
          : [
              'Nº',
              'Turma',
              'Classe',
              'Turno',
              'Total Matriculados',
              'Avaliados',
              'Aprovados',
              'Reprovados',
              'Desistentes',
              'Transferidos',
              'Taxa Aprovação',
              'Taxa Reprovação',
              'Taxa Abandono'
            ];

        const body = isClasse
          ? sortedClasseRows.map((r, idx) => [
              idx + 1,
              r.level,
              r.turmaCount,
              r.Total_Matriculados,
              r.Avaliados,
              r.Aprovados,
              r.Reprovados,
              r.Desistentes,
              r.Transferidos,
              formatPct(r.Taxa_Aprovacao),
              formatPct(r.Taxa_Reprovacao),
              formatPct(r.Taxa_Abandono)
            ])
          : sortedTurmaRows.map((r, idx) => [
              idx + 1,
              r.name,
              r.level,
              r.shift,
              r.Total_Matriculados,
              r.Avaliados,
              r.Aprovados,
              r.Reprovados,
              r.Desistentes,
              r.Transferidos,
              formatPct(r.Taxa_Aprovacao),
              formatPct(r.Taxa_Reprovacao),
              formatPct(r.Taxa_Abandono)
            ]);

        const t = activeData.totals;
        const foot = isClasse
          ? [
              [
                '',
                'TOTAL GERAL',
                activeData.turmaRows.filter((tr) => !tr.isUnassigned).length,
                t.Total_Matriculados,
                t.Avaliados,
                t.Aprovados,
                t.Reprovados,
                t.Desistentes,
                t.Transferidos,
                formatPct(t.Taxa_Aprovacao),
                formatPct(t.Taxa_Reprovacao),
                formatPct(t.Taxa_Abandono)
              ]
            ]
          : [
              [
                '',
                'TOTAL GERAL',
                '—',
                '—',
                t.Total_Matriculados,
                t.Avaliados,
                t.Aprovados,
                t.Reprovados,
                t.Desistentes,
                t.Transferidos,
                formatPct(t.Taxa_Aprovacao),
                formatPct(t.Taxa_Reprovacao),
                formatPct(t.Taxa_Abandono)
              ]
            ];

        autoTable(doc, {
          startY: 51,
          head: [head],
          body,
          foot,
          theme: 'grid',
          styles: { fontSize: 7.8, halign: 'center', cellPadding: 2.3, textColor: [30, 41, 59] },
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.2 },
          footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 7.8 },
          columnStyles: {
            0: { cellWidth: 10 },
            1: { halign: 'left', fontStyle: 'bold' },
            ...(isClasse ? {} : { 2: { halign: 'left' } })
          },
          margin: { left: 14, right: 14 }
        });
      }

      let finalY = ((doc as any).lastAutoTable?.finalY || 120) + 5;
      doc.setFont('Helvetica', 'italic');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(
        'Fórmulas: Taxa de Aprovação = (Aprovados / Avaliados) × 100   |   Taxa de Reprovação = (Reprovados / Avaliados) × 100   |   Taxa de Abandono = (Desistentes / Total Matriculados) × 100',
        14,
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
        <p className="text-sm font-bold uppercase text-neutral-900 mt-0.5">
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

            {(levelFilter !== 'Todos' || classFilter !== 'Todas' || shiftFilter !== 'Todos' || genderFilter !== 'Todos') && (
              <button
                type="button"
                onClick={() => {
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

      {/* Unified Summary Band — All 9 Indicators */}
      <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-neutral-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-neutral-900">
              Síntese do Aproveitamento · {activePeriod}
            </h3>
          </div>
          <div className="text-xs text-neutral-500 flex flex-wrap items-center gap-2 tabular-nums">
            <span>{activeData.classeRows.filter((r) => r.level !== 'Sem Turma').length} classes</span>
            <span aria-hidden="true">·</span>
            <span>{activeData.turmaRows.filter((r) => !r.isUnassigned).length} turmas</span>
            {t.Nao_Avaliados > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-700 font-medium">
                  {t.Nao_Avaliados} {t.Nao_Avaliados === 1 ? 'aluno sem notas no período' : 'alunos sem notas no período'}
                </span>
              </>
            )}
          </div>
        </div>

        {/* 3 Primary Percentage Rates */}
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-neutral-100 border-b border-neutral-100">
          <div className="p-5" title="Taxa_Aprovacao">
            <span className="text-xs font-medium text-neutral-500">Taxa de Aprovação</span>
            <p className="text-3xl font-bold text-emerald-700 font-mono tabular-nums mt-1.5">
              {formatPct(t.Taxa_Aprovacao)}
            </p>
            <div className="w-full h-1.5 bg-neutral-100 rounded-full overflow-hidden mt-3">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, t.Taxa_Aprovacao)}%` }}
              />
            </div>
            <p className="text-xs text-neutral-500 tabular-nums mt-2">
              {t.Aprovados} de {t.Avaliados} avaliados
            </p>
          </div>

          <div className="p-5" title="Taxa_Reprovacao">
            <span className="text-xs font-medium text-neutral-500">Taxa de Reprovação</span>
            <p className="text-3xl font-bold text-rose-700 font-mono tabular-nums mt-1.5">
              {formatPct(t.Taxa_Reprovacao)}
            </p>
            <div className="w-full h-1.5 bg-neutral-100 rounded-full overflow-hidden mt-3">
              <div
                className="h-full bg-rose-600 rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, t.Taxa_Reprovacao)}%` }}
              />
            </div>
            <p className="text-xs text-neutral-500 tabular-nums mt-2">
              {t.Reprovados} de {t.Avaliados} avaliados
            </p>
          </div>

          <div className="p-5" title="Taxa_Abandono">
            <span className="text-xs font-medium text-neutral-500">Taxa de Abandono</span>
            <p className="text-3xl font-bold text-amber-700 font-mono tabular-nums mt-1.5">
              {formatPct(t.Taxa_Abandono)}
            </p>
            <div className="w-full h-1.5 bg-neutral-100 rounded-full overflow-hidden mt-3">
              <div
                className="h-full bg-amber-500 rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, t.Taxa_Abandono)}%` }}
              />
            </div>
            <p className="text-xs text-neutral-500 tabular-nums mt-2">
              {t.Desistentes} de {t.Total_Matriculados} matriculados
            </p>
          </div>
        </div>

        {/* 6 Count Indicators */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-neutral-100">
          {[
            { label: 'Total Matriculados', code: 'Total_Matriculados', value: t.Total_Matriculados, color: 'text-neutral-900' },
            { label: 'Avaliados', code: 'Avaliados', value: t.Avaliados, color: 'text-slate-800' },
            { label: 'Aprovados', code: 'Aprovados', value: t.Aprovados, color: 'text-emerald-700' },
            { label: 'Reprovados', code: 'Reprovados', value: t.Reprovados, color: 'text-rose-700' },
            { label: 'Desistentes', code: 'Desistentes', value: t.Desistentes, color: 'text-amber-700' },
            { label: 'Transferidos', code: 'Transferidos', value: t.Transferidos, color: 'text-indigo-700' }
          ].map((item) => (
            <div key={item.code} title={item.code} className="px-5 py-4">
              <p className="text-xs font-medium text-neutral-500 truncate">{item.label}</p>
              <p className={`text-2xl font-bold font-mono tabular-nums mt-1 ${item.color}`}>{item.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Main Content: Single Period OR Comparative */}
      {periodMode === 'Comparativo' ? (
        <div className="space-y-6">
          {/* Period-by-Period Summary Table */}
          <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-100">
              <h3 className="text-sm font-bold text-neutral-900">
                Resumo Comparativo por Período (Trimestral e Anual)
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Todos os indicadores consolidados para o universo seleccionado
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                    <th className="px-5 py-3.5">Período</th>
                    <th className="px-3 py-3.5 text-right">Matriculados</th>
                    <th className="px-3 py-3.5 text-right">Avaliados</th>
                    <th className="px-3 py-3.5 text-right">Aprovados</th>
                    <th className="px-3 py-3.5 text-right">Reprovados</th>
                    <th className="px-3 py-3.5 text-right">Desistentes</th>
                    <th className="px-3 py-3.5 text-right">Transferidos</th>
                    <th className="px-3 py-3.5 text-right">Taxa Aprov.</th>
                    <th className="px-3 py-3.5 text-right">Taxa Reprov.</th>
                    <th className="px-5 py-3.5 text-right">Taxa Aband.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 text-sm">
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
                        <td className="px-5 py-3.5 text-neutral-900 font-semibold">{p}</td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-neutral-900">{m.Total_Matriculados}</td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-neutral-700">{m.Avaliados}</td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-emerald-700 font-semibold">{m.Aprovados}</td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-rose-700 font-semibold">{m.Reprovados}</td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-amber-700">{m.Desistentes}</td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-indigo-700">{m.Transferidos}</td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-emerald-700 font-semibold">{formatPct(m.Taxa_Aprovacao)}</td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-rose-700 font-semibold">{formatPct(m.Taxa_Reprovacao)}</td>
                        <td className="px-5 py-3.5 text-right font-mono tabular-nums text-amber-700">{formatPct(m.Taxa_Abandono)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Per-Group Comparative Matrix */}
          <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-100">
              <h3 className="text-sm font-bold text-neutral-900">
                Evolução {groupBy === 'classe' ? 'por Classe' : 'por Turma'} (1ºT, 2ºT, 3ºT e Anual)
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Comparação directa de avaliados, aprovados e taxa de aprovação ao longo do ano lectivo
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[1040px]">
                <thead>
                  <tr className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                    <th rowSpan={2} className="px-5 py-3 border-r border-neutral-200">
                      {groupBy === 'classe' ? 'Classe' : 'Turma'}
                    </th>
                    <th rowSpan={2} className="px-2.5 py-3 text-right">Matr.</th>
                    <th rowSpan={2} className="px-2.5 py-3 text-right">Des.</th>
                    <th rowSpan={2} className="px-2.5 py-3 text-right">Trans.</th>
                    <th rowSpan={2} className="px-2.5 py-3 text-right border-r border-neutral-200">Tx. Aband.</th>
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
                      <td className="px-5 py-3 border-r border-neutral-100">
                        <p className="font-semibold text-neutral-900">{row.label}</p>
                        <p className="text-[11px] text-neutral-400">{row.meta}</p>
                      </td>
                      <td className="px-2.5 py-3 text-right font-mono tabular-nums text-neutral-900">{row.Total_Matriculados}</td>
                      <td className="px-2.5 py-3 text-right font-mono tabular-nums text-amber-700">{row.Desistentes}</td>
                      <td className="px-2.5 py-3 text-right font-mono tabular-nums text-indigo-700">{row.Transferidos}</td>
                      <td className="px-2.5 py-3 text-right font-mono tabular-nums text-amber-700 border-r border-neutral-100">
                        {formatPct(row.Taxa_Abandono)}
                      </td>
                      {[row.t1, row.t2, row.t3, row.anual].map((pm, idx) => (
                        <React.Fragment key={idx}>
                          <td className={`px-2 py-3 text-right font-mono tabular-nums text-neutral-600 ${idx === 3 ? 'bg-slate-50/70' : ''}`}>
                            {pm.Avaliados}
                          </td>
                          <td className={`px-2 py-3 text-right font-mono tabular-nums text-emerald-700 ${idx === 3 ? 'bg-slate-50/70 font-semibold' : ''}`}>
                            {pm.Aprovados}
                          </td>
                          <td
                            className={`px-2 py-3 text-right font-mono tabular-nums font-semibold ${
                              pm.Avaliados === 0
                                ? 'text-neutral-400'
                                : pm.Taxa_Aprovacao >= 70
                                ? 'text-emerald-700'
                                : pm.Taxa_Aprovacao >= 50
                                ? 'text-amber-700'
                                : 'text-rose-700'
                            } ${idx < 3 ? 'border-r border-neutral-100' : 'bg-slate-50/70 pr-4'}`}
                          >
                            {pm.Avaliados > 0 ? formatPct(pm.Taxa_Aprovacao) : '—'}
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
        /* Single Period Detailed Table (Por Turma / Por Classe) */
        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-neutral-900">
                Mapa de Aproveitamento {groupBy === 'classe' ? 'por Classe' : 'por Turma'} — {periodMode}
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Clique numa linha para consultar o detalhe individual de alunos{groupBy === 'turma' ? ' e por disciplina' : ''}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[960px]">
              <thead>
                <tr className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                  <th className="px-4 py-3.5 w-10 text-neutral-400">#</th>
                  <th className="px-4 py-3.5">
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
                    <th className="px-3 py-3.5 text-neutral-500 font-medium">Classe · Turno</th>
                  ) : (
                    <th className="px-3 py-3.5 text-center text-neutral-500 font-medium">Turmas</th>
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
                  ).map(([key, label]) => (
                    <th key={key} className="px-3 py-3.5 text-right" title={key}>
                      <button
                        type="button"
                        onClick={() => toggleSort(key)}
                        className="inline-flex items-center justify-end gap-1 hover:text-neutral-900 cursor-pointer ml-auto whitespace-nowrap"
                      >
                        <span>{label}</span>
                        {renderSortIcon(key)}
                      </button>
                    </th>
                  ))}
                  <th className="no-print px-3 py-3.5 w-8" />
                </tr>
              </thead>

              <tbody className="divide-y divide-neutral-100 text-sm">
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
                        <td className="px-4 py-3.5 text-xs font-mono tabular-nums text-neutral-400">{idx + 1}</td>
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-neutral-900 group-hover:text-emerald-700 transition-colors">
                            {row.name}
                          </p>
                          {row.room && row.room !== '—' && (
                            <p className="text-xs text-neutral-400">{row.room}</p>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-xs text-neutral-500 whitespace-nowrap">
                          {row.level} · {row.shift}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums font-semibold text-neutral-900">
                          {row.Total_Matriculados}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-neutral-700">
                          {row.Avaliados}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                          {row.Aprovados}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums font-semibold text-rose-700">
                          {row.Reprovados}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-amber-700">
                          {row.Desistentes}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-indigo-700">
                          {row.Transferidos}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                          {formatPct(row.Taxa_Aprovacao)}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums font-semibold text-rose-700">
                          {formatPct(row.Taxa_Reprovacao)}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-amber-700">
                          {formatPct(row.Taxa_Abandono)}
                        </td>
                        <td className="no-print px-3 py-3.5 text-neutral-300 group-hover:text-neutral-600">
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
                        <td className="px-4 py-3.5 text-xs font-mono tabular-nums text-neutral-400">{idx + 1}</td>
                        <td className="px-4 py-3.5 font-semibold text-neutral-900 group-hover:text-emerald-700 transition-colors">
                          {row.level}
                        </td>
                        <td className="px-3 py-3.5 text-center font-mono tabular-nums text-xs text-neutral-500">
                          {row.turmaCount}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums font-semibold text-neutral-900">
                          {row.Total_Matriculados}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-neutral-700">
                          {row.Avaliados}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                          {row.Aprovados}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums font-semibold text-rose-700">
                          {row.Reprovados}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-amber-700">
                          {row.Desistentes}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-indigo-700">
                          {row.Transferidos}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                          {formatPct(row.Taxa_Aprovacao)}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums font-semibold text-rose-700">
                          {formatPct(row.Taxa_Reprovacao)}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-amber-700">
                          {formatPct(row.Taxa_Abandono)}
                        </td>
                        <td className="no-print px-3 py-3.5 text-neutral-300 group-hover:text-neutral-600">
                          <ChevronRight size={15} />
                        </td>
                      </tr>
                    ))}

                {(groupBy === 'turma' ? sortedTurmaRows.length : sortedClasseRows.length) === 0 && (
                  <tr>
                    <td colSpan={13} className="px-6 py-12 text-center text-sm text-neutral-500">
                      Nenhum registo encontrado para os filtros seleccionados.
                    </td>
                  </tr>
                )}
              </tbody>

              {(groupBy === 'turma' ? sortedTurmaRows.length : sortedClasseRows.length) > 0 && (
                <tfoot>
                  <tr className="bg-slate-50 border-t-2 border-neutral-200 text-sm font-bold text-neutral-900">
                    <td className="px-4 py-3.5" />
                    <td className="px-4 py-3.5">TOTAL GERAL</td>
                    <td className="px-3 py-3.5 text-xs text-neutral-500 text-center font-medium">
                      {groupBy === 'classe'
                        ? activeData.turmaRows.filter((tr) => !tr.isUnassigned).length
                        : `${activeData.turmaRows.filter((tr) => !tr.isUnassigned).length} turmas`}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums">{t.Total_Matriculados}</td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums">{t.Avaliados}</td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-emerald-700">{t.Aprovados}</td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-rose-700">{t.Reprovados}</td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-amber-700">{t.Desistentes}</td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-indigo-700">{t.Transferidos}</td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-emerald-700">{formatPct(t.Taxa_Aprovacao)}</td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-rose-700">{formatPct(t.Taxa_Reprovacao)}</td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-amber-700">{formatPct(t.Taxa_Abandono)}</td>
                    <td className="no-print px-3 py-3.5" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          <div className="px-5 py-3 border-t border-neutral-100 bg-neutral-50/60 text-[11px] text-neutral-500 flex flex-wrap gap-x-4 gap-y-1">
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
                      <Bar dataKey="Taxa_Aprovacao" name="Taxa Aprovação" fill="#059669" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Taxa_Reprovacao" name="Taxa Reprovação" fill="#e11d48" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Taxa_Abandono" name="Taxa Abandono" fill="#d97706" radius={[4, 4, 0, 0]} />
                    </>
                  ) : (
                    <>
                      <Bar dataKey="Aprovados" fill="#059669" stackId="a" />
                      <Bar dataKey="Reprovados" fill="#e11d48" stackId="a" />
                      <Bar dataKey="Desistentes" fill="#d97706" stackId="a" />
                      <Bar dataKey="Transferidos" fill="#4f46e5" stackId="a" radius={[4, 4, 0, 0]} />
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
              Variação percentual das taxas nos 3 trimestres e resultado anual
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
                  name="Taxa Aprovação"
                  stroke="#059669"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                  activeDot={{ r: 6 }}
                />
                <Line
                  type="monotone"
                  dataKey="Taxa_Reprovacao"
                  name="Taxa Reprovação"
                  stroke="#e11d48"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                  activeDot={{ r: 6 }}
                />
                <Line
                  type="monotone"
                  dataKey="Taxa_Abandono"
                  name="Taxa Abandono"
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
                  {detailTarget.row.Total_Matriculados} matriculados · {detailTarget.row.Avaliados} avaliados ·{' '}
                  {detailTarget.row.Aprovados} aprovados ({formatPct(detailTarget.row.Taxa_Aprovacao)}) ·{' '}
                  {detailTarget.row.Reprovados} reprovados ({formatPct(detailTarget.row.Taxa_Reprovacao)}) ·{' '}
                  {detailTarget.row.Desistentes} desistentes ({formatPct(detailTarget.row.Taxa_Abandono)}) ·{' '}
                  {detailTarget.row.Transferidos} transferidos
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
                <div className="overflow-y-auto flex-1">
                  <table className="w-full text-left border-collapse min-w-[760px]">
                    <thead className="sticky top-0 bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                      <tr>
                        <th className="px-5 py-3">Disciplina</th>
                        <th className="px-3 py-3 text-right">Matriculados</th>
                        <th className="px-3 py-3 text-right">Avaliados</th>
                        <th className="px-3 py-3 text-right">Aprovados</th>
                        <th className="px-3 py-3 text-right">Reprovados</th>
                        <th className="px-3 py-3 text-right">Desistentes</th>
                        <th className="px-3 py-3 text-right">Transferidos</th>
                        <th className="px-3 py-3 text-right">Tx. Aprov.</th>
                        <th className="px-3 py-3 text-right">Tx. Reprov.</th>
                        <th className="px-5 py-3 text-right">Tx. Aband.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 text-xs">
                      {detailTarget.row.subjectBreakdown.map((sb) => (
                        <tr key={sb.subject} className="hover:bg-neutral-50">
                          <td className="px-5 py-3 font-semibold text-neutral-900">{sb.subject}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">{sb.Total_Matriculados}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">{sb.Avaliados}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">{sb.Aprovados}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums text-rose-700 font-semibold">{sb.Reprovados}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums text-amber-700">{sb.Desistentes}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums text-indigo-700">{sb.Transferidos}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">{formatPct(sb.Taxa_Aprovacao)}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums text-rose-700 font-semibold">{formatPct(sb.Taxa_Reprovacao)}</td>
                          <td className="px-5 py-3 text-right font-mono tabular-nums text-amber-700">{formatPct(sb.Taxa_Abandono)}</td>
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
