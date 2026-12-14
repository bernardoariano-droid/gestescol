import {
  AbsenceRecord,
  AcademicYearRecord,
  AngolanEducationSubsystem,
  Class,
  Expense,
  Grade,
  Payment,
  School,
  Student,
} from './types';
import { inferClassSubsystem } from './constants';

const ACADEMIC_YEAR_INDEX_KEY = 'edugest_academic_year_index';
const BASELINE_YEAR_BY_SCHOOL_KEY = 'edugest_baseline_year_by_school';

export type AcademicYearIndexMap = {
  classes: Record<string, string>;
  students: Record<string, string>;
  grades: Record<string, string>;
  payments: Record<string, string>;
  expenses: Record<string, string>;
  absences: Record<string, string>;
};

const EMPTY_INDEX: AcademicYearIndexMap = {
  classes: {},
  students: {},
  grades: {},
  payments: {},
  expenses: {},
  absences: {},
};

export function makeGradeYearKey(g: Pick<Grade, 'studentId' | 'subjectId' | 'period' | 'type'>): string {
  return `${g.studentId}|${g.subjectId}|${g.period}|${g.type}`;
}

export function loadAcademicYearIndex(): AcademicYearIndexMap {
  try {
    const raw = localStorage.getItem(ACADEMIC_YEAR_INDEX_KEY);
    if (!raw) return { ...EMPTY_INDEX, classes: {}, students: {}, grades: {}, payments: {}, expenses: {}, absences: {} };
    const parsed = JSON.parse(raw);
    return {
      classes: parsed?.classes || {},
      students: parsed?.students || {},
      grades: parsed?.grades || {},
      payments: parsed?.payments || {},
      expenses: parsed?.expenses || {},
      absences: parsed?.absences || {},
    };
  } catch {
    return { ...EMPTY_INDEX, classes: {}, students: {}, grades: {}, payments: {}, expenses: {}, absences: {} };
  }
}

export function saveAcademicYearIndex(index: AcademicYearIndexMap): void {
  try {
    localStorage.setItem(ACADEMIC_YEAR_INDEX_KEY, JSON.stringify(index));
  } catch {
    // Ignore storage quota errors
  }
}

export function registerAcademicYearEntities(entries: {
  classes?: Array<{ id: string; academicYear?: string }>;
  students?: Array<{ id: string; academicYear?: string }>;
  grades?: Array<Pick<Grade, 'studentId' | 'subjectId' | 'period' | 'type' | 'academicYear'>>;
  payments?: Array<{ id: string; academicYear?: string }>;
  expenses?: Array<{ id: string; academicYear?: string }>;
  absences?: Array<{ id: string; academicYear?: string }>;
}): void {
  const index = loadAcademicYearIndex();
  let changed = false;

  entries.classes?.forEach((c) => {
    if (c.id && c.academicYear && index.classes[c.id] !== c.academicYear) {
      index.classes[c.id] = c.academicYear;
      changed = true;
    }
  });
  entries.students?.forEach((s) => {
    if (s.id && s.academicYear && index.students[s.id] !== s.academicYear) {
      index.students[s.id] = s.academicYear;
      changed = true;
    }
  });
  entries.grades?.forEach((g) => {
    if (g.academicYear) {
      const k = makeGradeYearKey(g);
      if (index.grades[k] !== g.academicYear) {
        index.grades[k] = g.academicYear;
        changed = true;
      }
    }
  });
  entries.payments?.forEach((p) => {
    if (p.id && p.academicYear && index.payments[p.id] !== p.academicYear) {
      index.payments[p.id] = p.academicYear;
      changed = true;
    }
  });
  entries.expenses?.forEach((e) => {
    if (e.id && e.academicYear && index.expenses[e.id] !== e.academicYear) {
      index.expenses[e.id] = e.academicYear;
      changed = true;
    }
  });
  entries.absences?.forEach((a) => {
    if (a.id && a.academicYear && index.absences[a.id] !== a.academicYear) {
      index.absences[a.id] = a.academicYear;
      changed = true;
    }
  });

  if (changed) {
    saveAcademicYearIndex(index);
  }
}

