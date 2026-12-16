import React, { useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  FileDown,
  Printer,
  ChevronDown,
  ChevronRight,
  Search,
  Save,
  Lock,
  Check,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Copy,
  Sliders
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Class,
  Grade,
  RecursoLevelConfig,
  RecursoNonEligibleBehavior,
  SchoolRecursoConfig,
  SchoolSettings,
  Student,
  SystemUser,
  AngolanEducationSubsystem
} from './types';
import { ANGOLA_EDUCATION_SUBSYSTEMS, ANGOLA_INSIGNIA_URL, ANGOLA_INSIGNIA_FALLBACK, inferClassSubsystem } from './constants';
import { fetchRecursoConfigFromSupabase, upsertRecursoConfigToSupabase } from './supabase';

type RecursoTab = 'resumo' | 'alunos_recurso' | 'disciplinas' | 'todos_alunos' | 'config';
type GroupByMode = 'turma' | 'classe';
type BasePeriod = 'Anual' | '1º Trimestre' | '2º Trimestre' | '3º Trimestre';
type EvalPhase = 'pre_recurso' | 'pos_recurso';
type StudentOutcome = 'Aprovado' | 'Em Recurso' | 'Reprovado' | 'Não Avaliado' | 'Desistente' | 'Transferido';

interface SubjectResult {
  subject: string;
  baseGrade: number;
  recGrade: number;
  finalGrade: number;
  hasGrade: boolean;
  allowsRecurso: boolean;
  state: 'aprovada' | 'recurso' | 'reprovada_pos_rec' | 'reprovada_min' | 'reprovada_sem_rec' | 'neg_dispensada' | 'sem_nota';
}

interface EvaluatedStudentRow {
  student: Student;
  classItem: Class;
  average: number | null;
  threshold: number;
  maxScale: number;
  outcome: StudentOutcome;
  reason?: string;
  recursoSubjects: SubjectResult[];
  failedSubjects: SubjectResult[];
  dispensedNegatives: SubjectResult[];
  subjectResults: SubjectResult[];
}

interface GroupSummaryRow {
  key: string;
  label: string;
  meta: string;
  level: string;
  turmaCount: number;
  classId?: string;
  matriculados: number;
  avaliados: number;
  aprovados: number;
  emRecurso: number;
  reprovados: number;
  desistentes: number;
  transferidos: number;
  naoAvaliados: number;
  totalProvasRecurso: number;
  taxaAprovacao: number;
  taxaRecurso: number;
  taxaReprovacao: number;
  topRecursoSubjects: Array<{ subject: string; count: number }>;
}

interface SubjectSummaryRow {
  subject: string;
  levelsWithRecurso: number;
  levelsWithoutRecurso: number;
  allowsRecursoLabel: 'Vai a Recurso' | 'Não leva a Recurso' | 'Misto (por classe)';
  avaliados: number;
  aprovados: number;
  emRecurso: number;
  reprovados: number;
  negDispensadas: number;
}

type SortKey = 'label' | 'matriculados' | 'avaliados' | 'aprovados' | 'emRecurso' | 'reprovados' | 'totalProvasRecurso';

interface RecursoViewProps {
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
  currentSchoolId: string;
  schoolSubsystems?: AngolanEducationSubsystem[];
  currentUser: SystemUser | null;
  showToast?: (message: string, type: 'success' | 'error' | 'info' | 'warning') => void;
  onAuditLog?: (action: string, details: string) => void;
  preferredLevel?: string;
}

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

function normalizeLevelLabel(level: string = ''): string {
  const t = level.trim();
  const match = t.match(/^(\d{1,2})\s*[ªaºo]\s*(classe)?$/i);
  if (match) return `${match[1]}ª Classe`;
  return t;
}

function sortLevels(a: string, b: string): number {
  const ia = LEVEL_ORDER.findIndex((l) => l.toLowerCase() === normalizeLevelLabel(a).toLowerCase());
  const ib = LEVEL_ORDER.findIndex((l) => l.toLowerCase() === normalizeLevelLabel(b).toLowerCase());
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
  if (normalizeLevelLabel(level).match(/^(10ª|11ª|12ª|13ª)\s*Classe/i)) {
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
  getGrade: RecursoViewProps['getGrade'],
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

function calcPreRecursoAnnual(
  studentId: string,
  subjectId: string,
  getGrade: RecursoViewProps['getGrade'],
  level: string
): number {
  const mt1 = calcMT(studentId, subjectId, '1º Trimestre', getGrade, level);
  const mt2 = calcMT(studentId, subjectId, '2º Trimestre', getGrade, level);
  const mt3 = calcMT(studentId, subjectId, '3º Trimestre', getGrade, level);
  if (isExamClass(level)) {
    const en = getGrade(studentId, subjectId, 'Exame', 'Exame') || getGrade(studentId, subjectId, 'Exame', 'NPT') || 0;
    if (en > 0) return roundGrade(0.6 * mt3 + 0.4 * en);
    return roundGrade(mt3);
  }
  return roundGrade((mt1 + mt2 + mt3) / 3);
}

function formatPct(val: number): string {
  return `${val.toFixed(1).replace('.', ',')}%`;
}

function getStorageKey(schoolId: string): string {
  return `edugest_recurso_config_${schoolId || 's1'}`;
}

function buildDefaultLevelConfig(level: string, subjects: string[]): RecursoLevelConfig {
  return {
    level,
    recursoSubjects: [...subjects],
    nonRecursoSubjects: [],
    nonEligibleBehavior: 'ignore',
    limitEnabled: true,
    maxSubjectsAllowed: 2,
    minAccessGrade: 0
  };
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
    // ignore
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

export function RecursoView({
  classes,
  students,
  grades,
  getGrade,
  schoolSettings,
  currentSchoolId,
  schoolSubsystems,
  currentUser,
  showToast,
  onAuditLog,
  preferredLevel
}: RecursoViewProps) {
  // ONLY Administrador and Super-Administrador can configure which subjects go to recurso
  const isAdmin = currentUser?.role === 'Administrador' || currentUser?.role === 'Super-Administrador';
  const effectiveSchoolId =
    currentSchoolId && currentSchoolId !== 'all'
      ? currentSchoolId
      : currentUser?.schoolId || classes[0]?.schoolId || 's1';

  const [activeTab, setActiveTab] = useState<RecursoTab>('resumo');
  const [groupBy, setGroupBy] = useState<GroupByMode>('turma');
  const [basePeriod, setBasePeriod] = useState<BasePeriod>('Anual');
  const [evalPhase, setEvalPhase] = useState<EvalPhase>('pre_recurso');

  // Filters
  const [subsystemFilter, setSubsystemFilter] = useState<string>('Todos');
  const [levelFilter, setLevelFilter] = useState<string>('Todos');
  const [classFilter, setClassFilter] = useState<string>('Todas');
  const [subjectFilter, setSubjectFilter] = useState<string>('Todas');
  const [shiftFilter, setShiftFilter] = useState<string>('Todos');
  const [outcomeFilter, setOutcomeFilter] = useState<string>('Todos');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [sortKey, setSortKey] = useState<SortKey>('label');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // Detail modal
  const [selectedStudentRow, setSelectedStudentRow] = useState<EvaluatedStudentRow | null>(null);

  // Scoped classes (Professors only see assigned classes)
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

  const classCountByLevel = useMemo(() => {
    const map = new Map<string, number>();
    scopedClasses.forEach((c) => {
      const key = normalizeLevelLabel(c.level);
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [scopedClasses]);

  // All distinct subjects per level from school's classes
  const subjectsByLevelMap = useMemo(() => {
    const map = new Map<string, string[]>();
    scopedClasses.forEach((cls) => {
      const key = normalizeLevelLabel(cls.level);
      const list = map.get(key) || [];
      const set = new Set(list);
      getSubjectsForClass(cls).forEach((s) => set.add(s));
      map.set(key, Array.from(set));
    });
    return map;
  }, [scopedClasses]);

  // Persisted Recurso Configuration
  const [savedConfig, setSavedConfig] = useState<SchoolRecursoConfig>(() => {
    try {
      const raw = localStorage.getItem(getStorageKey(effectiveSchoolId));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.levels) return parsed;
      }
    } catch {
      // ignore
    }
    return {
      schoolId: effectiveSchoolId,
      levels: {},
      updatedAt: '',
      updatedBy: ''
    };
  });

  // Draft config for editing in Configurar tab
  const [draftLevels, setDraftLevels] = useState<Record<string, RecursoLevelConfig>>(() => savedConfig.levels);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showOnlyActiveLevels, setShowOnlyActiveLevels] = useState(false);

  // Full list of configurable levels (always includes 12ª Classe and all official Angolan levels)
  const configLevels = useMemo(() => {
    const set = new Set<string>(LEVEL_ORDER);
    (schoolSettings.customLevels || []).forEach((lv) => {
      const n = normalizeLevelLabel(lv);
      if (n) set.add(n);
    });
    scopedClasses.forEach((c) => {
      const n = normalizeLevelLabel(c.level);
      if (n) set.add(n);
    });
    Object.keys(savedConfig.levels || {}).forEach((lv) => {
      const n = normalizeLevelLabel(lv);
      if (n) set.add(n);
    });
    Object.keys(draftLevels || {}).forEach((lv) => {
      const n = normalizeLevelLabel(lv);
      if (n) set.add(n);
    });
    return Array.from(set).sort(sortLevels);
  }, [scopedClasses, schoolSettings.customLevels, savedConfig.levels, draftLevels]);

  const activeSchoolLevels = useMemo(() => {
    const set = new Set<string>();
    scopedClasses.forEach((c) => {
      const n = normalizeLevelLabel(c.level);
      if (n) set.add(n);
    });
    return Array.from(set).sort(sortLevels);
  }, [scopedClasses]);

  // Filter dropdown levels: for Professors, keep assigned classes; for Admins/Secretários, show all official + school levels
  const availableLevels = useMemo(() => {
    if (currentUser?.role === 'Professor') return activeSchoolLevels;
    return configLevels;
  }, [currentUser?.role, activeSchoolLevels, configLevels]);

  const displayedConfigLevels = useMemo(() => {
    if (showOnlyActiveLevels && activeSchoolLevels.length > 0) return activeSchoolLevels;
    return configLevels;
  }, [showOnlyActiveLevels, activeSchoolLevels, configLevels]);

  const [configSelectedLevel, setConfigSelectedLevel] = useState<string>(() => {
    if (preferredLevel) return normalizeLevelLabel(preferredLevel);
    return activeSchoolLevels[0] || configLevels[0] || '1ª Classe';
  });
  const [customSubjectInput, setCustomSubjectInput] = useState('');
  const [copyTargetLevel, setCopyTargetLevel] = useState('');

  // Reload config when active school changes + hydrate from Supabase if available
  useEffect(() => {
    let active = true;
    let localCfg: SchoolRecursoConfig = {
      schoolId: effectiveSchoolId,
      levels: {},
      updatedAt: '',
      updatedBy: ''
    };
    try {
      const raw = localStorage.getItem(getStorageKey(effectiveSchoolId));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.levels) localCfg = parsed;
      }
    } catch {
      // ignore
    }
    setSavedConfig(localCfg);
    setDraftLevels(localCfg.levels);
    setHasUnsavedChanges(false);

    fetchRecursoConfigFromSupabase(effectiveSchoolId).then((cloudCfg) => {
      if (!active || !cloudCfg) return;
      if (!localCfg.updatedAt || (cloudCfg.updatedAt && cloudCfg.updatedAt >= localCfg.updatedAt)) {
        setSavedConfig(cloudCfg);
        setDraftLevels(cloudCfg.levels);
        try {
          localStorage.setItem(getStorageKey(effectiveSchoolId), JSON.stringify(cloudCfg));
        } catch {
          // ignore
        }
      }
    });

    return () => {
      active = false;
    };
  }, [effectiveSchoolId]);

  useEffect(() => {
    if (!preferredLevel) return;
    const norm = normalizeLevelLabel(preferredLevel);
    setConfigSelectedLevel(norm);
    setLevelFilter(norm);
    setClassFilter('Todas');
  }, [preferredLevel]);

  useEffect(() => {
    if (configLevels.length > 0 && !configLevels.includes(configSelectedLevel)) {
      setConfigSelectedLevel(activeSchoolLevels[0] || configLevels[0]);
    }
  }, [configLevels, activeSchoolLevels, configSelectedLevel]);

  // Helper to resolve effective rule for any level
  const getLevelRule = useMemo(() => {
    return (level: string, source: Record<string, RecursoLevelConfig> = savedConfig.levels): RecursoLevelConfig => {
      const normLevel = normalizeLevelLabel(level);
      const knownSubjects = subjectsByLevelMap.get(normLevel) || getSubjectsByLevel(normLevel);
      const stored = source[normLevel] || source[level];
      if (!stored) return buildDefaultLevelConfig(normLevel, knownSubjects);

      const nonSet = new Set(stored.nonRecursoSubjects || []);
      const recSet = new Set(stored.recursoSubjects || []);
      // Any new subject added to the class not explicitly placed in nonRecurso defaults to recurso
      const mergedRec = Array.from(recSet);
      knownSubjects.forEach((s) => {
        if (!nonSet.has(s) && !recSet.has(s)) mergedRec.push(s);
      });
      return {
        level: normLevel,
        recursoSubjects: mergedRec,
        nonRecursoSubjects: Array.from(nonSet),
        nonEligibleBehavior: stored.nonEligibleBehavior === 'direct_fail' ? 'direct_fail' : 'ignore',
        limitEnabled: stored.limitEnabled !== undefined ? Boolean(stored.limitEnabled) : true,
        maxSubjectsAllowed: Math.max(1, Number(stored.maxSubjectsAllowed) || 2),
        minAccessGrade: Math.max(0, Number(stored.minAccessGrade) || 0)
      };
    };
  }, [savedConfig.levels, subjectsByLevelMap]);

  // Config editing helpers (strictly guarded by isAdmin)
  const updateDraftLevel = (level: string, updater: (prev: RecursoLevelConfig) => RecursoLevelConfig) => {
    if (!isAdmin) {
      showToast?.('Apenas o Administrador pode configurar as disciplinas de recurso.', 'error');
      return;
    }
    setDraftLevels((prev) => {
      const current = getLevelRule(level, prev);
      return {
        ...prev,
        [level]: updater(current)
      };
    });
    setHasUnsavedChanges(true);
  };

  const handleToggleSubjectRecurso = (level: string, subject: string, allow: boolean) => {
    updateDraftLevel(level, (cfg) => {
      const rec = new Set(cfg.recursoSubjects);
      const non = new Set(cfg.nonRecursoSubjects);
      if (allow) {
        rec.add(subject);
        non.delete(subject);
      } else {
        non.add(subject);
        rec.delete(subject);
      }
      return {
        ...cfg,
        recursoSubjects: Array.from(rec),
        nonRecursoSubjects: Array.from(non)
      };
    });
  };

  const handleBulkSetSubjects = (level: string, allowAll: boolean) => {
    updateDraftLevel(level, (cfg) => {
      const all = Array.from(
        new Set([...(subjectsByLevelMap.get(level) || []), ...cfg.recursoSubjects, ...cfg.nonRecursoSubjects])
      );
      return {
        ...cfg,
        recursoSubjects: allowAll ? all : [],
        nonRecursoSubjects: allowAll ? [] : all
      };
    });
  };

  const handleAddCustomSubjectToConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !configSelectedLevel) return;
    const name = customSubjectInput.trim();
    if (!name) return;
    handleToggleSubjectRecurso(configSelectedLevel, name, true);
    setCustomSubjectInput('');
  };

  const handleCopyRuleToLevel = () => {
    if (!isAdmin || !configSelectedLevel || !copyTargetLevel || copyTargetLevel === configSelectedLevel) return;
    const sourceRule = getLevelRule(configSelectedLevel, draftLevels);
    const nonSet = new Set(sourceRule.nonRecursoSubjects);
    const targets = copyTargetLevel === '__ALL__'
      ? configLevels.filter((l) => l !== configSelectedLevel)
      : [copyTargetLevel];

    setDraftLevels((prev) => {
      const next = { ...prev };
      targets.forEach((lvl) => {
        const lvlSubjects = subjectsByLevelMap.get(lvl) || getSubjectsByLevel(lvl);
        const rec: string[] = [];
        const non: string[] = [];
        lvlSubjects.forEach((s) => {
          if (nonSet.has(s)) non.push(s);
          else rec.push(s);
        });
        next[lvl] = {
          level: lvl,
          recursoSubjects: rec,
          nonRecursoSubjects: non,
          nonEligibleBehavior: sourceRule.nonEligibleBehavior,
          limitEnabled: sourceRule.limitEnabled,
          maxSubjectsAllowed: sourceRule.maxSubjectsAllowed,
          minAccessGrade:
            getGradeScale(lvl).max === getGradeScale(configSelectedLevel).max
              ? sourceRule.minAccessGrade
              : 0
        };
      });
      return next;
    });
    setHasUnsavedChanges(true);
    setCopyTargetLevel('');
    showToast?.(
      copyTargetLevel === '__ALL__'
        ? `Regras de ${configSelectedLevel} aplicadas às restantes classes (guarde para confirmar).`
        : `Regras copiadas para ${copyTargetLevel} (guarde para confirmar).`,
      'info'
    );
  };

  const handleSaveConfig = async () => {
    if (!isAdmin) {
      showToast?.('Acesso negado: apenas o Administrador pode guardar esta configuração.', 'error');
      return;
    }
    const normalizedLevels: Record<string, RecursoLevelConfig> = {};
    const levelsToPersist = new Set<string>([
      ...activeSchoolLevels,
      ...Object.keys(draftLevels).map(normalizeLevelLabel),
      ...(configSelectedLevel ? [normalizeLevelLabel(configSelectedLevel)] : [])
    ]);
    levelsToPersist.forEach((lvl) => {
      normalizedLevels[lvl] = getLevelRule(lvl, draftLevels);
    });

    const nextConfig: SchoolRecursoConfig = {
      schoolId: effectiveSchoolId,
      levels: normalizedLevels,
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser?.name || 'Administrador'
    };

    setSavedConfig(nextConfig);
    setDraftLevels(normalizedLevels);
    setHasUnsavedChanges(false);

    try {
      localStorage.setItem(getStorageKey(effectiveSchoolId), JSON.stringify(nextConfig));
    } catch {
      // ignore
    }
    upsertRecursoConfigToSupabase(nextConfig);
    onAuditLog?.(
      'Configurar Disciplinas de Recurso',
      `Actualizou regras de recurso para ${Object.keys(normalizedLevels).length} classe(s)`
    );
    showToast?.('Configuração das disciplinas de recurso guardada com sucesso!', 'success');
  };

  // Single O(G) pass grade presence index
  const gradePresence = useMemo(() => {
    const byStudentAny = new Set<string>();
    const byStudentPeriod = new Set<string>();
    const byStudentSubAny = new Set<string>();
    const byStudentSubPeriod = new Set<string>();

    for (let i = 0; i < grades.length; i++) {
      const g = grades[i];
      const hasAny =
        (typeof g.value === 'number' && g.value > 0) ||
        (typeof g.notaExame === 'number' && g.notaExame > 0) ||
        (typeof g.notaRecurso === 'number' && g.notaRecurso > 0);
      if (!hasAny) continue;

      byStudentAny.add(g.studentId);
      byStudentSubAny.add(`${g.studentId}\0${g.subjectId}`);

      if (g.period === '1º Trimestre' || g.period === '2º Trimestre' || g.period === '3º Trimestre') {
        if (typeof g.value === 'number' && g.value > 0) {
          byStudentPeriod.add(`${g.studentId}\0${g.period}`);
          byStudentSubPeriod.add(`${g.studentId}\0${g.subjectId}\0${g.period}`);
        }
      }
    }

    return { byStudentAny, byStudentPeriod, byStudentSubAny, byStudentSubPeriod };
  }, [grades]);

  const availableSubsystems = useMemo(() => {
    const set = new Set<AngolanEducationSubsystem>(schoolSubsystems || []);
    scopedClasses.forEach((c) => set.add(inferClassSubsystem(c)));
    return ANGOLA_EDUCATION_SUBSYSTEMS.filter((m) => set.size === 0 || set.has(m.id));
  }, [schoolSubsystems, scopedClasses]);

  const filteredAvailableLevels = useMemo(() => {
    const set = new Set<string>();
    scopedClasses.forEach((c) => {
      if (subsystemFilter !== 'Todos' && inferClassSubsystem(c) !== subsystemFilter) return;
      set.add(normalizeLevelLabel(c.level));
    });
    return Array.from(set).sort(sortLevels);
  }, [scopedClasses, subsystemFilter]);

  // Visible classes based on subsystem/level/class/shift filters
  const classOptionsForFilter = useMemo(
    () =>
      scopedClasses.filter((c) => {
        if (subsystemFilter !== 'Todos' && inferClassSubsystem(c) !== subsystemFilter) return false;
        if (levelFilter !== 'Todos' && normalizeLevelLabel(c.level) !== normalizeLevelLabel(levelFilter)) return false;
        if (shiftFilter !== 'Todos' && c.shift !== shiftFilter) return false;
        return true;
      }),
    [scopedClasses, subsystemFilter, levelFilter, shiftFilter]
  );

  const visibleClasses = useMemo(
    () =>
      classOptionsForFilter.filter((c) => {
        if (classFilter !== 'Todas' && c.id !== classFilter) return false;
        return true;
      }),
    [classOptionsForFilter, classFilter]
  );

  const allVisibleSubjects = useMemo(() => {
    const set = new Set<string>();
    visibleClasses.forEach((c) => getSubjectsForClass(c).forEach((s) => set.add(s)));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt'));
  }, [visibleClasses]);

  // Core evaluation engine across all visible classes & students
  const evaluatedRows = useMemo<EvaluatedStudentRow[]>(() => {
    const classMap = new Map<string, Class>();
    visibleClasses.forEach((c) => classMap.set(c.id, c));

    const rows: EvaluatedStudentRow[] = [];

    for (let i = 0; i < students.length; i++) {
      const st = students[i];
      const cls = classMap.get(st.classId);
      if (!cls) continue;

      const subjects = getSubjectsForClass(cls);
      const { max: maxScale, threshold } = getGradeScale(cls.level);
      const rule = getLevelRule(cls.level, savedConfig.levels);
      const nonRecursoSet = new Set(rule.nonRecursoSubjects);

      if (st.enrollmentStatus === 'Desistente' || st.enrollmentStatus === 'Transferido') {
        rows.push({
          student: st,
          classItem: cls,
          average: null,
          threshold,
          maxScale,
          outcome: st.enrollmentStatus,
          recursoSubjects: [],
          failedSubjects: [],
          dispensedNegatives: [],
          subjectResults: []
        });
        continue;
      }

      const studentHasGrades =
        basePeriod === 'Anual'
          ? gradePresence.byStudentAny.has(st.id)
          : gradePresence.byStudentPeriod.has(`${st.id}\0${basePeriod}`);

      if (!studentHasGrades || subjects.length === 0) {
        rows.push({
          student: st,
          classItem: cls,
          average: null,
          threshold,
          maxScale,
          outcome: 'Não Avaliado',
          recursoSubjects: [],
          failedSubjects: [],
          dispensedNegatives: [],
          subjectResults: []
        });
        continue;
      }

      const subjectResults: SubjectResult[] = [];
      const recursoSubjects: SubjectResult[] = [];
      const failedSubjects: SubjectResult[] = [];
      const dispensedNegatives: SubjectResult[] = [];
      let sumFinal = 0;
      let gradedCount = 0;

      for (let k = 0; k < subjects.length; k++) {
        const sub = subjects[k];
        const allowsRecurso = !nonRecursoSet.has(sub);
        const subHasGrade =
          basePeriod === 'Anual'
            ? gradePresence.byStudentSubAny.has(`${st.id}\0${sub}`)
            : gradePresence.byStudentSubPeriod.has(`${st.id}\0${sub}\0${basePeriod}`);

        const baseGrade =
          basePeriod === 'Anual'
            ? calcPreRecursoAnnual(st.id, sub, getGrade, cls.level)
            : calcMT(st.id, sub, basePeriod, getGrade, cls.level);

        const recGrade =
          basePeriod === 'Anual'
            ? getGrade(st.id, sub, 'Recurso', 'REC') ||
              getGrade(st.id, sub, 'Recurso', 'Exame') ||
              getGrade(st.id, sub, 'Exame', 'REC') ||
              0
            : 0;

        if (!subHasGrade) {
          subjectResults.push({
            subject: sub,
            baseGrade: 0,
            recGrade: 0,
            finalGrade: 0,
            hasGrade: false,
            allowsRecurso,
            state: 'sem_nota'
          });
          continue;
        }

        gradedCount++;
        let finalGrade = baseGrade;
        let state: SubjectResult['state'] = 'aprovada';

        if (baseGrade >= threshold) {
          state = 'aprovada';
        } else if (allowsRecurso) {
          if (basePeriod === 'Anual' && evalPhase === 'pos_recurso' && recGrade > 0) {
            finalGrade = roundGrade(recGrade);
            if (finalGrade >= threshold) {
              state = 'aprovada';
            } else {
              state = 'reprovada_pos_rec';
            }
          } else if (rule.minAccessGrade > 0 && baseGrade < rule.minAccessGrade) {
            state = 'reprovada_min';
          } else {
            state = 'recurso';
          }
        } else {
          // Subject configured as "Não leva a Recurso"
          if (rule.nonEligibleBehavior === 'direct_fail') {
            state = 'reprovada_sem_rec';
          } else {
            state = 'neg_dispensada';
          }
        }

        sumFinal += finalGrade;
        const sr: SubjectResult = {
          subject: sub,
          baseGrade,
          recGrade,
          finalGrade,
          hasGrade: true,
          allowsRecurso,
          state
        };
        subjectResults.push(sr);

        if (state === 'recurso') recursoSubjects.push(sr);
        else if (state === 'reprovada_pos_rec' || state === 'reprovada_min' || state === 'reprovada_sem_rec') {
          failedSubjects.push(sr);
        } else if (state === 'neg_dispensada') {
          dispensedNegatives.push(sr);
        }
      }

      if (gradedCount === 0) {
        rows.push({
          student: st,
          classItem: cls,
          average: null,
          threshold,
          maxScale,
          outcome: 'Não Avaliado',
          recursoSubjects: [],
          failedSubjects: [],
          dispensedNegatives: [],
          subjectResults
        });
        continue;
      }

      const avg = Number((sumFinal / gradedCount).toFixed(1));
      let outcome: StudentOutcome = 'Aprovado';
      let reason: string | undefined;

      if (failedSubjects.length > 0) {
        outcome = 'Reprovado';
        const firstFail = failedSubjects[0];
        if (firstFail.state === 'reprovada_pos_rec') {
          reason = `Reprovado após exame de recurso (${failedSubjects.map((f) => f.subject).join(', ')})`;
        } else if (firstFail.state === 'reprovada_sem_rec') {
          reason = `Negativa em disciplina sem direito a recurso (${failedSubjects.map((f) => f.subject).join(', ')})`;
        } else {
          reason = `Nota inferior ao mínimo de acesso ao recurso (${rule.minAccessGrade}v)`;
        }
      } else if (rule.limitEnabled && recursoSubjects.length > rule.maxSubjectsAllowed) {
        outcome = 'Reprovado';
        reason = `Excedeu o limite de ${rule.maxSubjectsAllowed} disciplina(s) em recurso (${recursoSubjects.length} negativas)`;
      } else if (recursoSubjects.length > 0) {
        outcome = 'Em Recurso';
        reason = `${recursoSubjects.length} ${recursoSubjects.length === 1 ? 'disciplina' : 'disciplinas'} a recurso`;
      } else {
        outcome = 'Aprovado';
        if (dispensedNegatives.length > 0) {
          reason = `Aprovado (${dispensedNegatives.length} negativa(s) em disciplina sem recurso)`;
        }
      }

      rows.push({
        student: st,
        classItem: cls,
        average: avg,
        threshold,
        maxScale,
        outcome,
        reason,
        recursoSubjects,
        failedSubjects,
        dispensedNegatives,
        subjectResults
      });
    }

    return rows.sort((a, b) => {
      const lv = sortLevels(a.classItem.level, b.classItem.level);
      if (lv !== 0) return lv;
      const cn = a.classItem.name.localeCompare(b.classItem.name, 'pt', { numeric: true });
      if (cn !== 0) return cn;
      return a.student.name.localeCompare(b.student.name, 'pt');
    });
  }, [visibleClasses, students, savedConfig.levels, getLevelRule, basePeriod, evalPhase, gradePresence, getGrade]);

  // Global KPIs
  const totals = useMemo(() => {
    let matriculados = evaluatedRows.length;
    let avaliados = 0;
    let aprovados = 0;
    let emRecurso = 0;
    let reprovados = 0;
    let desistentes = 0;
    let transferidos = 0;
    let naoAvaliados = 0;
    let totalProvasRecurso = 0;

    for (let i = 0; i < evaluatedRows.length; i++) {
      const r = evaluatedRows[i];
      if (r.outcome === 'Desistente') desistentes++;
      else if (r.outcome === 'Transferido') transferidos++;
      else if (r.outcome === 'Não Avaliado') naoAvaliados++;
      else {
        avaliados++;
        if (r.outcome === 'Aprovado') aprovados++;
        else if (r.outcome === 'Em Recurso') {
          emRecurso++;
          totalProvasRecurso += r.recursoSubjects.length;
        } else if (r.outcome === 'Reprovado') reprovados++;
      }
    }

    return {
      matriculados,
      avaliados,
      aprovados,
      emRecurso,
      reprovados,
      desistentes,
      transferidos,
      naoAvaliados,
      totalProvasRecurso,
      taxaAprovacao: avaliados > 0 ? Number(((aprovados / avaliados) * 100).toFixed(1)) : 0,
      taxaRecurso: avaliados > 0 ? Number(((emRecurso / avaliados) * 100).toFixed(1)) : 0,
      taxaReprovacao: avaliados > 0 ? Number(((reprovados / avaliados) * 100).toFixed(1)) : 0
    };
  }, [evaluatedRows]);

  // Grouped summary rows (Por Turma / Por Classe)
  const groupSummaryRows = useMemo<GroupSummaryRow[]>(() => {
    type Acc = {
      label: string;
      meta: string;
      level: string;
      classId?: string;
      turmaIds: Set<string>;
      matriculados: number;
      avaliados: number;
      aprovados: number;
      emRecurso: number;
      reprovados: number;
      desistentes: number;
      transferidos: number;
      naoAvaliados: number;
      totalProvasRecurso: number;
      subCounts: Map<string, number>;
    };

    const map = new Map<string, Acc>();

    // Seed with all visible classes so empty classes still show up cleanly
    visibleClasses.forEach((cls) => {
      const normLvl = normalizeLevelLabel(cls.level);
      const key = groupBy === 'classe' ? normLvl : cls.id;
      const existing = map.get(key);
      if (existing) {
        existing.turmaIds.add(cls.id);
      } else {
        map.set(key, {
          label: groupBy === 'classe' ? normLvl : cls.name,
          meta: groupBy === 'classe' ? '' : `${normLvl} · ${cls.shift}`,
          level: normLvl,
          classId: groupBy === 'turma' ? cls.id : undefined,
          turmaIds: new Set([cls.id]),
          matriculados: 0,
          avaliados: 0,
          aprovados: 0,
          emRecurso: 0,
          reprovados: 0,
          desistentes: 0,
          transferidos: 0,
          naoAvaliados: 0,
          totalProvasRecurso: 0,
          subCounts: new Map()
        });
      }
    });

    evaluatedRows.forEach((r) => {
      const key = groupBy === 'classe' ? normalizeLevelLabel(r.classItem.level) : r.classItem.id;
      const acc = map.get(key);
      if (!acc) return;
      acc.matriculados++;
      if (r.outcome === 'Desistente') acc.desistentes++;
      else if (r.outcome === 'Transferido') acc.transferidos++;
      else if (r.outcome === 'Não Avaliado') acc.naoAvaliados++;
      else {
        acc.avaliados++;
        if (r.outcome === 'Aprovado') acc.aprovados++;
        else if (r.outcome === 'Reprovado') acc.reprovados++;
        else if (r.outcome === 'Em Recurso') {
          acc.emRecurso++;
          acc.totalProvasRecurso += r.recursoSubjects.length;
          r.recursoSubjects.forEach((sr) => {
            acc.subCounts.set(sr.subject, (acc.subCounts.get(sr.subject) || 0) + 1);
          });
        }
      }
    });

    const list: GroupSummaryRow[] = Array.from(map.entries()).map(([key, acc]) => {
      const topRecursoSubjects = Array.from(acc.subCounts.entries())
        .map(([subject, count]) => ({ subject, count }))
        .sort((a, b) => b.count - a.count || a.subject.localeCompare(b.subject, 'pt'));
      return {
        key,
        label: acc.label,
        meta: groupBy === 'classe' ? `${acc.turmaIds.size} ${acc.turmaIds.size === 1 ? 'turma' : 'turmas'}` : acc.meta,
        level: acc.level,
        turmaCount: acc.turmaIds.size,
        classId: acc.classId,
        matriculados: acc.matriculados,
        avaliados: acc.avaliados,
        aprovados: acc.aprovados,
        emRecurso: acc.emRecurso,
        reprovados: acc.reprovados,
        desistentes: acc.desistentes,
        transferidos: acc.transferidos,
        naoAvaliados: acc.naoAvaliados,
        totalProvasRecurso: acc.totalProvasRecurso,
        taxaAprovacao: acc.avaliados > 0 ? Number(((acc.aprovados / acc.avaliados) * 100).toFixed(1)) : 0,
        taxaRecurso: acc.avaliados > 0 ? Number(((acc.emRecurso / acc.avaliados) * 100).toFixed(1)) : 0,
        taxaReprovacao: acc.avaliados > 0 ? Number(((acc.reprovados / acc.avaliados) * 100).toFixed(1)) : 0,
        topRecursoSubjects
      };
    });

    list.sort((a, b) => {
      if (sortKey === 'label') {
        const lv = sortLevels(a.level, b.level);
        const cmp = lv !== 0 ? lv : a.label.localeCompare(b.label, 'pt', { numeric: true });
        return sortDir === 'asc' ? cmp : -cmp;
      }
      const diff = a[sortKey] - b[sortKey];
      return sortDir === 'asc' ? diff : -diff;
    });

    return list;
  }, [visibleClasses, evaluatedRows, groupBy, sortKey, sortDir]);

  // Subject breakdown across visible scope
  const subjectSummaryRows = useMemo<SubjectSummaryRow[]>(() => {
    const map = new Map<
      string,
      {
        recLevels: Set<string>;
        nonLevels: Set<string>;
        avaliados: number;
        aprovados: number;
        emRecurso: number;
        reprovados: number;
        negDispensadas: number;
      }
    >();

    visibleClasses.forEach((cls) => {
      const rule = getLevelRule(cls.level, savedConfig.levels);
      const nonSet = new Set(rule.nonRecursoSubjects);
      getSubjectsForClass(cls).forEach((sub) => {
        const cur = map.get(sub) || {
          recLevels: new Set(),
          nonLevels: new Set(),
          avaliados: 0,
          aprovados: 0,
          emRecurso: 0,
          reprovados: 0,
          negDispensadas: 0
        };
        if (nonSet.has(sub)) cur.nonLevels.add(cls.level);
        else cur.recLevels.add(cls.level);
        map.set(sub, cur);
      });
    });

    evaluatedRows.forEach((r) => {
      if (r.outcome === 'Desistente' || r.outcome === 'Transferido' || r.outcome === 'Não Avaliado') return;
      r.subjectResults.forEach((sr) => {
        if (!sr.hasGrade) return;
        const cur = map.get(sr.subject);
        if (!cur) return;
        cur.avaliados++;
        if (sr.state === 'aprovada') cur.aprovados++;
        else if (sr.state === 'recurso') {
          // Only count toward active recurso exams if the student actually qualified for recurso (not already direct-failed by exceeding max subjects)
          if (r.outcome === 'Em Recurso') cur.emRecurso++;
          else cur.reprovados++;
        } else if (sr.state === 'neg_dispensada') cur.negDispensadas++;
        else cur.reprovados++;
      });
    });

    return Array.from(map.entries())
      .map(([subject, cur]) => ({
        subject,
        levelsWithRecurso: cur.recLevels.size,
        levelsWithoutRecurso: cur.nonLevels.size,
        allowsRecursoLabel: (cur.recLevels.size > 0 && cur.nonLevels.size > 0
          ? 'Misto (por classe)'
          : cur.nonLevels.size > 0
          ? 'Não leva a Recurso'
          : 'Vai a Recurso') as SubjectSummaryRow['allowsRecursoLabel'],
        avaliados: cur.avaliados,
        aprovados: cur.aprovados,
        emRecurso: cur.emRecurso,
        reprovados: cur.reprovados,
        negDispensadas: cur.negDispensadas
      }))
      .sort((a, b) => b.emRecurso - a.emRecurso || a.subject.localeCompare(b.subject, 'pt'));
  }, [visibleClasses, evaluatedRows, getLevelRule, savedConfig.levels]);

  // Filtered list of students going to recurso
  const recursoStudentsList = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return evaluatedRows.filter((r) => {
      if (r.outcome !== 'Em Recurso') return false;
      if (subjectFilter !== 'Todas' && !r.recursoSubjects.some((sr) => sr.subject === subjectFilter)) return false;
      if (
        q &&
        !r.student.name.toLowerCase().includes(q) &&
        !(r.student.bi || '').toLowerCase().includes(q) &&
        !r.classItem.name.toLowerCase().includes(q) &&
        !r.recursoSubjects.some((sr) => sr.subject.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [evaluatedRows, subjectFilter, searchTerm]);

  // Filtered list of all students (Aprovados, Em Recurso, Reprovados, etc.)
  const allFilteredStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return evaluatedRows.filter((r) => {
      if (outcomeFilter !== 'Todos' && r.outcome !== outcomeFilter) return false;
      if (
        subjectFilter !== 'Todas' &&
        !r.recursoSubjects.some((sr) => sr.subject === subjectFilter) &&
        !r.failedSubjects.some((sr) => sr.subject === subjectFilter)
      ) {
        return false;
      }
      if (
        q &&
        !r.student.name.toLowerCase().includes(q) &&
        !(r.student.bi || '').toLowerCase().includes(q) &&
        !r.classItem.name.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [evaluatedRows, outcomeFilter, subjectFilter, searchTerm]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'label' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown size={12} className="text-neutral-300 shrink-0" />;
    return sortDir === 'asc' ? <ArrowUp size={12} className="text-slate-900" /> : <ArrowDown size={12} className="text-slate-900" />;
  };

  // Export Excel with complete sheets
  const handleExportExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      const summaryExport = groupSummaryRows.map((r, i) => ({
        Nº: i + 1,
        [groupBy === 'classe' ? 'Classe' : 'Turma']: r.label,
        [groupBy === 'classe' ? 'Turmas' : 'Classe / Turno']: r.meta,
        Total_Matriculados: r.matriculados,
        Avaliados: r.avaliados,
        Aprovados: r.aprovados,
        Taxa_Aprovacao: `${r.taxaAprovacao.toFixed(1)}%`,
        Em_Recurso: r.emRecurso,
        Taxa_Recurso: `${r.taxaRecurso.toFixed(1)}%`,
        Provas_Recurso: r.totalProvasRecurso,
        Reprovados: r.reprovados,
        Taxa_Reprovacao: `${r.taxaReprovacao.toFixed(1)}%`,
        Disciplinas_Recurso: r.topRecursoSubjects.map((s) => `${s.subject} (${s.count})`).join('; ')
      }));
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(summaryExport),
        groupBy === 'classe' ? 'Resumo_Por_Classe' : 'Resumo_Por_Turma'
      );

      const recExport = recursoStudentsList.map((r, i) => ({
        Nº: i + 1,
        Aluno: r.student.name,
        BI: r.student.bi || '',
        Classe: r.classItem.level,
        Turma: r.classItem.name,
        Turno: r.classItem.shift,
        Media_Geral: r.average !== null ? r.average.toFixed(1) : '—',
        Qtd_Disciplinas_Recurso: r.recursoSubjects.length,
        Disciplinas_Recurso: r.recursoSubjects.map((s) => `${s.subject} (${s.baseGrade}v)`).join('; ')
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(recExport), 'Alunos_Em_Recurso');

      const subExport = subjectSummaryRows.map((s, i) => ({
        Nº: i + 1,
        Disciplina: s.subject,
        Regra_Recurso: s.allowsRecursoLabel,
        Avaliados: s.avaliados,
        Aprovados: s.aprovados,
        Em_Recurso: s.emRecurso,
        Reprovados: s.reprovados,
        Negativas_Sem_Recurso: s.negDispensadas
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(subExport), 'Por_Disciplina');

      const approvedExport = evaluatedRows
        .filter((r) => r.outcome === 'Aprovado')
        .map((r, i) => ({
          Nº: i + 1,
          Aluno: r.student.name,
          Classe: r.classItem.level,
          Turma: r.classItem.name,
          Media_Geral: r.average !== null ? r.average.toFixed(1) : '—',
          Situacao: 'Aprovado'
        }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(approvedExport), 'Aprovados');

      const failedExport = evaluatedRows
        .filter((r) => r.outcome === 'Reprovado')
        .map((r, i) => ({
          Nº: i + 1,
          Aluno: r.student.name,
          Classe: r.classItem.level,
          Turma: r.classItem.name,
          Media_Geral: r.average !== null ? r.average.toFixed(1) : '—',
          Motivo: r.reason || 'Reprovado',
          Disciplinas_Negativas: [...r.failedSubjects, ...r.recursoSubjects]
            .map((s) => `${s.subject} (${s.finalGrade}v)`)
            .join('; ')
        }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(failedExport), 'Reprovados');

      const cfgExport = configLevels
        .filter((lvl) => activeSchoolLevels.includes(lvl) || Boolean(savedConfig.levels[lvl]))
        .map((lvl) => {
        const rule = getLevelRule(lvl, savedConfig.levels);
        return {
          Classe: lvl,
          Disciplinas_Com_Recurso: rule.recursoSubjects.join('; '),
          Disciplinas_Sem_Recurso: rule.nonRecursoSubjects.join('; '),
          Negativa_Sem_Recurso:
            rule.nonEligibleBehavior === 'direct_fail' ? 'Reprovação directa' : 'Não leva a recurso',
          Limite_Disciplinas: rule.limitEnabled ? rule.maxSubjectsAllowed : 'Sem limite',
          Nota_Minima_Acesso: rule.minAccessGrade > 0 ? rule.minAccessGrade : 'Qualquer negativa'
        };
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(cfgExport), 'Disciplinas_Configuradas');

      XLSX.writeFile(wb, `Mapa_Recursos_${basePeriod.replace(/\s+/g, '_')}_${(schoolSettings.anoLectivo || 'Ano').replace(/\//g, '-')}.xlsx`);
      showToast?.('Mapa de recursos exportado para Excel com sucesso!', 'success');
    } catch (err) {
      console.error('Erro ao exportar Excel:', err);
      showToast?.('Erro ao exportar ficheiro Excel.', 'error');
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
        activeTab === 'alunos_recurso'
          ? 'LISTA OFICIAL DE ALUNOS ADMITIDOS AO EXAME DE RECURSO'
          : activeTab === 'disciplinas'
          ? 'MAPA DE EXAMES DE RECURSO POR DISCIPLINA'
          : activeTab === 'todos_alunos'
          ? `LISTA NOMINAL DE SITUAÇÃO FINAL (${outcomeFilter.toUpperCase()})`
          : `MAPA DE APROVADOS, RECURSOS E REPROVADOS (${groupBy === 'classe' ? 'POR CLASSE' : 'POR TURMA'})`;

      doc.setFontSize(11);
      doc.text(title, pageWidth / 2, 43.2 + extraY, { align: 'center' });

      const phaseLabel =
        basePeriod === 'Anual'
          ? evalPhase === 'pre_recurso'
            ? 'Apuramento (Antes do Recurso)'
            : 'Resultado Final (Após Recurso)'
          : basePeriod;
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(71, 85, 105);
      doc.text(
        `Ano Lectivo: ${schoolSettings.anoLectivo || '—'}   |   ${phaseLabel}   |   Classe: ${levelFilter}   |   Aprovados: ${totals.aprovados}   |   Em Recurso: ${totals.emRecurso}   |   Reprovados: ${totals.reprovados}`,
        pageWidth / 2,
        47.6 + extraY,
        { align: 'center' }
      );

      if (activeTab === 'alunos_recurso') {
        autoTable(doc, {
          startY: 51,
          head: [['Nº', 'Nome do Aluno', 'Classe', 'Turma', 'Turno', 'Média', 'Qtd.', 'Disciplinas a Recurso']],
          body: recursoStudentsList.map((r, i) => [
            i + 1,
            r.student.name,
            r.classItem.level,
            r.classItem.name,
            r.classItem.shift,
            r.average !== null ? `${r.average.toFixed(1)}v` : '—',
            r.recursoSubjects.length,
            r.recursoSubjects.map((s) => `${s.subject} (${s.baseGrade}v)`).join(', ')
          ]),
          theme: 'grid',
          styles: { fontSize: 7.5, cellPadding: 2, textColor: [30, 41, 59] },
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.2 },
          columnStyles: {
            0: { cellWidth: 9, halign: 'center' },
            5: { cellWidth: 14, halign: 'center' },
            6: { cellWidth: 11, halign: 'center' }
          },
          margin: { left: 14, right: 14 }
        });
      } else if (activeTab === 'disciplinas') {
        autoTable(doc, {
          startY: 51,
          head: [['Nº', 'Disciplina', 'Definição', 'Avaliados', 'Aprovados', 'Em Recurso', 'Reprovados', 'Neg. s/ Recurso']],
          body: subjectSummaryRows.map((s, i) => [
            i + 1,
            s.subject,
            s.allowsRecursoLabel,
            s.avaliados,
            s.aprovados,
            s.emRecurso,
            s.reprovados,
            s.negDispensadas
          ]),
          theme: 'grid',
          styles: { fontSize: 7.8, halign: 'center', cellPadding: 2.2, textColor: [30, 41, 59] },
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.3 },
          columnStyles: { 0: { cellWidth: 10 }, 1: { halign: 'left', fontStyle: 'bold' } },
          margin: { left: 14, right: 14 }
        });
      } else if (activeTab === 'todos_alunos') {
        autoTable(doc, {
          startY: 51,
          head: [['Nº', 'Nome do Aluno', 'Classe', 'Turma', 'Média', 'Situação', 'Disciplinas a Recurso / Observação']],
          body: allFilteredStudents.map((r, i) => [
            i + 1,
            r.student.name,
            r.classItem.level,
            r.classItem.name,
            r.average !== null ? `${r.average.toFixed(1)}v` : '—',
            r.outcome,
            r.outcome === 'Em Recurso'
              ? r.recursoSubjects.map((s) => `${s.subject} (${s.baseGrade}v)`).join(', ')
              : r.reason || '—'
          ]),
          theme: 'grid',
          styles: { fontSize: 7.4, cellPadding: 2, textColor: [30, 41, 59] },
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.2 },
          columnStyles: {
            0: { cellWidth: 9, halign: 'center' },
            4: { cellWidth: 14, halign: 'center' },
            5: { cellWidth: 24, halign: 'center', fontStyle: 'bold' }
          },
          margin: { left: 14, right: 14 }
        });
      } else {
        autoTable(doc, {
          startY: 51,
          head: [
            [
              'Nº',
              groupBy === 'classe' ? 'Classe' : 'Turma',
              groupBy === 'classe' ? 'Turmas' : 'Classe · Turno',
              'Matr.',
              'Aval.',
              'Aprovados',
              'Tx. Apr.',
              'Em Recurso',
              'Tx. Rec.',
              'Provas Rec.',
              'Reprovados',
              'Tx. Rep.',
              'Disciplinas c/ Recurso'
            ]
          ],
          body: groupSummaryRows.map((r, i) => [
            i + 1,
            r.label,
            r.meta,
            r.matriculados,
            r.avaliados,
            r.aprovados,
            formatPct(r.taxaAprovacao),
            r.emRecurso,
            formatPct(r.taxaRecurso),
            r.totalProvasRecurso,
            r.reprovados,
            formatPct(r.taxaReprovacao),
            r.topRecursoSubjects.map((s) => `${s.subject} (${s.count})`).join(', ') || '—'
          ]),
          foot: [
            [
              '',
              'TOTAL GERAL',
              '',
              totals.matriculados,
              totals.avaliados,
              totals.aprovados,
              formatPct(totals.taxaAprovacao),
              totals.emRecurso,
              formatPct(totals.taxaRecurso),
              totals.totalProvasRecurso,
              totals.reprovados,
              formatPct(totals.taxaReprovacao),
              ''
            ]
          ],
          theme: 'grid',
          styles: { fontSize: 7.2, halign: 'center', cellPadding: 2, textColor: [30, 41, 59] },
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 6.8 },
          footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 7.3 },
          columnStyles: {
            0: { cellWidth: 8 },
            1: { halign: 'left', fontStyle: 'bold' },
            2: { halign: 'left' },
            12: { halign: 'left', cellWidth: 62 }
          },
          margin: { left: 10, right: 10 }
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

      doc.save(`Mapa_Recursos_${activeTab}_${groupBy}.pdf`);
      showToast?.('PDF oficial gerado com sucesso!', 'success');
    } catch (err) {
      console.error('Erro ao gerar PDF:', err);
      showToast?.('Erro ao gerar PDF.', 'error');
    }
  };

  const activeDraftRule = configSelectedLevel ? getLevelRule(configSelectedLevel, draftLevels) : null;
  const activeConfigAllSubjects = useMemo(() => {
    if (!configSelectedLevel || !activeDraftRule) return [];
    return Array.from(
      new Set([
        ...(subjectsByLevelMap.get(normalizeLevelLabel(configSelectedLevel)) || getSubjectsByLevel(configSelectedLevel)),
        ...activeDraftRule.recursoSubjects,
        ...activeDraftRule.nonRecursoSubjects
      ])
    ).sort((a, b) => a.localeCompare(b, 'pt'));
  }, [configSelectedLevel, activeDraftRule, subjectsByLevelMap]);

  return (
    <div className="space-y-6">
      {/* Print-Only Official Angolan Header */}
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
          Gestão de Recursos — {activeTab === 'alunos_recurso' ? 'Alunos Admitidos ao Recurso' : activeTab === 'disciplinas' ? 'Por Disciplina' : activeTab === 'todos_alunos' ? 'Situação Nominal' : `Resumo ${groupBy === 'classe' ? 'por Classe' : 'por Turma'}`}
        </h2>
        <p className="text-[11px] text-neutral-600 mt-1">
          Ano Lectivo: {schoolSettings.anoLectivo || '—'} · Base: {basePeriod} · Emitido em {new Date().toLocaleDateString('pt-PT')}
        </p>
      </div>

      {/* Top Tabs & Export Actions */}
      <div className="no-print bg-white border border-neutral-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-neutral-100 rounded-xl w-fit">
            {(
              [
                ['resumo', 'Por Classe / Turma'],
                ['alunos_recurso', `Alunos ao Recurso (${totals.emRecurso})`],
                ['disciplinas', 'Por Disciplina'],
                ['todos_alunos', 'Aprovados & Reprovados'],
                ['config', isAdmin ? 'Definir Disciplinas' : 'Regras de Recurso']
              ] as Array<[RecursoTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                  activeTab === id ? 'bg-slate-900 text-white shadow-sm' : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                {id === 'config' && <Sliders size={13} />}
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <FileDown size={15} />
              PDF Oficial
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 transition-colors cursor-pointer"
            >
              <Printer size={15} />
              Imprimir
            </button>
          </div>
        </div>

        {/* Shared Filter Bar (hidden on config tab) */}
        {activeTab !== 'config' && (
          <div className="pt-3 border-t border-neutral-100 flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <select
                value={basePeriod}
                onChange={(e) => setBasePeriod(e.target.value as BasePeriod)}
                aria-label="Período de apuramento"
                className="appearance-none pl-3 pr-8 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-800 outline-none focus:border-emerald-600 cursor-pointer"
              >
                <option value="Anual">Base: Anual / Final</option>
                <option value="1º Trimestre">Base: 1º Trimestre</option>
                <option value="2º Trimestre">Base: 2º Trimestre</option>
                <option value="3º Trimestre">Base: 3º Trimestre</option>
              </select>
              <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
            </div>

            {basePeriod === 'Anual' && (
              <div className="inline-flex items-center gap-1 p-1 bg-neutral-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setEvalPhase('pre_recurso')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    evalPhase === 'pre_recurso' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600'
                  }`}
                >
                  Antes do Recurso
                </button>
                <button
                  type="button"
                  onClick={() => setEvalPhase('pos_recurso')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    evalPhase === 'pos_recurso' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600'
                  }`}
                >
                  Após Notas de Recurso
                </button>
              </div>
            )}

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
                {filteredAvailableLevels.map((lv) => (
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

            {(activeTab === 'alunos_recurso' || activeTab === 'todos_alunos') && (
              <div className="relative">
                <select
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                  aria-label="Filtrar por disciplina"
                  className="appearance-none pl-3 pr-8 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-800 outline-none focus:border-emerald-600 cursor-pointer max-w-[200px]"
                >
                  <option value="Todas">Todas as Disciplinas</option>
                  {allVisibleSubjects.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
              </div>
            )}

            {(subsystemFilter !== 'Todos' || levelFilter !== 'Todos' || classFilter !== 'Todas' || shiftFilter !== 'Todos' || subjectFilter !== 'Todas' || searchTerm) && (
              <button
                type="button"
                onClick={() => {
                  setSubsystemFilter('Todos');
                  setLevelFilter('Todos');
                  setClassFilter('Todas');
                  setShiftFilter('Todos');
                  setSubjectFilter('Todas');
                  setOutcomeFilter('Todos');
                  setSearchTerm('');
                }}
                className="px-2.5 py-2 text-xs font-semibold text-neutral-500 hover:text-neutral-900 cursor-pointer"
              >
                Limpar filtros
              </button>
            )}
          </div>
        )}
      </div>

      {/* Unified KPI Band (shown on reporting tabs) */}
      {activeTab !== 'config' && (
        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-neutral-100 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
            <span className="font-bold text-neutral-900">
              Síntese Geral · {basePeriod}
              {basePeriod === 'Anual' ? ` (${evalPhase === 'pre_recurso' ? 'Apuramento para Recurso' : 'Pós-Recurso'})` : ''}
            </span>
            <div className="flex flex-wrap items-center gap-2 tabular-nums">
              <span>{totals.matriculados} matriculados</span>
              <span aria-hidden="true">·</span>
              <span>{totals.avaliados} avaliados</span>
              {totals.naoAvaliados > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{totals.naoAvaliados} sem notas</span>
                </>
              )}
              {totals.desistentes > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{totals.desistentes} desistentes</span>
                </>
              )}
              {totals.transferidos > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{totals.transferidos} transferidos</span>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-neutral-100">
            <button
              type="button"
              onClick={() => {
                setOutcomeFilter('Aprovado');
                setActiveTab('todos_alunos');
              }}
              className="p-5 text-left hover:bg-neutral-50/70 transition-colors cursor-pointer"
            >
              <span className="text-xs font-medium text-neutral-500">Total Aprovados</span>
              <div className="flex items-baseline justify-between gap-2 mt-1.5">
                <span className="text-3xl font-bold font-mono tabular-nums text-emerald-700">{totals.aprovados}</span>
                <span className="text-xs font-mono font-semibold tabular-nums text-emerald-700">
                  {formatPct(totals.taxaAprovacao)}
                </span>
              </div>
              <div className="w-full h-1.5 bg-neutral-100 rounded-full overflow-hidden mt-3">
                <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${Math.min(100, totals.taxaAprovacao)}%` }} />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('alunos_recurso')}
              className="p-5 text-left hover:bg-neutral-50/70 transition-colors cursor-pointer"
            >
              <span className="text-xs font-medium text-neutral-500">Total Alunos ao Recurso</span>
              <div className="flex items-baseline justify-between gap-2 mt-1.5">
                <span className="text-3xl font-bold font-mono tabular-nums text-amber-700">{totals.emRecurso}</span>
                <span className="text-xs font-mono font-semibold tabular-nums text-amber-700">
                  {formatPct(totals.taxaRecurso)}
                </span>
              </div>
              <div className="w-full h-1.5 bg-neutral-100 rounded-full overflow-hidden mt-3">
                <div className="h-full bg-amber-500 rounded-full" style={{ width: `${Math.min(100, totals.taxaRecurso)}%` }} />
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setOutcomeFilter('Reprovado');
                setActiveTab('todos_alunos');
              }}
              className="p-5 text-left hover:bg-neutral-50/70 transition-colors cursor-pointer"
            >
              <span className="text-xs font-medium text-neutral-500">Total Reprovados</span>
              <div className="flex items-baseline justify-between gap-2 mt-1.5">
                <span className="text-3xl font-bold font-mono tabular-nums text-rose-700">{totals.reprovados}</span>
                <span className="text-xs font-mono font-semibold tabular-nums text-rose-700">
                  {formatPct(totals.taxaReprovacao)}
                </span>
              </div>
              <div className="w-full h-1.5 bg-neutral-100 rounded-full overflow-hidden mt-3">
                <div className="h-full bg-rose-600 rounded-full" style={{ width: `${Math.min(100, totals.taxaReprovacao)}%` }} />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('disciplinas')}
              className="p-5 text-left hover:bg-neutral-50/70 transition-colors cursor-pointer"
            >
              <span className="text-xs font-medium text-neutral-500">Provas de Recurso (Disciplinas)</span>
              <div className="flex items-baseline justify-between gap-2 mt-1.5">
                <span className="text-3xl font-bold font-mono tabular-nums text-slate-900">{totals.totalProvasRecurso}</span>
                <span className="text-xs text-neutral-500 tabular-nums">
                  {subjectSummaryRows.filter((s) => s.emRecurso > 0).length} disc.
                </span>
              </div>
              <p className="text-xs text-neutral-500 mt-3 truncate">
                Soma das disciplinas levadas ao recurso
              </p>
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: RESUMO POR CLASSE / TURMA */}
      {activeTab === 'resumo' && (
        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-neutral-900">
                Mapa de Aprovados, Alunos ao Recurso e Reprovados ({groupBy === 'classe' ? 'Por Classe' : 'Por Turma'})
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Clique numa linha para listar os alunos em recurso daquela {groupBy === 'classe' ? 'classe' : 'turma'}
              </p>
            </div>
            <div className="no-print inline-flex items-center gap-1 p-1 bg-neutral-100 rounded-lg w-fit">
              <button
                type="button"
                onClick={() => setGroupBy('turma')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  groupBy === 'turma' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600'
                }`}
              >
                Por Turma
              </button>
              <button
                type="button"
                onClick={() => setGroupBy('classe')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  groupBy === 'classe' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600'
                }`}
              >
                Por Classe
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[960px]">
              <thead>
                <tr className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                  <th className="px-4 py-3.5 w-10 text-neutral-400">#</th>
                  <th className="px-4 py-3.5">
                    <button type="button" onClick={() => toggleSort('label')} className="inline-flex items-center gap-1 hover:text-neutral-900 cursor-pointer">
                      {groupBy === 'classe' ? 'Classe' : 'Turma'} {renderSortIcon('label')}
                    </button>
                  </th>
                  <th className="px-3 py-3.5 text-neutral-500 font-medium">
                    {groupBy === 'classe' ? 'Turmas' : 'Classe · Turno'}
                  </th>
                  <th className="px-3 py-3.5 text-right">
                    <button type="button" onClick={() => toggleSort('matriculados')} className="inline-flex items-center gap-1 ml-auto hover:text-neutral-900 cursor-pointer">
                      Matr. {renderSortIcon('matriculados')}
                    </button>
                  </th>
                  <th className="px-3 py-3.5 text-right">
                    <button type="button" onClick={() => toggleSort('avaliados')} className="inline-flex items-center gap-1 ml-auto hover:text-neutral-900 cursor-pointer">
                      Aval. {renderSortIcon('avaliados')}
                    </button>
                  </th>
                  <th className="px-3 py-3.5 text-right">
                    <button type="button" onClick={() => toggleSort('aprovados')} className="inline-flex items-center gap-1 ml-auto hover:text-neutral-900 cursor-pointer">
                      Aprovados {renderSortIcon('aprovados')}
                    </button>
                  </th>
                  <th className="px-3 py-3.5 text-right">
                    <button type="button" onClick={() => toggleSort('emRecurso')} className="inline-flex items-center gap-1 ml-auto hover:text-neutral-900 cursor-pointer">
                      Ao Recurso {renderSortIcon('emRecurso')}
                    </button>
                  </th>
                  <th className="px-3 py-3.5 text-right">
                    <button type="button" onClick={() => toggleSort('reprovados')} className="inline-flex items-center gap-1 ml-auto hover:text-neutral-900 cursor-pointer">
                      Reprovados {renderSortIcon('reprovados')}
                    </button>
                  </th>
                  <th className="px-3 py-3.5 text-right">
                    <button type="button" onClick={() => toggleSort('totalProvasRecurso')} className="inline-flex items-center gap-1 ml-auto hover:text-neutral-900 cursor-pointer">
                      Provas {renderSortIcon('totalProvasRecurso')}
                    </button>
                  </th>
                  <th className="px-4 py-3.5">Disciplinas com Alunos ao Recurso</th>
                  <th className="no-print px-3 py-3.5 w-8" />
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-sm">
                {groupSummaryRows.map((row, idx) => (
                  <tr
                    key={row.key}
                    onClick={() => {
                      if (groupBy === 'classe') {
                        setLevelFilter(row.level);
                        setClassFilter('Todas');
                      } else if (row.classId) {
                        setLevelFilter(row.level);
                        setClassFilter(row.classId);
                      }
                      setActiveTab(row.emRecurso > 0 ? 'alunos_recurso' : 'todos_alunos');
                    }}
                    className="hover:bg-neutral-50 transition-colors cursor-pointer group"
                  >
                    <td className="px-4 py-3.5 text-xs font-mono tabular-nums text-neutral-400">{idx + 1}</td>
                    <td className="px-4 py-3.5 font-semibold text-neutral-900 group-hover:text-emerald-700 transition-colors">
                      {row.label}
                    </td>
                    <td className="px-3 py-3.5 text-xs text-neutral-500 whitespace-nowrap">{row.meta}</td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-neutral-800">{row.matriculados}</td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-neutral-600">{row.avaliados}</td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className="font-semibold text-emerald-700">{row.aprovados}</span>
                      <span className="text-[11px] text-neutral-400 ml-1">({formatPct(row.taxaAprovacao)})</span>
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className="font-semibold text-amber-700">{row.emRecurso}</span>
                      <span className="text-[11px] text-neutral-400 ml-1">({formatPct(row.taxaRecurso)})</span>
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className="font-semibold text-rose-700">{row.reprovados}</span>
                      <span className="text-[11px] text-neutral-400 ml-1">({formatPct(row.taxaReprovacao)})</span>
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-slate-800 font-semibold">
                      {row.totalProvasRecurso}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-neutral-600 max-w-[300px]">
                      {row.topRecursoSubjects.length > 0 ? (
                        <span className="line-clamp-2">
                          {row.topRecursoSubjects.map((s) => `${s.subject} (${s.count})`).join(' · ')}
                        </span>
                      ) : (
                        <span className="text-neutral-300">—</span>
                      )}
                    </td>
                    <td className="no-print px-3 py-3.5 text-neutral-300 group-hover:text-neutral-600">
                      <ChevronRight size={15} />
                    </td>
                  </tr>
                ))}
                {groupSummaryRows.length === 0 && (
                  <tr>
                    <td colSpan={11} className="px-6 py-12 text-center text-sm text-neutral-500">
                      Nenhuma turma ou classe encontrada para os filtros aplicados.
                    </td>
                  </tr>
                )}
              </tbody>
              {groupSummaryRows.length > 0 && (
                <tfoot>
                  <tr className="bg-slate-50 border-t-2 border-neutral-200 text-sm font-bold text-neutral-900">
                    <td className="px-4 py-3.5" />
                    <td className="px-4 py-3.5">TOTAL GERAL</td>
                    <td className="px-3 py-3.5 text-xs text-neutral-500 font-medium">
                      {visibleClasses.length} {visibleClasses.length === 1 ? 'turma' : 'turmas'}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums">{totals.matriculados}</td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums">{totals.avaliados}</td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                      {totals.aprovados} <span className="text-[11px] font-medium">({formatPct(totals.taxaAprovacao)})</span>
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-amber-700 whitespace-nowrap">
                      {totals.emRecurso} <span className="text-[11px] font-medium">({formatPct(totals.taxaRecurso)})</span>
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-rose-700 whitespace-nowrap">
                      {totals.reprovados} <span className="text-[11px] font-medium">({formatPct(totals.taxaReprovacao)})</span>
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums">{totals.totalProvasRecurso}</td>
                    <td className="px-4 py-3.5" />
                    <td className="no-print px-3 py-3.5" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: ALUNOS AO RECURSO */}
      {activeTab === 'alunos_recurso' && (
        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-neutral-900">
                Alunos ao Recurso e Respectivas Disciplinas ({recursoStudentsList.length})
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Apenas disciplinas definidas pelo Administrador como &ldquo;Vai a Recurso&rdquo; entram nesta listagem
              </p>
            </div>
            <div className="no-print relative w-full sm:w-64">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Pesquisar aluno ou disciplina..."
                className="w-full pl-9 pr-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                  <th className="px-4 py-3 w-10 text-neutral-400">Nº</th>
                  <th className="px-4 py-3">Nome do Aluno</th>
                  <th className="px-3 py-3">Classe · Turma</th>
                  <th className="px-3 py-3 text-right">Média</th>
                  <th className="px-3 py-3 text-center">Qtd.</th>
                  <th className="px-4 py-3">Disciplinas a Recurso (Nota)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-sm">
                {recursoStudentsList.map((r, idx) => (
                  <tr
                    key={r.student.id}
                    onClick={() => setSelectedStudentRow(r)}
                    className="hover:bg-neutral-50 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3 text-xs font-mono tabular-nums text-neutral-400">{idx + 1}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-neutral-900">{r.student.name}</p>
                      {r.student.bi && <p className="text-[11px] font-mono text-neutral-400">{r.student.bi}</p>}
                    </td>
                    <td className="px-3 py-3 text-xs text-neutral-600 whitespace-nowrap">
                      {r.classItem.level} · {r.classItem.name} ({r.classItem.shift})
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-neutral-800">
                      {r.average !== null ? `${r.average.toFixed(1)}v` : '—'}
                    </td>
                    <td className="px-3 py-3 text-center font-mono tabular-nums font-bold text-amber-700">
                      {r.recursoSubjects.length}
                    </td>
                    <td className="px-4 py-3 text-xs text-neutral-800">
                      {r.recursoSubjects.map((sr, i) => (
                        <React.Fragment key={sr.subject}>
                          {i > 0 && <span className="mx-2 text-neutral-300" aria-hidden="true">·</span>}
                          <span className="font-semibold text-neutral-900">{sr.subject}</span>{' '}
                          <span className="font-mono text-rose-700">({sr.baseGrade}v)</span>
                          {sr.recGrade > 0 && (
                            <span className="font-mono text-emerald-700 ml-1">[REC: {sr.recGrade}v]</span>
                          )}
                        </React.Fragment>
                      ))}
                    </td>
                  </tr>
                ))}
                {recursoStudentsList.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-sm text-neutral-500">
                      Nenhum aluno admitido a recurso para os filtros seleccionados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: POR DISCIPLINA */}
      {activeTab === 'disciplinas' && (
        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-100">
            <h3 className="text-sm font-bold text-neutral-900">
              Total de Alunos ao Recurso por Disciplina
            </h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              Clique numa disciplina para ver a lista nominal de alunos que vão a recurso nessa disciplina
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                  <th className="px-4 py-3 w-10 text-neutral-400">Nº</th>
                  <th className="px-4 py-3">Disciplina</th>
                  <th className="px-3 py-3">Regra Definida</th>
                  <th className="px-3 py-3 text-right">Avaliados</th>
                  <th className="px-3 py-3 text-right">Aprovados</th>
                  <th className="px-3 py-3 text-right">Ao Recurso</th>
                  <th className="px-3 py-3 text-right">Reprovados</th>
                  <th className="px-4 py-3 text-right">Neg. s/ Recurso</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-sm">
                {subjectSummaryRows.map((s, idx) => (
                  <tr
                    key={s.subject}
                    onClick={() => {
                      if (s.emRecurso > 0) {
                        setSubjectFilter(s.subject);
                        setActiveTab('alunos_recurso');
                      }
                    }}
                    className={`transition-colors ${s.emRecurso > 0 ? 'hover:bg-neutral-50 cursor-pointer' : ''}`}
                  >
                    <td className="px-4 py-3 text-xs font-mono tabular-nums text-neutral-400">{idx + 1}</td>
                    <td className="px-4 py-3 font-semibold text-neutral-900">{s.subject}</td>
                    <td className="px-3 py-3 text-xs font-semibold">
                      <span
                        className={
                          s.allowsRecursoLabel === 'Vai a Recurso'
                            ? 'text-emerald-700'
                            : s.allowsRecursoLabel === 'Não leva a Recurso'
                            ? 'text-neutral-500'
                            : 'text-amber-700'
                        }
                      >
                        {s.allowsRecursoLabel}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-neutral-700">{s.avaliados}</td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">{s.aprovados}</td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-amber-700 font-bold">{s.emRecurso}</td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-rose-700 font-semibold">{s.reprovados}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-neutral-500">{s.negDispensadas}</td>
                  </tr>
                ))}
                {subjectSummaryRows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center text-sm text-neutral-500">
                      Nenhuma disciplina encontrada.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: TODOS OS ALUNOS (APROVADOS, RECURSO, REPROVADOS) */}
      {activeTab === 'todos_alunos' && (
        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-neutral-100 rounded-lg w-fit">
              {(['Todos', 'Aprovado', 'Em Recurso', 'Reprovado', 'Não Avaliado', 'Desistente', 'Transferido'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setOutcomeFilter(st)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    outcomeFilter === st ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <div className="no-print relative w-full sm:w-64">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Pesquisar aluno..."
                className="w-full pl-9 pr-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                  <th className="px-4 py-3 w-10 text-neutral-400">Nº</th>
                  <th className="px-4 py-3">Nome do Aluno</th>
                  <th className="px-3 py-3">Classe · Turma</th>
                  <th className="px-3 py-3 text-right">Média</th>
                  <th className="px-3 py-3 text-center">Situação</th>
                  <th className="px-4 py-3">Detalhe / Disciplinas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-sm">
                {allFilteredStudents.map((r, idx) => (
                  <tr
                    key={r.student.id}
                    onClick={() => setSelectedStudentRow(r)}
                    className="hover:bg-neutral-50 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3 text-xs font-mono tabular-nums text-neutral-400">{idx + 1}</td>
                    <td className="px-4 py-3 font-semibold text-neutral-900">{r.student.name}</td>
                    <td className="px-3 py-3 text-xs text-neutral-600 whitespace-nowrap">
                      {r.classItem.level} · {r.classItem.name}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-neutral-800">
                      {r.average !== null ? `${r.average.toFixed(1)}v` : '—'}
                    </td>
                    <td className="px-3 py-3 text-center text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          r.outcome === 'Aprovado'
                            ? 'text-emerald-700'
                            : r.outcome === 'Em Recurso'
                            ? 'text-amber-700'
                            : r.outcome === 'Reprovado'
                            ? 'text-rose-700'
                            : r.outcome === 'Transferido'
                            ? 'text-indigo-700'
                            : 'text-neutral-400'
                        }
                      >
                        {r.outcome}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-neutral-600">
                      {r.outcome === 'Em Recurso' ? (
                        r.recursoSubjects.map((s) => `${s.subject} (${s.baseGrade}v)`).join(' · ')
                      ) : r.outcome === 'Reprovado' ? (
                        <span>
                          {r.reason}
                          {r.recursoSubjects.length > 0 && ` — ${r.recursoSubjects.map((s) => `${s.subject} (${s.baseGrade}v)`).join(', ')}`}
                        </span>
                      ) : (
                        r.reason || '—'
                      )}
                    </td>
                  </tr>
                ))}
                {allFilteredStudents.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-sm text-neutral-500">
                      Nenhum aluno corresponde aos filtros seleccionados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: DEFINIR DISCIPLINAS (EXCLUSIVO ADMINISTRADOR / SUPER-ADMINISTRADOR) */}
      {activeTab === 'config' && (
        <div className="space-y-5">
          {!isAdmin && (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3.5 flex items-center gap-3 text-slate-700">
              <Lock size={16} className="text-slate-500 shrink-0" />
              <p className="text-xs sm:text-sm font-medium">
                <span className="font-semibold text-slate-900">Acesso de leitura.</span> Apenas o Administrador pode definir quais disciplinas vão ou não ao recurso.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Level Selector Sidebar */}
            <div className="lg:col-span-4 bg-white border border-neutral-200 rounded-2xl overflow-hidden h-fit">
              <div className="px-5 py-3.5 border-b border-neutral-100 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-neutral-900">Classes</h3>
                  <p className="text-xs text-neutral-500 mt-0.5">Seleccione uma classe para configurar</p>
                </div>
                {activeSchoolLevels.length > 0 && (
                  <div className="inline-flex items-center p-0.5 bg-neutral-100 rounded-lg text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setShowOnlyActiveLevels(false)}
                      className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                        !showOnlyActiveLevels ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-800'
                      }`}
                    >
                      Todas
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowOnlyActiveLevels(true)}
                      className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                        showOnlyActiveLevels ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-800'
                      }`}
                    >
                      Activas
                    </button>
                  </div>
                )}
              </div>
              <div className="divide-y divide-neutral-100 max-h-[680px] overflow-y-auto">
                {displayedConfigLevels.map((lvl) => {
                  const r = getLevelRule(lvl, draftLevels);
                  const isActive = configSelectedLevel === lvl;
                  const turmaCount = classCountByLevel.get(lvl) || 0;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setConfigSelectedLevel(lvl)}
                      className={`w-full px-5 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isActive ? 'bg-slate-900 text-white' : 'hover:bg-neutral-50 text-neutral-900'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold">{lvl}</p>
                          <span className={`text-[10px] tabular-nums font-medium ${isActive ? 'text-slate-300' : turmaCount > 0 ? 'text-emerald-700' : 'text-neutral-400'}`}>
                            {turmaCount > 0 ? `${turmaCount} ${turmaCount === 1 ? 'turma' : 'turmas'}` : 'sem turmas'}
                          </span>
                        </div>
                        <p className={`text-[11px] tabular-nums mt-0.5 ${isActive ? 'text-slate-300' : 'text-neutral-500'}`}>
                          {r.recursoSubjects.length} c/ recurso · {r.nonRecursoSubjects.length} s/ recurso
                        </p>
                      </div>
                      <ChevronRight size={15} className={isActive ? 'text-slate-300' : 'text-neutral-300'} />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Subjects Matrix for Selected Level */}
            <div className="lg:col-span-8 bg-white border border-neutral-200 rounded-2xl overflow-hidden">
              {activeDraftRule && configSelectedLevel ? (
                <>
                  <div className="px-5 py-4 border-b border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-neutral-900">
                        {configSelectedLevel} — Disciplinas de Recurso
                      </h3>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        Escala 0 a {getGradeScale(configSelectedLevel).max} valores (aprovação ≥ {getGradeScale(configSelectedLevel).threshold}v)
                      </p>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={handleSaveConfig}
                        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                          hasUnsavedChanges
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-slate-900 hover:bg-slate-800 text-white'
                        }`}
                      >
                        <Save size={14} />
                        {hasUnsavedChanges ? 'Guardar Alterações' : 'Guardar Configuração'}
                      </button>
                    )}
                  </div>

                  {/* Class-level rules */}
                  <div className="px-5 py-4 bg-neutral-50/70 border-b border-neutral-100 grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                        Negativa em disciplina s/ recurso
                      </label>
                      <select
                        disabled={!isAdmin}
                        value={activeDraftRule.nonEligibleBehavior}
                        onChange={(e) =>
                          updateDraftLevel(configSelectedLevel, (c) => ({
                            ...c,
                            nonEligibleBehavior: e.target.value as RecursoNonEligibleBehavior
                          }))
                        }
                        className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl text-xs font-medium text-neutral-800 outline-none focus:border-emerald-600 disabled:opacity-60"
                      >
                        <option value="ignore">Não leva a recurso (dispensada)</option>
                        <option value="direct_fail">Reprova directamente (s/ recurso)</option>
                      </select>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-semibold text-neutral-700">
                          Máx. disciplinas a recurso
                        </label>
                        {isAdmin && (
                          <label className="inline-flex items-center gap-1 text-[11px] text-neutral-500 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={activeDraftRule.limitEnabled}
                              onChange={(e) =>
                                updateDraftLevel(configSelectedLevel, (c) => ({
                                  ...c,
                                  limitEnabled: e.target.checked
                                }))
                              }
                            />
                            Limitar
                          </label>
                        )}
                      </div>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        disabled={!isAdmin || !activeDraftRule.limitEnabled}
                        value={activeDraftRule.maxSubjectsAllowed}
                        onChange={(e) =>
                          updateDraftLevel(configSelectedLevel, (c) => ({
                            ...c,
                            maxSubjectsAllowed: Math.min(12, Math.max(1, Number(e.target.value) || 1))
                          }))
                        }
                        className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl text-xs font-mono font-semibold text-neutral-900 outline-none focus:border-emerald-600 disabled:opacity-50"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                        Nota mín. acesso (0 = todas)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={getGradeScale(configSelectedLevel).threshold - 1}
                        step={0.5}
                        disabled={!isAdmin}
                        value={activeDraftRule.minAccessGrade}
                        onChange={(e) =>
                          updateDraftLevel(configSelectedLevel, (c) => ({
                            ...c,
                            minAccessGrade: Math.max(0, Number(e.target.value) || 0)
                          }))
                        }
                        className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl text-xs font-mono font-semibold text-neutral-900 outline-none focus:border-emerald-600 disabled:opacity-60"
                      />
                    </div>
                  </div>

                  {/* Bulk & Copy Controls */}
                  {isAdmin && (
                    <div className="px-5 py-3 border-b border-neutral-100 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleBulkSetSubjects(configSelectedLevel, true)}
                          className="px-3 py-1.5 rounded-lg border border-emerald-200 text-emerald-800 hover:bg-emerald-50 font-semibold cursor-pointer"
                        >
                          Todas vão a recurso
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBulkSetSubjects(configSelectedLevel, false)}
                          className="px-3 py-1.5 rounded-lg border border-neutral-200 text-neutral-700 hover:bg-neutral-50 font-semibold cursor-pointer"
                        >
                          Nenhuma vai a recurso
                        </button>
                      </div>

                      {configLevels.length > 1 && (
                        <div className="flex items-center gap-1.5">
                          <select
                            value={copyTargetLevel}
                            onChange={(e) => setCopyTargetLevel(e.target.value)}
                            className="px-2.5 py-1.5 bg-neutral-50 border border-neutral-200 rounded-lg text-xs text-neutral-700 outline-none"
                          >
                            <option value="">Copiar regra para...</option>
                            <option value="__ALL__">Todas as outras classes</option>
                            {configLevels
                              .filter((l) => l !== configSelectedLevel)
                              .map((l) => (
                                <option key={l} value={l}>
                                  {l}
                                </option>
                              ))}
                          </select>
                          <button
                            type="button"
                            disabled={!copyTargetLevel}
                            onClick={handleCopyRuleToLevel}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-800 font-semibold disabled:opacity-40 cursor-pointer"
                          >
                            <Copy size={12} />
                            Copiar
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Subject Toggle Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                          <th className="px-5 py-3">Disciplina</th>
                          <th className="px-5 py-3 text-right">Definição de Recurso</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100 text-sm">
                        {activeConfigAllSubjects.map((sub) => {
                          const allows = !activeDraftRule.nonRecursoSubjects.includes(sub);
                          return (
                            <tr key={sub} className="hover:bg-neutral-50/70">
                              <td className="px-5 py-3 font-medium text-neutral-900">{sub}</td>
                              <td className="px-5 py-3 text-right">
                                {isAdmin ? (
                                  <div className="inline-flex items-center gap-1 p-0.5 bg-neutral-100 rounded-lg">
                                    <button
                                      type="button"
                                      onClick={() => handleToggleSubjectRecurso(configSelectedLevel, sub, true)}
                                      className={`inline-flex items-center gap-1 px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                                        allows ? 'bg-emerald-600 text-white shadow-sm' : 'text-neutral-500 hover:text-neutral-900'
                                      }`}
                                    >
                                      <Check size={12} />
                                      Vai a Recurso
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleSubjectRecurso(configSelectedLevel, sub, false)}
                                      className={`inline-flex items-center gap-1 px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                                        !allows ? 'bg-slate-800 text-white shadow-sm' : 'text-neutral-500 hover:text-neutral-900'
                                      }`}
                                    >
                                      <X size={12} />
                                      Não leva a Recurso
                                    </button>
                                  </div>
                                ) : (
                                  <span className={`text-xs font-semibold ${allows ? 'text-emerald-700' : 'text-neutral-500'}`}>
                                    {allows ? 'Vai a Recurso' : 'Não leva a Recurso'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Add Custom Subject */}
                  {isAdmin && (
                    <form
                      onSubmit={handleAddCustomSubjectToConfig}
                      className="px-5 py-3.5 border-t border-neutral-100 bg-neutral-50/50 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                        <input
                          type="text"
                          value={customSubjectInput}
                          onChange={(e) => setCustomSubjectInput(e.target.value)}
                          placeholder="Adicionar outra disciplina a esta classe..."
                          className="flex-1 px-3 py-2 bg-white border border-neutral-200 rounded-xl text-xs outline-none focus:border-emerald-600"
                        />
                        <button
                          type="submit"
                          className="px-3.5 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-100 text-xs font-semibold text-neutral-800 cursor-pointer"
                        >
                          Adicionar
                        </button>
                      </div>
                      {savedConfig.updatedAt && (
                        <span className="text-[11px] text-neutral-400">
                          Guardado por {savedConfig.updatedBy} em{' '}
                          {new Date(savedConfig.updatedAt).toLocaleDateString('pt-PT')}
                        </span>
                      )}
                    </form>
                  )}
                </>
              ) : (
                <div className="p-12 text-center text-sm text-neutral-500">
                  Seleccione uma classe à esquerda para gerir as disciplinas de recurso.
                </div>
              )}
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

      {/* Student Detail Modal */}
      {selectedStudentRow && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setSelectedStudentRow(null)}
        >
          <div
            className="bg-white border border-neutral-200 rounded-2xl w-full max-w-2xl max-h-[84vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-neutral-200 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-neutral-900">{selectedStudentRow.student.name}</h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {selectedStudentRow.classItem.level} · {selectedStudentRow.classItem.name} · Situação:{' '}
                  <span
                    className={`font-semibold ${
                      selectedStudentRow.outcome === 'Aprovado'
                        ? 'text-emerald-700'
                        : selectedStudentRow.outcome === 'Em Recurso'
                        ? 'text-amber-700'
                        : selectedStudentRow.outcome === 'Reprovado'
                        ? 'text-rose-700'
                        : 'text-neutral-500'
                    }`}
                  >
                    {selectedStudentRow.outcome}
                  </span>
                  {selectedStudentRow.average !== null && ` · Média: ${selectedStudentRow.average.toFixed(1)} / ${selectedStudentRow.maxScale}`}
                </p>
                {selectedStudentRow.reason && (
                  <p className="text-xs text-neutral-600 mt-1">{selectedStudentRow.reason}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudentRow(null)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="overflow-y-auto flex-1">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead className="sticky top-0 bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                  <tr>
                    <th className="px-5 py-3">Disciplina</th>
                    <th className="px-3 py-3">Regra</th>
                    <th className="px-3 py-3 text-right">Nota Base</th>
                    {basePeriod === 'Anual' && <th className="px-3 py-3 text-right">REC</th>}
                    <th className="px-5 py-3 text-right">Resultado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {selectedStudentRow.subjectResults.map((sr) => (
                    <tr key={sr.subject} className="hover:bg-neutral-50">
                      <td className="px-5 py-2.5 font-medium text-neutral-900">{sr.subject}</td>
                      <td className="px-3 py-2.5 text-xs text-neutral-500">
                        {sr.allowsRecurso ? 'Vai a Recurso' : 'Não leva a Recurso'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {sr.hasGrade ? `${sr.baseGrade}v` : '—'}
                      </td>
                      {basePeriod === 'Anual' && (
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {sr.recGrade > 0 ? `${sr.recGrade}v` : '—'}
                        </td>
                      )}
                      <td className="px-5 py-2.5 text-right text-xs font-semibold">
                        {sr.state === 'aprovada' && <span className="text-emerald-700">Aprovada</span>}
                        {sr.state === 'recurso' && <span className="text-amber-700">Vai a Recurso</span>}
                        {sr.state === 'reprovada_pos_rec' && <span className="text-rose-700">Reprovada (REC)</span>}
                        {sr.state === 'reprovada_min' && <span className="text-rose-700">Abaixo do mín.</span>}
                        {sr.state === 'reprovada_sem_rec' && <span className="text-rose-700">Reprovada (s/ rec.)</span>}
                        {sr.state === 'neg_dispensada' && <span className="text-neutral-500">Neg. s/ recurso</span>}
                        {sr.state === 'sem_nota' && <span className="text-neutral-300">Sem nota</span>}
                      </td>
                    </tr>
                  ))}
                  {selectedStudentRow.subjectResults.length === 0 && (
                    <tr>
                      <td colSpan={basePeriod === 'Anual' ? 5 : 4} className="px-6 py-10 text-center text-sm text-neutral-400">
                        Sem notas registadas para este aluno.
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