export function getBaselineYearMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(BASELINE_YEAR_BY_SCHOOL_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function setBaselineYearForSchool(schoolId: string, year: string): void {
  if (!schoolId || !year) return;
  try {
    const map = getBaselineYearMap();
    if (!map[schoolId]) {
      map[schoolId] = year;
      localStorage.setItem(BASELINE_YEAR_BY_SCHOOL_KEY, JSON.stringify(map));
    }
  } catch {
    // Ignore
  }
}

export function getSchoolBaselineYear(school: School | undefined, fallbackYear: string = '2023/2024'): string {
  if (!school) return fallbackYear;
  const baselineFromRecords = school.academicYears?.find((y) => y.isBaseline)?.year;
  if (baselineFromRecords) return baselineFromRecords;

  const savedMap = getBaselineYearMap();
  if (savedMap[school.id]) return savedMap[school.id];

  // Pick oldest/closed year if academicYears exists without explicit flag
  if (school.academicYears && school.academicYears.length > 0) {
    const sorted = [...school.academicYears].sort((a, b) => a.year.localeCompare(b.year));
    return sorted[0].year;
  }

  return school.anoLectivo || fallbackYear;
}

export function applyAcademicYearIndexToPulledData(params: {
  classes?: Class[];
  students?: Student[];
  grades?: Grade[];
  payments?: Payment[];
  expenses?: Expense[];
  absences?: AbsenceRecord[];
  schools?: School[];
  localClasses?: Class[];
  localStudents?: Student[];
  localGrades?: Grade[];
  localPayments?: Payment[];
  localExpenses?: Expense[];
  localAbsences?: AbsenceRecord[];
}) {
  const index = loadAcademicYearIndex();

  const localClassYearMap = new Map<string, string>();
  params.localClasses?.forEach((c) => {
    if (c.academicYear) localClassYearMap.set(c.id, c.academicYear);
  });

  const localStudentYearMap = new Map<string, Student>();
  params.localStudents?.forEach((s) => {
    localStudentYearMap.set(s.id, s);
  });

  const localGradeYearMap = new Map<string, string>();
  params.localGrades?.forEach((g) => {
    if (g.academicYear) localGradeYearMap.set(makeGradeYearKey(g), g.academicYear);
  });

  const localPaymentYearMap = new Map<string, string>();
  params.localPayments?.forEach((p) => {
    if (p.academicYear) localPaymentYearMap.set(p.id, p.academicYear);
  });

  const localExpenseYearMap = new Map<string, string>();
  params.localExpenses?.forEach((e) => {
    if (e.academicYear) localExpenseYearMap.set(e.id, e.academicYear);
  });

  const localAbsenceYearMap = new Map<string, string>();
  params.localAbsences?.forEach((a) => {
    if (a.academicYear) localAbsenceYearMap.set(a.id, a.academicYear);
  });

  const classes = params.classes?.map((c) => ({
    ...c,
    academicYear: c.academicYear || index.classes[c.id] || localClassYearMap.get(c.id),
  }));

  const students = params.students?.map((s) => {
    const localMatch = localStudentYearMap.get(s.id);
    return {
      ...s,
      academicYear: s.academicYear || index.students[s.id] || localMatch?.academicYear,
      originStudentId: s.originStudentId || localMatch?.originStudentId,
      previousClassId: s.previousClassId || localMatch?.previousClassId,
      promotionResult: s.promotionResult || localMatch?.promotionResult,
    };
  });

  const grades = params.grades?.map((g) => {
    const key = makeGradeYearKey(g);
    return {
      ...g,
      academicYear: g.academicYear || index.grades[key] || localGradeYearMap.get(key),
    };
  });

  const payments = params.payments?.map((p) => ({
    ...p,
    academicYear: p.academicYear || index.payments[p.id] || localPaymentYearMap.get(p.id),
  }));

  const expenses = params.expenses?.map((e) => ({
    ...e,
    academicYear: e.academicYear || index.expenses[e.id] || localExpenseYearMap.get(e.id),
  }));

  const absences = params.absences?.map((a) => ({
    ...a,
    academicYear: a.academicYear || index.absences[a.id] || localAbsenceYearMap.get(a.id),
  }));

  return { classes, students, grades, payments, expenses, absences };
}

export function sanitizeYearSlug(year: string): string {
  return year.replace(/[^0-9A-Za-z]+/g, '_').replace(/^_+|_+$/g, '') || 'ano';
}

export function getNextYearLabel(currentYear: string): string {
  const clean = (currentYear || '').trim();
  const rangeMatch = clean.match(/^(\d{4})\s*\/\s*(\d{4})$/);
  if (rangeMatch) {
    const start = parseInt(rangeMatch[1], 10) + 1;
    const end = parseInt(rangeMatch[2], 10) + 1;
    return `${start}/${end}`;
  }
  const singleMatch = clean.match(/^(\d{4})$/);
  if (singleMatch) {
    return `${parseInt(singleMatch[1], 10) + 1}`;
  }
  const year = new Date().getFullYear();
  return `${year + 1}/${year + 2}`;
}

export function getNextAcademicLevel(
  level: string,
  subsystem?: AngolanEducationSubsystem,
  schoolSubsystems?: AngolanEducationSubsystem[]
): { nextLevel: string | null; isTerminal: boolean } {
  const clean = (level || '').trim();
  const lower = clean.toLowerCase();

  if (lower === 'iniciação' || lower === 'iniciacao' || lower.includes('pré-escolar')) {
    return { nextLevel: '1ª Classe', isTerminal: false };
  }

  // EJA / Educação de Adultos
  const moduloMatch = clean.match(/M[óo]dulo\s*(\d+)/i);
  if (moduloMatch) {
    const num = parseInt(moduloMatch[1], 10);
    if (num >= 3) return { nextLevel: null, isTerminal: true };
    return { nextLevel: clean.replace(/M[óo]dulo\s*\d+/i, `Módulo ${num + 1}`), isTerminal: false };
  }
  const etapaMatch = clean.match(/Etapa\s*(\d+)/i);
  if (etapaMatch) {
    const num = parseInt(etapaMatch[1], 10);
    if (num >= 3) return { nextLevel: null, isTerminal: true };
    return { nextLevel: clean.replace(/Etapa\s*\d+/i, `Etapa ${num + 1}`), isTerminal: false };
  }
  if (lower === 'eja') {
    return { nextLevel: null, isTerminal: true };
  }

  // Ensino Superior
  const anoMatch = clean.match(/(\d+)\s*[º°o]?\s*Ano/i);
  if (anoMatch) {
    const num = parseInt(anoMatch[1], 10);
    if (num >= 5) return { nextLevel: null, isTerminal: true };
    return { nextLevel: `${num + 1}º Ano`, isTerminal: false };
  }

  // Ensino Primário e Secundário (1ª à 13ª Classe)
  const classeMatch = clean.match(/(\d+)\s*[ªaºo]?\s*Classe/i) || clean.match(/^(\d+)[ªa]?$/);
  if (classeMatch) {
    const num = parseInt(classeMatch[1], 10);
    const effectiveSubsystem = subsystem || 'Ensino Geral';
    const has13th =
      effectiveSubsystem === 'Ensino Secundário Técnico-Profissional' ||
      effectiveSubsystem === 'Formação de Professores' ||
      (!subsystem &&
        Boolean(
          schoolSubsystems?.includes('Ensino Secundário Técnico-Profissional') ||
            schoolSubsystems?.includes('Formação de Professores')
        ));

    const maxClasse = has13th ? 13 : 12;
    if (num >= maxClasse) {
      return { nextLevel: null, isTerminal: true };
    }
    return { nextLevel: `${num + 1}ª Classe`, isTerminal: false };
  }

  return { nextLevel: null, isTerminal: true };
}

export function buildTargetClassName(sourceClass: Class, targetLevel: string): string {
  const sourceLevel = (sourceClass.level || '').trim();
  const sourceName = (sourceClass.name || '').trim();
  if (!sourceLevel || !sourceName) return targetLevel;

  if (sourceLevel === targetLevel) {
    return sourceName;
  }

  const escapedLevel = sourceLevel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const levelRegex = new RegExp(escapedLevel, 'i');
  if (levelRegex.test(sourceName)) {
    return sourceName.replace(levelRegex, targetLevel);
  }

  // Handle "EJA - Módulo 1" where level was "EJA"
  if (sourceLevel.toUpperCase() === 'EJA' && /M[óo]dulo|Etapa/i.test(targetLevel)) {
    return `EJA - ${targetLevel}`;
  }

  const numMatch = sourceName.match(/[-–]\s*([A-Z0-9]+)$/i);
  if (numMatch) {
    return `${targetLevel} - ${numMatch[1]}`;
  }

  return `${targetLevel} (${sourceName})`;
}

export function getSchoolAcademicYears(
  school: School | undefined,
  classes: Class[],
  students: Student[],
  fallbackActiveYear: string
): AcademicYearRecord[] {
  const schoolId = school?.id || 's1';
  const map = new Map<string, AcademicYearRecord>();

  (school?.academicYears || []).forEach((rec) => {
    if (rec && rec.year) {
      map.set(rec.year, { ...rec, schoolId });
    }
  });

  const baselineYear = getSchoolBaselineYear(school, school?.anoLectivo || fallbackActiveYear);
  if (baselineYear && !map.has(baselineYear)) {
    map.set(baselineYear, {
      id: `${schoolId}::${baselineYear}`,
      schoolId,
      year: baselineYear,
      status: school?.anoLectivo && school.anoLectivo !== baselineYear ? 'Encerrado' : 'Activo',
      isBaseline: true,
      createdAt: new Date().toISOString(),
    });
  }

  const currentYear = school?.anoLectivo || fallbackActiveYear;
  if (currentYear && !map.has(currentYear)) {
    map.set(currentYear, {
      id: `${schoolId}::${currentYear}`,
      schoolId,
      year: currentYear,
      status: 'Activo',
      isBaseline: currentYear === baselineYear,
      createdAt: new Date().toISOString(),
    });
  }

  // Discover any additional years attached directly to school classes/students
  classes
    .filter((c) => (c.schoolId || 's1') === schoolId && c.academicYear)
    .forEach((c) => {
      const y = c.academicYear!;
      if (!map.has(y)) {
        map.set(y, {
          id: `${schoolId}::${y}`,
          schoolId,
          year: y,
          status: y === currentYear ? 'Activo' : 'Encerrado',
          createdAt: new Date().toISOString(),
        });
      }
    });

  students
    .filter((s) => (s.schoolId || 's1') === schoolId && s.academicYear)
    .forEach((s) => {
      const y = s.academicYear!;
      if (!map.has(y)) {
        map.set(y, {
          id: `${schoolId}::${y}`,
          schoolId,
          year: y,
          status: y === currentYear ? 'Activo' : 'Encerrado',
          createdAt: new Date().toISOString(),
        });
      }
    });

  return Array.from(map.values()).sort((a, b) => b.year.localeCompare(a.year));
}

export type StudentRolloverAction = 'promote' | 'retain' | 'graduate' | 'skip';

export interface StudentRolloverPreviewItem {
  student: Student;
  sourceClass?: Class;
  average: number;
  threshold: number;
  result: 'Aprovado' | 'Reprovado' | 'Concluído' | 'Desistente' | 'Transferido';
  action: StudentRolloverAction;
  targetLevel: string | null;
  targetClassId: string | null;
  targetClassName: string;
  willCreateTargetClass: boolean;
}

export interface YearRolloverPreview {
  schoolId: string;
  closingYear: string;
  targetNextYear: string;
  items: StudentRolloverPreviewItem[];
  classesToCreate: Class[];
  counts: {
    totalStudents: number;
    approvedCount: number;
    failedCount: number;
    graduatedCount: number;
    skippedCount: number;
    classesCreatedCount: number;
  };
}

export function computeYearRolloverPreview(params: {
  school: School;
  closingYear: string;
  targetNextYear: string;
  schoolClosingClasses: Class[];
  schoolClosingStudents: Student[];
  existingNextYearClasses: Class[];
  existingNextYearStudents: Student[];
  getGrade: (
    studentId: string,
    subjectId: string,
    period: string,
    type?: 'MAC' | 'NPT' | 'AC1' | 'AC2' | 'AC3' | 'Exame' | 'REC'
  ) => number;
  getSubjectsForClass: (cls?: Class) => string[];
  calculateAnnual: (
    studentId: string,
    subjectId: string,
    getGradeFunc: (s: string, sub: string, p: string, t?: any) => number,
    level?: string
  ) => number;
  getGradeScale: (level: string) => { max: number; threshold: number };
}): YearRolloverPreview {
  const {
    school,
    closingYear,
    targetNextYear,
    schoolClosingClasses,
    schoolClosingStudents,
    existingNextYearClasses,
    existingNextYearStudents,
    getGrade,
    getSubjectsForClass,
    calculateAnnual,
    getGradeScale,
  } = params;

  const yearSlug = sanitizeYearSlug(targetNextYear);
  const existingClassById = new Map<string, Class>();
  schoolClosingClasses.forEach((c) => existingClassById.set(c.id, c));

  // Track classes available in targetNextYear (both already-existing and newly planned)
  const targetPoolClasses: Class[] = [...existingNextYearClasses];
  const plannedNewClasses: Class[] = [];
  const plannedClassKeyMap = new Map<string, Class>();

  targetPoolClasses.forEach((c) => {
    const key = `${(c.name || '').trim().toLowerCase()}|${(c.level || '').trim().toLowerCase()}|${(c.course || '').trim().toLowerCase()}|${c.shift}`;
    plannedClassKeyMap.set(key, c);
  });

  // Track already-enrolled originStudentIds in targetNextYear to prevent duplicates if re-run
  const alreadyEnrolledOrigins = new Set<string>();
  existingNextYearStudents.forEach((st) => {
    if (st.originStudentId) alreadyEnrolledOrigins.add(st.originStudentId);
    alreadyEnrolledOrigins.add(st.id);
  });

  const ensureDestinationClass = (sourceClass: Class | undefined, targetLevel: string): { cls: Class; created: boolean } => {
    const fallbackLevel = targetLevel || sourceClass?.level || '1ª Classe';
    const targetName = sourceClass ? buildTargetClassName(sourceClass, fallbackLevel) : `${fallbackLevel} - A`;
    const subsystem = sourceClass ? inferClassSubsystem(sourceClass) : (school.subsystems?.[0] || 'Ensino Geral');
    const course = sourceClass?.course;
    const shift = sourceClass?.shift || 'Manhã';

    const lookupKey = `${targetName.trim().toLowerCase()}|${fallbackLevel.trim().toLowerCase()}|${(course || '').trim().toLowerCase()}|${shift}`;
    const existingExact = plannedClassKeyMap.get(lookupKey);
    if (existingExact) {
      return { cls: existingExact, created: false };
    }

    // Also try matching existing class in next year by level + course + name even if shift changed
    const existingLoose = targetPoolClasses.find(
      (c) =>
        c.level.trim().toLowerCase() === fallbackLevel.trim().toLowerCase() &&
        c.name.trim().toLowerCase() === targetName.trim().toLowerCase()
    );
    if (existingLoose) {
      return { cls: existingLoose, created: false };
    }

    // Need to create new destination class in targetNextYear
    const cleanSourceBase = sourceClass ? sourceClass.id.replace(/^c_/, '') : Math.random().toString(36).slice(2, 8);
    const levelSlug = sanitizeYearSlug(fallbackLevel);
    let candidateId = `c_${yearSlug}_${levelSlug}_${cleanSourceBase}`;
    let counter = 1;
    while (targetPoolClasses.some((c) => c.id === candidateId) || schoolClosingClasses.some((c) => c.id === candidateId)) {
      candidateId = `c_${yearSlug}_${levelSlug}_${cleanSourceBase}_${counter++}`;
    }

    const inheritedSubjects =
      fallbackLevel === sourceClass?.level && sourceClass?.subjects && sourceClass.subjects.length > 0
        ? [...sourceClass.subjects]
        : getSubjectsForClass({
            ...(sourceClass || { id: candidateId, name: targetName, shift, room: 'Sala 01', capacity: 35 }),
            level: fallbackLevel,
            subjects: undefined,
          } as Class);

    const newClass: Class = {
      id: candidateId,
      name: targetName,
      level: fallbackLevel,
      course,
      subsystem,
      shift,
      room: sourceClass?.room || 'Sala 01',
      capacity: sourceClass?.capacity || 35,
      subjects: inheritedSubjects,
      schoolId: school.id,
      academicYear: targetNextYear,
    };

    targetPoolClasses.push(newClass);
    plannedNewClasses.push(newClass);
    plannedClassKeyMap.set(lookupKey, newClass);

    return { cls: newClass, created: true };
  };

  let approvedCount = 0;
  let failedCount = 0;
  let graduatedCount = 0;
  let skippedCount = 0;

  const items: StudentRolloverPreviewItem[] = schoolClosingStudents
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((student) => {
      const sourceClass = student.classId ? existingClassById.get(student.classId) : undefined;
      const level = sourceClass?.level || '';
      const { threshold } = getGradeScale(level);
      const subjects = getSubjectsForClass(sourceClass);
      const sumMfd = subjects.reduce((acc, subj) => acc + calculateAnnual(student.id, subj, getGrade, level), 0);
      const average = subjects.length > 0 ? Number((sumMfd / subjects.length).toFixed(1)) : 0;

      if (student.enrollmentStatus === 'Desistente' || student.enrollmentStatus === 'Transferido') {
        skippedCount += 1;
        return {
          student,
          sourceClass,
          average,
          threshold,
          result: student.enrollmentStatus,
          action: 'skip',
          targetLevel: null,
          targetClassId: null,
          targetClassName: 'Não transita (Desistente/Transferido)',
          willCreateTargetClass: false,
        };
      }

      const originId = student.originStudentId || student.id;
      const isAlreadyInNextYear = alreadyEnrolledOrigins.has(originId) || alreadyEnrolledOrigins.has(student.id);

      const passed = subjects.length > 0 && average >= threshold;

      if (passed) {
        const subsystem = sourceClass ? inferClassSubsystem(sourceClass) : undefined;
        const { nextLevel, isTerminal } = getNextAcademicLevel(level, subsystem, school.subsystems);

        if (isTerminal || !nextLevel) {
          graduatedCount += 1;
          return {
            student,
            sourceClass,
            average,
            threshold,
            result: 'Concluído',
            action: 'graduate',
            targetLevel: null,
            targetClassId: null,
            targetClassName: 'Ciclo Concluído (Certificação / Diploma)',
            willCreateTargetClass: false,
          };
        }

        if (isAlreadyInNextYear) {
          skippedCount += 1;
          return {
            student,
            sourceClass,
            average,
            threshold,
            result: 'Aprovado',
            action: 'skip',
            targetLevel: nextLevel,
            targetClassId: null,
            targetClassName: `Já matriculado em ${targetNextYear}`,
            willCreateTargetClass: false,
          };
        }

        approvedCount += 1;
        const dest = ensureDestinationClass(sourceClass, nextLevel);
        return {
          student,
          sourceClass,
          average,
          threshold,
          result: 'Aprovado',
          action: 'promote',
          targetLevel: nextLevel,
          targetClassId: dest.cls.id,
          targetClassName: dest.cls.name,
          willCreateTargetClass: dest.created,
        };
      }

      // Reprovado: permanece na mesma classe no próximo ano lectivo
      if (isAlreadyInNextYear) {
        skippedCount += 1;
        return {
          student,
          sourceClass,
          average,
          threshold,
          result: 'Reprovado',
          action: 'skip',
          targetLevel: level || 'Mesma Classe',
          targetClassId: null,
          targetClassName: `Já matriculado em ${targetNextYear}`,
          willCreateTargetClass: false,
        };
      }

      failedCount += 1;
      const sameLevel = level || '1ª Classe';
      const dest = ensureDestinationClass(sourceClass, sameLevel);
      return {
        student,
        sourceClass,
        average,
        threshold,
        result: 'Reprovado',
        action: 'retain',
        targetLevel: sameLevel,
        targetClassId: dest.cls.id,
        targetClassName: dest.cls.name,
        willCreateTargetClass: dest.created,
      };
    });

  return {
    schoolId: school.id,
    closingYear,
    targetNextYear,
    items,
    classesToCreate: plannedNewClasses,
    counts: {
      totalStudents: schoolClosingStudents.length,
      approvedCount,
      failedCount,
      graduatedCount,
      skippedCount,
      classesCreatedCount: plannedNewClasses.length,
    },
  };
}

export function executeYearRollover(params: {
  preview: YearRolloverPreview;
  school: School;
  closedByName: string;
  allExistingStudentIds: Set<string>;
}): {
  createdClasses: Class[];
  createdStudents: Student[];
  closingStudentUpdatesById: Map<string, Student>;
  updatedAcademicYears: AcademicYearRecord[];
} {
  const { preview, school, closedByName, allExistingStudentIds } = params;
  const nowIso = new Date().toISOString();
  const yearSlug = sanitizeYearSlug(preview.targetNextYear);

  const createdStudents: Student[] = [];
  const closingStudentUpdatesById = new Map<string, Student>();
  const usedIds = new Set<string>(allExistingStudentIds);

  preview.items.forEach((item, idx) => {
    // 1. Keep closing-year student row intact in closingYear, stamped with year & final outcome
    const updatedClosing: Student = {
      ...item.student,
      schoolId: school.id,
      academicYear: preview.closingYear,
      promotionResult: item.result,
    };
    closingStudentUpdatesById.set(item.student.id, updatedClosing);

    // 2. Enroll promoted (next class) and retained (same class) students into targetNextYear with fresh enrollment IDs
    if ((item.action === 'promote' || item.action === 'retain') && item.targetClassId) {
      const originId = item.student.originStudentId || item.student.id;
      let nextStudentId = `stu_${yearSlug}_${originId.replace(/^stu_/, '')}`;
      let suffix = 1;
      while (usedIds.has(nextStudentId)) {
        nextStudentId = `stu_${yearSlug}_${originId.replace(/^stu_/, '')}_${idx}_${suffix++}`;
      }
      usedIds.add(nextStudentId);

      createdStudents.push({
        id: nextStudentId,
        name: item.student.name,
        bi: item.student.bi,
        birthDate: item.student.birthDate,
        gender: item.student.gender,
        guardianName: item.student.guardianName,
        guardianPhone: item.student.guardianPhone,
        classId: item.targetClassId,
        enrollmentStatus: 'Matriculado',
        enrollmentDate: nowIso,
        schoolId: school.id,
        residentialZone: item.student.residentialZone,
        academicYear: preview.targetNextYear,
        originStudentId: originId,
        previousClassId: item.student.classId,
      });
    }
  });

  const existingRecords = Array.isArray(school.academicYears) ? [...school.academicYears] : [];
  const summary = {
    totalStudents: preview.counts.totalStudents,
    approvedCount: preview.counts.approvedCount,
    failedCount: preview.counts.failedCount,
    graduatedCount: preview.counts.graduatedCount,
    skippedCount: preview.counts.skippedCount,
    classesCreatedCount: preview.counts.classesCreatedCount,
    targetNextYear: preview.targetNextYear,
    closedAt: nowIso,
    closedBy: closedByName,
  };

  let foundClosing = false;
  let foundNext = false;
  const baselineYear = getSchoolBaselineYear(school, preview.closingYear);

  const updatedRecords: AcademicYearRecord[] = existingRecords.map((rec) => {
    if (rec.year === preview.closingYear) {
      foundClosing = true;
      return {
        ...rec,
        schoolId: school.id,
        status: 'Encerrado',
        closedAt: nowIso,
        closedBy: closedByName,
        summary,
      };
    }
    if (rec.year === preview.targetNextYear) {
      foundNext = true;
      return {
        ...rec,
        schoolId: school.id,
        status: 'Activo',
      };
    }
    return {
      ...rec,
      schoolId: school.id,
      status: rec.status === 'Activo' ? 'Encerrado' : rec.status,
    };
  });

  if (!foundClosing) {
    updatedRecords.push({
      id: `${school.id}::${preview.closingYear}`,
      schoolId: school.id,
      year: preview.closingYear,
      status: 'Encerrado',
      isBaseline: preview.closingYear === baselineYear,
      createdAt: nowIso,
      closedAt: nowIso,
      closedBy: closedByName,
      summary,
    });
  }

  if (!foundNext) {
    updatedRecords.push({
      id: `${school.id}::${preview.targetNextYear}`,
      schoolId: school.id,
      year: preview.targetNextYear,
      status: 'Activo',
      createdAt: nowIso,
    });
  }

  updatedRecords.sort((a, b) => b.year.localeCompare(a.year));

  return {
    createdClasses: preview.classesToCreate,
    createdStudents,
    closingStudentUpdatesById,
    updatedAcademicYears: updatedRecords,
  };
}
