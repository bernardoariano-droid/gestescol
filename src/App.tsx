import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { 
  LayoutDashboard, 
  Users, 
  BookOpen, 
  CreditCard, 
  UserRound, 
  Settings, 
  Menu, 
  X,
  Plus,
  Search,
  ChevronRight,
  ChevronDown,
  GraduationCap,
  TrendingUp,
  TrendingDown,
  DollarSign,
  CalendarDays,
  FileDown,
  FileSpreadsheet,
  Pencil,
  Printer,
  Check,
  Layers,
  Trash2,
  Phone,
  MapPin,
  LogIn,
  UserPlus,
  Lock,
  Mail,
  LogOut,
  Eye,
  EyeOff,
  Edit,
  Award,
  FileText,
  Upload,
  Link as LinkIcon,
  CheckCircle2,
  AlertCircle,
  Info,
  XCircle,
  UserCog,
  Database,
  Download,
  School as SchoolIcon,
  Megaphone,
  ShieldAlert,
  Archive,
  Bot,
  Sparkles,
  History,
  Clock,
  Activity,
  Wifi,
  WifiOff,
  RefreshCw,
  Copy,
  Sliders,
  UserCheck,
  AlertTriangle,
  BarChart3,
  ExternalLink,
  Store,
  Briefcase
} from 'lucide-react';
import { SchoolsView } from './SchoolsView';
import { ProfileView } from './ProfileView';
import { ImportStudentsModal } from './ImportStudentsModal';
import { AnnouncementsView } from './AnnouncementsView';
import { ExamsView } from './ExamsView';
import { TransfersView } from './TransfersView';
import { CalendarView } from './CalendarView';
import { ArchiveView } from './ArchiveView';
import { PedagogicalCriteriaView } from './PedagogicalCriteriaView';
import { PerformanceView } from './PerformanceView';
import { AttendanceView } from './AttendanceView';
import { PaymentModal } from './PaymentModal';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
  AreaChart,
  Area
} from 'recharts';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

import { Student, Class, Teacher, Payment, Grade, CertificateTemplate, TeacherAssignment, SystemUser, Expense, School, Announcement, AuditLog, AbsenceRecord, AngolanEducationSubsystem, AcademicYearRecord } from './types';
import { authService } from './auth';
import { pushItemToSupabase, pushItemToSupabaseWithRetry, validateAndCleanSyncQueue, pullFromSupabase, SUPABASE_SQL_SCHEMA, testConnection, clearAllSupabaseData, performFullBackup, SUPABASE_URL, supabase, sendStudentEnrollmentToBackend, sendBulkStudentsToBackend, sendGradesToBackend, fetchAbsencesFromSupabase, upsertAbsenceToSupabase, deleteAbsenceFromSupabase } from './supabase';
import { INITIAL_STUDENTS, INITIAL_CLASSES, INITIAL_TEACHERS, INITIAL_PAYMENTS, MONTHS, INITIAL_USERS, INITIAL_EXPENSES, INITIAL_SCHOOLS, ANGOLA_INSIGNIA_URL, ANGOLA_INSIGNIA_FALLBACK, ANGOLA_EDUCATION_SUBSYSTEMS, getLevelsForSubsystems, getCoursesForSubsystems, inferClassSubsystem } from './constants';
import {
  formatDatePT,
  formatLongDatePT,
  gradeToWordsPT,
  computeStudentAttendanceSummary,
  generateBoletinsA4PDF,
  generateCertificatesA4PDF,
  generateMiniPautasA4PDF,
  BoletimPdfEntry,
  CertificatePdfEntry,
  CertificatePdfRow,
  MiniPautaPdfSubjectSection,
} from './a4Documents';
import {
  applyAcademicYearIndexToPulledData,
  executeYearRollover,
  getSchoolAcademicYears,
  getSchoolBaselineYear,
  loadAcademicYearIndex,
  makeGradeYearKey,
  registerAcademicYearEntities,
  setBaselineYearForSchool,
  YearRolloverPreview,
} from './academicYears';
import { AcademicYearManagerPanel } from './AcademicYearPanel';
import {
  compactGrades,
  encodeGradesCompact,
  getGradeKey,
  isGradesStoredInIndexedDB,
  isMeaningfulGrade,
  loadGradesFromIndexedDB,
  loadGradesFromLocalStorage,
  clearGradesIndexedDB,
  safeLocalStorageRemoveItem,
  safeLocalStorageSetItem,
  saveGradesToStorage,
} from './gradeStorage';

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

type View = 'dashboard' | 'students' | 'academic' | 'performance' | 'attendance' | 'finance' | 'teachers' | 'classes' | 'lists' | 'mini-pautas' | 'pauta-final' | 'boletim' | 'certificates' | 'settings' | 'users' | 'backup' | 'schools' | 'profile' | 'announcements' | 'calendar' | 'archive' | 'exams' | 'transfers' | 'audit' | 'pedagogical-criteria';

const LEVELS = ['Todos', 'Iniciação', '1ª Classe', '2ª Classe', '3ª Classe', '4ª Classe', '5ª Classe', '6ª Classe', '7ª Classe', '8ª Classe', '9ª Classe', '10ª Classe', '11ª Classe', '12ª Classe', '13ª Classe', 'Etapa 1', 'Etapa 2', 'Etapa 3', 'Módulo 1', 'Módulo 2', 'Módulo 3', 'EJA', '1º Ano', '2º Ano', '3º Ano', '4º Ano', '5º Ano'];

const getSubjectsByLevel = (level: string, course?: string) => {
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
  if (level.match(/^(10ª|11ª|12ª|13ª) Classe/)) {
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
    if (course === 'Informática de Gestão') {
      return [...commonCore, 'Programação', 'Redes de Computadores', 'Sistemas de Informação', 'Gestão e Contabilidade'];
    }
    if (course === 'Contabilidade e Gestão') {
      return [...commonCore, 'Contabilidade Geral', 'Fiscalidade', 'Economia', 'Gestão Empresarial'];
    }
    if (course === 'Electricidade' || course === 'Mecânica' || course === 'Construção Civil') {
      return [...commonCore, 'Física Aplicada', 'Desenho Técnico', 'Tecnologia da Especialidade', 'Oficina / Prática Laboratorial'];
    }
    if (course === 'Enfermagem') {
      return [...commonCore, 'Anatomia e Fisiologia', 'Saúde Pública', 'Fundamentos de Enfermagem', 'Farmacologia'];
    }
    if (course === 'Agronomia') {
      return [...commonCore, 'Biologia', 'Química', 'Agronomia Geral', 'Zootecnia'];
    }
    if (course === 'Magistério Primário' || course === 'Educação de Infância' || course === 'Ensino Especial') {
      return [...commonCore, 'Pedagogia Geral', 'Psicologia do Desenvolvimento', 'Didáctica Geral', 'Prática Pedagógica'];
    }
    
    // Default or Geral
    return [
      ...commonCore,
      'Física', 'Química', 'Biologia', 'Geologia', 'História', 'Geografia', 'Psicologia', 'Economia', 'Introdução ao Direito'
    ];
  }
  if (level.match(/^[1-5]º Ano/)) {
    return ['Metodologia de Investigação', 'Disciplina Nuclear I', 'Disciplina Nuclear II', 'Seminário / Projecto'];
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
};

const getSubjectsForClass = (cls?: Class) => {
  if (!cls) return [];
  if (cls.subjects && cls.subjects.length > 0) return cls.subjects;
  return getSubjectsByLevel(cls.level, cls.course);
};

export const isExamClass = (level: string = '') => {
  if (!level) return false;
  return /6ª\s*Classe|9ª\s*Classe|12ª\s*Classe/i.test(level) || 
         /\b(6|9|12)[ªaºo]?\s*classe\b/i.test(level) ||
         /\b(6|9|12)[ªa]\b/i.test(level);
};

/**
 * Identifica se a turma pertence ao Ensino Secundário (7ª à 12ª/13ª Classe):
 * - Iº Ciclo do Ensino Secundário: 7ª, 8ª, 9ª Classe (Pluridocência)
 * - IIº Ciclo do Ensino Secundário: 10ª, 11ª, 12ª, 13ª Classe (Pluridocência)
 */
export const isSecondaryLevel = (level: string = '') => {
  if (!level) return false;
  return /^(7|8|9|10|11|12|13)[ªaºo]?\s*classe/i.test(level) ||
         /\b(7|8|9|10|11|12|13)[ªa]\b/i.test(level) ||
         /\b(7ª|8ª|9ª|10ª|11ª|12ª|13ª)\b/i.test(level) ||
         level.toLowerCase().includes('secundário') ||
         level.toLowerCase().includes('secundario') ||
         level.toLowerCase().includes('ciclo') ||
         level.toLowerCase().includes('puniv') ||
         level.toLowerCase().includes('técnico') ||
         level.toLowerCase().includes('tecnico') ||
         level.toLowerCase().includes('médio') ||
         level.toLowerCase().includes('medio');
};

/**
 * Arredondamento oficial de notas do sistema de ensino de Angola:
 * - Por excesso se a parte decimal for igual ou superior a 0,5 (ex: 9,5 arredonda para 10)
 * - Por defeito se a parte decimal for inferior a 0,5 (ex: 9,4 arredonda para 9)
 */
export const roundGrade = (val: number): number => {
  if (isNaN(val) || val === null || val === undefined) return 0;
  return Math.round(val);
};

export const formatGrade = (val: number): string => {
  if (isNaN(val) || val === null || val === undefined) return '0';
  return roundGrade(val).toString();
};

export const calculateMT = (studentId: string, subjectId: string, period: string, getGradeFunc: (s: string, sub: string, p: string, t?: any) => number, level: string = ''): number => {
  let val = 0;
  if (isExamClass(level) && period === '3º Trimestre') {
    const mt1 = calculateMT(studentId, subjectId, '1º Trimestre', getGradeFunc, level);
    const mt2 = calculateMT(studentId, subjectId, '2º Trimestre', getGradeFunc, level);
    const mac3 = getGradeFunc(studentId, subjectId, '3º Trimestre', 'MAC');
    val = (mt1 + mt2 + mac3) / 3;
  } else {
    const mac = getGradeFunc(studentId, subjectId, period, 'MAC');
    const npt = getGradeFunc(studentId, subjectId, period, 'NPT');
    val = (mac + npt) / 2;
  }
  return roundGrade(val);
};

export const calculateAnnual = (studentId: string, subjectId: string, getGradeFunc: (s: string, sub: string, p: string, t?: any) => number, level: string = ''): number => {
  const mt1 = calculateMT(studentId, subjectId, '1º Trimestre', getGradeFunc, level);
  const mt2 = calculateMT(studentId, subjectId, '2º Trimestre', getGradeFunc, level);
  const mt3 = calculateMT(studentId, subjectId, '3º Trimestre', getGradeFunc, level);
  
  let val = 0;
  if (isExamClass(level)) {
    const en = getGradeFunc(studentId, subjectId, 'Exame', 'Exame') || getGradeFunc(studentId, subjectId, 'Exame', 'NPT') || 0;
    const rec = getGradeFunc(studentId, subjectId, 'Recurso', 'REC') || getGradeFunc(studentId, subjectId, 'Recurso', 'Exame') || getGradeFunc(studentId, subjectId, 'Exame', 'REC') || 0;
    
    // Para as classes de exame (6ª, 9ª e 12ª), se o aluno tiver realizado Exame de Recurso (REC), a nota é considerada
    if (rec > 0) {
      val = rec;
    } else if (en > 0) {
      val = (0.6 * mt3) + (0.4 * en);
    } else {
      val = mt3;
    }
  } else {
    val = (mt1 + mt2 + mt3) / 3;
  }
  return roundGrade(val);
};

const getGradeScale = (level: string) => {
  if (level.match(/^[1-6]ª Classe/) || level.includes('Inicia') || level.includes('Etapa') || level.includes('Módulo') || level.includes('Modulo') || level.includes('EJA') || level.includes('Ensino Primário')) {
    return { max: 10, threshold: 5 };
  }
  return { max: 20, threshold: 10 };
};

export const generateUnifiedClassPautasPDF = async (
  selectedClass: Class,
  classStudents: Student[],
  getGradeFunc: (sId: string, subId: string, period: string, type?: 'MAC' | 'NPT' | 'AC1' | 'AC2' | 'AC3' | 'Exame' | 'REC') => number,
  schoolSettings: SchoolSettings,
  showToast?: (msg: string, type: 'success' | 'error' | 'info' | 'warning') => void
) => {
  const notify = showToast || ((msg: string) => alert(msg));
  if (!selectedClass) {
    notify('Nenhuma turma selecionada.', 'error');
    return;
  }
  if (!classStudents || classStudents.length === 0) {
    notify('A turma selecionada não possui estudantes registados.', 'warning');
    return;
  }

  const subjects = getSubjectsForClass(selectedClass);
  if (subjects.length === 0) {
    notify('Nenhuma disciplina encontrada para esta turma.', 'warning');
    return;
  }

  try {
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4'
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const { threshold, max: maxScale } = getGradeScale(selectedClass.level || '');
    const insignia = await loadAngolaInsignia(schoolSettings?.logoBase64);

    // Helper for Angolan Official Document Header
    const drawOfficialHeader = (pdf: jsPDF, title: string, subtitle?: string) => {
      if (insignia) {
        try {
          pdf.addImage(insignia, getImageFormat(insignia), pageWidth / 2 - 6, 2.5, 12, 12);
        } catch (e) {
          console.error("Erro ao desenhar insígnia:", e);
        }
      }
      pdf.setFont("Helvetica", "bold");
      pdf.setFontSize(8.5);
      pdf.setTextColor(50, 50, 50);
      pdf.text(schoolSettings.republica || "REPÚBLICA DE ANGOLA", pageWidth / 2, 17, { align: "center" });
      pdf.text(schoolSettings.direccaoMunicipal || "GOVERNO PROVINCIAL - MINISTÉRIO DA EDUCAÇÃO", pageWidth / 2, 20.5, { align: "center" });
      pdf.setFontSize(10.5);
      pdf.setTextColor(15, 23, 42);
      const schoolLines = pdf.splitTextToSize((schoolSettings.nomeEscola || "INSTITUIÇÃO DE ENSINO").toUpperCase(), pageWidth - 36) as string[];
      let schoolY = 25;
      schoolLines.forEach((line, idx) => {
        pdf.text(line, pageWidth / 2, schoolY, { align: "center" });
        if (idx < schoolLines.length - 1) schoolY += 4.2;
      });
      const extraY = schoolY - 25;

      pdf.setDrawColor(203, 213, 225);
      pdf.setLineWidth(0.4);
      pdf.line(14, 27.5 + extraY, pageWidth - 14, 27.5 + extraY);

      pdf.setFontSize(11.5);
      pdf.setFont("Helvetica", "bold");
      pdf.setTextColor(30, 58, 138);
      pdf.text(title.toUpperCase(), pageWidth / 2, 33 + extraY, { align: "center" });

      if (subtitle) {
        pdf.setFontSize(8);
        pdf.setFont("Helvetica", "normal");
        pdf.setTextColor(71, 85, 105);
        pdf.text(subtitle, pageWidth / 2, 37 + extraY, { align: "center" });
      }

      pdf.setFontSize(7.5);
      pdf.setFont("Helvetica", "bold");
      pdf.setTextColor(30, 41, 59);
      pdf.text(`TURMA: ${selectedClass.name}   |   NÍVEL: ${selectedClass.level}   |   CURSO: ${selectedClass.course || 'Geral'}   |   ANO LECTIVO: ${schoolSettings.anoLectivo}`, 14, 41.5 + extraY);
      pdf.text(`DATA DE EMISSÃO: ${new Date().toLocaleDateString('pt-PT')}`, pageWidth - 14, 41.5 + extraY, { align: "right" });

      pdf.setDrawColor(226, 232, 240);
      pdf.setLineWidth(0.2);
      pdf.line(14, 43.5 + extraY, pageWidth - 14, 43.5 + extraY);
    };

    // --- PAGE 1: ARQUIVO UNIFICADO / CAPA RESUMO ---
    drawOfficialHeader(doc, "ARQUIVO UNIFICADO DE PAUTAS DE DISCIPLINAS", "Documento Consolidado para Arquivo Físico e Impresso");

    // Executive summary box
    doc.setFillColor(248, 250, 252);
    doc.rect(14, 45, pageWidth - 28, 24, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.rect(14, 45, pageWidth - 28, 24, 'S');

    doc.setFontSize(9.5);
    doc.setFont("Helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text("INFORMAÇÃO GERAL DA TURMA", 18, 51);

    doc.setFontSize(8.5);
    doc.setFont("Helvetica", "normal");
    doc.setTextColor(51, 65, 85);
    doc.text(`Total de Alunos na Turma: ${classStudents.length}`, 18, 57);
    doc.text(`Total de Disciplinas: ${subjects.length}`, 18, 62);
    doc.text(`Escala de Avaliação: 0 a ${maxScale} valores (Mínimo de Aprovação: ${threshold}v)`, 18, 67);

    doc.text(`Sala / Turno: ${selectedClass.room || 'N/D'} / ${selectedClass.shift || 'Manhã'}`, 140, 57);
    doc.text(`Capacidade: ${selectedClass.capacity || 0} alunos`, 140, 62);
    doc.text(`Estado do Ano Lectivo: Em curso`, 140, 67);

    // Summary table of subjects
    const subjectSummaryRows = subjects.map((sub, idx) => {
      let appCount = 0;
      let repCount = 0;
      let desCount = 0;
      classStudents.forEach(s => {
        if (s.enrollmentStatus === 'Desistente') {
          desCount++;
        } else {
          const mfd = calculateAnnual(s.id, sub, getGradeFunc, selectedClass.level);
          if (mfd >= threshold) appCount++;
          else repCount++;
        }
      });
      const totalAvaliados = appCount + repCount;
      const taxa = totalAvaliados > 0 ? ((appCount / totalAvaliados) * 100).toFixed(1) + '%' : '0%';
      return [
        (idx + 1).toString(),
        sub,
        totalAvaliados.toString(),
        appCount.toString(),
        repCount.toString(),
        desCount.toString(),
        taxa
      ];
    });

    autoTable(doc, {
      startY: 73,
      head: [['Nº', 'Disciplina', 'Avaliados', 'Aprovados', 'Reprovados', 'Desistentes', 'Taxa de Sucesso']],
      body: subjectSummaryRows,
      theme: 'grid',
      headStyles: {
        fillColor: [30, 58, 138],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8.5,
        halign: 'center'
      },
      bodyStyles: {
        fontSize: 8,
        textColor: [30, 41, 59]
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 12 },
        1: { halign: 'left' },
        2: { halign: 'center', cellWidth: 28 },
        3: { halign: 'center', cellWidth: 28 },
        4: { halign: 'center', cellWidth: 28 },
        5: { halign: 'center', cellWidth: 28 },
        6: { halign: 'center', cellWidth: 32, fontStyle: 'bold' }
      },
      margin: { left: 14, right: 14 }
    });

    // Signature Block on Cover
    let coverFinalY = (doc as any).lastAutoTable?.finalY || 130;
    coverFinalY = Math.max(coverFinalY + 12, pageHeight - 35);
    const sigWidth = (pageWidth - 28) / 3;

    doc.setFontSize(8);
    doc.setFont("Helvetica", "bold");
    doc.setTextColor(51, 65, 85);
    
    doc.text("O Director de Turma", 14 + sigWidth / 2, coverFinalY, { align: "center" });
    doc.setDrawColor(148, 163, 184);
    doc.line(14 + 10, coverFinalY + 10, 14 + sigWidth - 10, coverFinalY + 10);

    doc.text("O Subdirector Pedagógico", 14 + sigWidth + sigWidth / 2, coverFinalY, { align: "center" });
    doc.line(14 + sigWidth + 10, coverFinalY + 10, 14 + sigWidth * 2 - 10, coverFinalY + 10);
    if (schoolSettings.subdirectorName) {
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text(schoolSettings.subdirectorName.toUpperCase(), 14 + sigWidth + sigWidth / 2, coverFinalY + 14.5, { align: "center" });
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
    }

    doc.text("O Director Geral", 14 + sigWidth * 2 + sigWidth / 2, coverFinalY, { align: "center" });
    doc.line(14 + sigWidth * 2 + 10, coverFinalY + 10, pageWidth - 14 - 10, coverFinalY + 10);
    if (schoolSettings.directorName) {
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text(schoolSettings.directorName.toUpperCase(), 14 + sigWidth * 2 + sigWidth / 2, coverFinalY + 14.5, { align: "center" });
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
    }


    // --- PAGES FOR EACH SUBJECT ---
    subjects.forEach((subject) => {
      doc.addPage();
      drawOfficialHeader(doc, `PAUTA DA DISCIPLINA: ${subject.toUpperCase()}`, `Pauta de Classificações Contínuas e Finais`);

      let appCount = 0;
      let repCount = 0;
      let desCount = 0;

      const rows = classStudents.map((student, idx) => {
        const mt1 = calculateMT(student.id, subject, '1º Trimestre', getGradeFunc, selectedClass.level);
        const mt2 = calculateMT(student.id, subject, '2º Trimestre', getGradeFunc, selectedClass.level);
        const mt3 = calculateMT(student.id, subject, '3º Trimestre', getGradeFunc, selectedClass.level);
        const examGrade = getGradeFunc(student.id, subject, 'Exame', 'Exame') || getGradeFunc(student.id, subject, 'Exame', 'NPT') || 0;
        const mfd = calculateAnnual(student.id, subject, getGradeFunc, selectedClass.level);

        let res = 'Aprovado';
        if (student.enrollmentStatus === 'Desistente') {
          res = 'Desistente';
          desCount++;
        } else if (mfd >= threshold) {
          res = 'Aprovado';
          appCount++;
        } else {
          res = 'Reprovado';
          repCount++;
        }

        return [
          (idx + 1).toString(),
          student.bi || student.id.substring(0, 8).toUpperCase(),
          student.name,
          formatGrade(mt1),
          formatGrade(mt2),
          formatGrade(mt3),
          examGrade > 0 ? formatGrade(examGrade) : '-',
          formatGrade(mfd),
          res
        ];
      });

      const headCols = ['Nº', 'Processo', 'Nome Completo do Estudante', '1º Trim (MT1)', '2º Trim (MT2)', '3º Trim (MT3)', 'Nota de Exame', 'Média Final (MFD)', 'Resultado'];

      autoTable(doc, {
        startY: 45,
        head: [headCols],
        body: rows,
        theme: 'grid',
        headStyles: {
          fillColor: [15, 23, 42],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 8.5,
          halign: 'center'
        },
        bodyStyles: {
          fontSize: 8,
          textColor: [30, 41, 59]
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 10 },
          1: { halign: 'center', cellWidth: 26 },
          2: { halign: 'left' },
          3: { halign: 'center', cellWidth: 24 },
          4: { halign: 'center', cellWidth: 24 },
          5: { halign: 'center', cellWidth: 24 },
          6: { halign: 'center', cellWidth: 26, fontStyle: 'bold' },
          7: { halign: 'center', cellWidth: 28, fontStyle: 'bold' },
          8: { halign: 'center', cellWidth: 26, fontStyle: 'bold' }
        },
        didParseCell: (data) => {
          if (data.section === 'body') {
            if (data.column.index >= 3 && data.column.index <= 7) {
              const val = parseFloat(data.cell.text[0]);
              if (!isNaN(val)) {
                if (val < threshold) {
                  data.cell.styles.textColor = [225, 29, 72];
                  data.cell.styles.fontStyle = 'bold';
                }
              }
            }
            if (data.column.index === 8) {
              const text = data.cell.text[0];
              if (text === 'Aprovado') data.cell.styles.textColor = [22, 101, 52];
              else if (text === 'Reprovado') data.cell.styles.textColor = [225, 29, 72];
              else data.cell.styles.textColor = [100, 116, 139];
            }
          }
        },
        margin: { left: 14, right: 14 }
      });

      let sFinalY = (doc as any).lastAutoTable?.finalY || 130;
      if (sFinalY > pageHeight - 40) {
        doc.addPage();
        sFinalY = 20;
      } else {
        sFinalY += 5;
      }

      // Subject Summary bar
      doc.setFillColor(241, 245, 249);
      doc.rect(14, sFinalY, pageWidth - 28, 10, 'F');
      doc.setDrawColor(203, 213, 225);
      doc.rect(14, sFinalY, pageWidth - 28, 10, 'S');

      const totalAvaliados = appCount + repCount;
      const taxaAprov = totalAvaliados > 0 ? ((appCount / totalAvaliados) * 100).toFixed(1) + '%' : '0%';

      doc.setFontSize(8);
      doc.setFont("Helvetica", "bold");
      doc.setTextColor(30, 41, 59);
      doc.text(`Estatística da Disciplina [${subject}]:   Avaliados: ${totalAvaliados}   |   Aprovados: ${appCount}   |   Reprovados: ${repCount}   |   Desistentes: ${desCount}   |   Sucesso: ${taxaAprov}`, 18, sFinalY + 6.5);

      // Signatures
      const sigY = Math.max(sFinalY + 18, pageHeight - 32);
      doc.setFontSize(8);
      doc.setFont("Helvetica", "bold");
      doc.setTextColor(51, 65, 85);
      doc.text(`O Professor da Disciplina (${subject})`, 14 + sigWidth / 2, sigY, { align: "center" });
      doc.line(14 + 10, sigY + 10, 14 + sigWidth - 10, sigY + 10);

      doc.text("O Subdirector Pedagógico", 14 + sigWidth * 2 + sigWidth / 2, sigY, { align: "center" });
      doc.line(14 + sigWidth * 2 + 10, sigY + 10, pageWidth - 14 - 10, sigY + 10);
      if (schoolSettings.subdirectorName) {
        doc.setFontSize(7.5);
        doc.setTextColor(15, 23, 42);
        doc.text(schoolSettings.subdirectorName.toUpperCase(), 14 + sigWidth * 2 + sigWidth / 2, sigY + 14.5, { align: "center" });
      }
    });

    // --- FINAL CONSOLIDATED PAUTA ---
    doc.addPage();
    drawOfficialHeader(doc, "PAUTA GERAL CONSOLIDADA DA TURMA", isExamClass(selectedClass.level) ? "Matriz Global com MT1, MT2, MT3, Nota de Exame e MFD por Disciplina" : "Matriz Global com MT1, MT2, MT3 e MFD por Disciplina");

    const isExamConsolidated = isExamClass(selectedClass.level);
    const totalCols = 2 + (subjects.length * (isExamConsolidated ? 5 : 4)) + 1;
    const tblFontSize = totalCols > 45 ? 5.0 : totalCols > 32 ? 5.5 : 6.5;
    const tblPadding = totalCols > 45 ? 0.3 : totalCols > 32 ? 0.4 : 0.6;
    const studentNameWidth = totalCols > 45 ? 26 : totalCols > 32 ? 32 : 38;

    // Header Row 1: Subject Names as grouped headers
    const headRow1: any[] = [
      { content: 'Nº', rowSpan: 2, styles: { halign: 'center', valign: 'middle', fontStyle: 'bold' } },
      { content: 'Nome Completo do Aluno', rowSpan: 2, styles: { halign: 'left', valign: 'middle', fontStyle: 'bold' } },
      ...subjects.map(s => ({
        content: s.toUpperCase(),
        colSpan: isExamConsolidated ? 5 : 4,
        styles: { halign: 'center', valign: 'middle', fontStyle: 'bold', fillColor: [30, 41, 59], textColor: [255, 255, 255] }
      })),
      { content: 'Estado', rowSpan: 2, styles: { halign: 'center', valign: 'middle', fontStyle: 'bold', fillColor: [30, 41, 59], textColor: [255, 255, 255] } }
    ];

    // Header Row 2: Under each subject: MT1, MT2, MT3, (Exame se 6ª/9ª/12ª), MFD
    const headRow2: any[] = [
      ...subjects.flatMap(() => [
        { content: 'MT1', styles: { halign: 'center', fontStyle: 'bold' } },
        { content: 'MT2', styles: { halign: 'center', fontStyle: 'bold' } },
        { content: 'MT3', styles: { halign: 'center', fontStyle: 'bold' } },
        ...(isExamConsolidated ? [{ content: 'Exame', styles: { halign: 'center', fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [120, 53, 15] } }] : []),
        { content: 'MFD', styles: { halign: 'center', fontStyle: 'bold', fillColor: [226, 232, 240], textColor: [15, 23, 42] } }
      ])
    ];

    const consolidatedRows = classStudents.map((student, idx) => {
      const row: any[] = [
        (idx + 1).toString(),
        student.name
      ];

      let sumMfd = 0;

      // Values for each subject
      subjects.forEach(sub => {
        const mt1 = calculateMT(student.id, sub, '1º Trimestre', getGradeFunc, selectedClass.level);
        const mt2 = calculateMT(student.id, sub, '2º Trimestre', getGradeFunc, selectedClass.level);
        const mt3 = calculateMT(student.id, sub, '3º Trimestre', getGradeFunc, selectedClass.level);
        const mfd = calculateAnnual(student.id, sub, getGradeFunc, selectedClass.level);
        sumMfd += mfd;

        row.push(formatGrade(mt1));
        row.push(formatGrade(mt2));
        row.push(formatGrade(mt3));
        if (isExamConsolidated) {
          const examGrade = getGradeFunc(student.id, sub, 'Exame', 'Exame') || getGradeFunc(student.id, sub, 'Exame', 'NPT') || 0;
          row.push(examGrade > 0 ? formatGrade(examGrade) : '-');
        }
        row.push(formatGrade(mfd));
      });

      const mfdGlobal = subjects.length > 0 ? sumMfd / subjects.length : 0;
      let estadoStr = 'Apto';
      if (student.enrollmentStatus === 'Desistente') estadoStr = 'Desistente';
      else if (mfdGlobal < threshold) estadoStr = 'N/Apto';

      row.push(estadoStr);
      return row;
    });

    autoTable(doc, {
      startY: 44,
      head: [headRow1, headRow2],
      body: consolidatedRows,
      theme: 'grid',
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: tblFontSize,
        halign: 'center',
        valign: 'middle'
      },
      styles: {
        fontSize: tblFontSize,
        cellPadding: tblPadding,
        halign: 'center',
        textColor: [30, 41, 59]
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 7 },
        1: { halign: 'left', cellWidth: studentNameWidth }
      },
      didParseCell: (data) => {
        if (data.section === 'body') {
          if (data.column.index >= 2 && data.column.index < totalCols - 1) {
            const val = parseFloat(data.cell.text[0]);
            if (!isNaN(val) && val < threshold) {
              data.cell.styles.textColor = [225, 29, 72];
              data.cell.styles.fontStyle = 'bold';
            }
          }
          if (data.column.index === totalCols - 1) {
            const st = data.cell.text[0];
            if (st === 'Apto') data.cell.styles.textColor = [22, 101, 52];
            else if (st === 'N/Apto') data.cell.styles.textColor = [225, 29, 72];
            else data.cell.styles.textColor = [100, 116, 139];
          }
        }
      },
      margin: { left: 8, right: 8 }
    });

    let cFinalY = (doc as any).lastAutoTable?.finalY || 130;
    if (cFinalY > pageHeight - 35) {
      doc.addPage();
      cFinalY = 20;
    } else {
      cFinalY = Math.max(cFinalY + 8, pageHeight - 35);
    }

    doc.setFontSize(8);
    doc.setFont("Helvetica", "bold");
    doc.setTextColor(51, 65, 85);
    
    doc.text("O Director de Turma", 14 + sigWidth / 2, cFinalY, { align: "center" });
    doc.line(14 + 10, cFinalY + 10, 14 + sigWidth - 10, cFinalY + 10);

    doc.text("O Subdirector Pedagógico", 14 + sigWidth + sigWidth / 2, cFinalY, { align: "center" });
    doc.line(14 + sigWidth + 10, cFinalY + 10, 14 + sigWidth * 2 - 10, cFinalY + 10);
    if (schoolSettings.subdirectorName) {
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text(schoolSettings.subdirectorName.toUpperCase(), 14 + sigWidth + sigWidth / 2, cFinalY + 14.5, { align: "center" });
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
    }

    doc.text("O Director Geral da Escola", 14 + sigWidth * 2 + sigWidth / 2, cFinalY, { align: "center" });
    doc.line(14 + sigWidth * 2 + 10, cFinalY + 10, pageWidth - 14 - 10, cFinalY + 10);
    if (schoolSettings.directorName) {
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text(schoolSettings.directorName.toUpperCase(), 14 + sigWidth * 2 + sigWidth / 2, cFinalY + 14.5, { align: "center" });
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
    }

    // Page numbering footer
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFontSize(7.5);
      doc.setFont("Helvetica", "normal");
      doc.setTextColor(148, 163, 184);
      doc.text(`Página ${i} de ${totalPages}   |   Arquivo Oficial de Pautas Unificadas   |   ${schoolSettings.nomeEscola || 'EduGest Angola'}`, pageWidth / 2, pageHeight - 5, { align: "center" });
    }

    doc.save(`Pautas_Unificadas_Turma_${selectedClass.name.replace(/ /g, '_')}_${schoolSettings.anoLectivo}.pdf`);
    notify('PDF Unificado de pautas gerado com sucesso!', 'success');
  } catch (err) {
    console.error("Erro ao gerar PDF unificado:", err);
    notify('Erro ao gerar o ficheiro PDF das pautas.', 'error');
  }
};

export const generateConsolidatedPautaPDF = async (
  selectedClass: Class,
  classStudents: Student[],
  getGradeFunc: (sId: string, subId: string, period: string, type?: 'MAC' | 'NPT' | 'AC1' | 'AC2' | 'AC3' | 'Exame' | 'REC') => number,
  schoolSettings: SchoolSettings,
  showToast?: (msg: string, type: 'success' | 'error' | 'info' | 'warning') => void
) => {
  const notify = showToast || ((msg: string) => alert(msg));
  if (!selectedClass) {
    notify('Nenhuma turma selecionada.', 'error');
    return;
  }
  if (!classStudents || classStudents.length === 0) {
    notify('A turma selecionada não possui estudantes registados.', 'warning');
    return;
  }

  const subjects = getSubjectsForClass(selectedClass);
  if (subjects.length === 0) {
    notify('Nenhuma disciplina encontrada para esta turma.', 'warning');
    return;
  }

  try {
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4'
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const { threshold } = getGradeScale(selectedClass.level || '');
    const isExam = isExamClass(selectedClass.level);
    const insignia = await loadAngolaInsignia(schoolSettings?.logoBase64);

    // Official Angolan Header with Emblem on top
    if (insignia) {
      try {
        doc.addImage(insignia, getImageFormat(insignia), pageWidth / 2 - 5.5, 2, 11, 11);
      } catch (e) {
        console.error("Erro ao desenhar insígnia:", e);
      }
    }
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(50, 50, 50);
    doc.text(schoolSettings.republica || "REPÚBLICA DE ANGOLA", pageWidth / 2, 15, { align: "center" });
    doc.text(schoolSettings.direccaoMunicipal || "GOVERNO PROVINCIAL - MINISTÉRIO DA EDUCAÇÃO", pageWidth / 2, 18.5, { align: "center" });
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    const schoolLines = doc.splitTextToSize((schoolSettings.nomeEscola || "INSTITUIÇÃO DE ENSINO").toUpperCase(), pageWidth - 36) as string[];
    let schoolY = 22.5;
    schoolLines.forEach((line, idx) => {
      doc.text(line, pageWidth / 2, schoolY, { align: "center" });
      if (idx < schoolLines.length - 1) schoolY += 4.2;
    });
    const extraY = schoolY - 22.5;

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.line(8, 24.5 + extraY, pageWidth - 8, 24.5 + extraY);

    doc.setFontSize(11);
    doc.setFont("Helvetica", "bold");
    doc.setTextColor(30, 58, 138);
    doc.text("PAUTA GERAL CONSOLIDADA DE APROVEITAMENTO", pageWidth / 2, 29.5 + extraY, { align: "center" });

    doc.setFontSize(8);
    doc.setFont("Helvetica", "normal");
    doc.setTextColor(71, 85, 105);
    doc.text(isExam ? "Matriz Oficial com MT1, MT2, MT3, Nota de Exame e MFD por Disciplina" : "Matriz Oficial com MT1, MT2, MT3 e MFD por Disciplina", pageWidth / 2, 33.5 + extraY, { align: "center" });

    doc.setFontSize(8);
    doc.setFont("Helvetica", "bold");
    doc.setTextColor(30, 41, 59);
    doc.text(`TURMA: ${selectedClass.name}   |   NÍVEL: ${selectedClass.level}   |   CURSO: ${selectedClass.course || 'Geral'}   |   ANO LECTIVO: ${schoolSettings.anoLectivo}`, 8, 38 + extraY);
    doc.text(`DATA DE EMISSÃO: ${new Date().toLocaleDateString('pt-PT')}`, pageWidth - 8, 38 + extraY, { align: "right" });

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(8, 40 + extraY, pageWidth - 8, 40 + extraY);

    const totalCols = 2 + (subjects.length * (isExam ? 6 : 4)) + 1;
    const tblFontSize = totalCols > 45 ? 5.0 : totalCols > 32 ? 5.5 : 6.5;
    const tblPadding = totalCols > 45 ? 0.3 : totalCols > 32 ? 0.4 : 0.6;
    const studentNameWidth = totalCols > 45 ? 26 : totalCols > 32 ? 32 : 38;

    const headRow1: any[] = [
      { content: 'Nº', rowSpan: 2, styles: { halign: 'center', valign: 'middle', fontStyle: 'bold' } },
      { content: 'Nome Completo do Aluno', rowSpan: 2, styles: { halign: 'left', valign: 'middle', fontStyle: 'bold' } },
      ...subjects.map(s => ({
        content: s.toUpperCase(),
        colSpan: isExam ? 6 : 4,
        styles: { halign: 'center', valign: 'middle', fontStyle: 'bold', fillColor: [30, 41, 59], textColor: [255, 255, 255] }
      })),
      { content: 'Estado', rowSpan: 2, styles: { halign: 'center', valign: 'middle', fontStyle: 'bold', fillColor: [30, 41, 59], textColor: [255, 255, 255] } }
    ];

    const headRow2: any[] = [
      ...subjects.flatMap(() => [
        { content: 'MT1', styles: { halign: 'center', fontStyle: 'bold' } },
        { content: 'MT2', styles: { halign: 'center', fontStyle: 'bold' } },
        { content: 'MT3', styles: { halign: 'center', fontStyle: 'bold' } },
        ...(isExam ? [
          { content: 'Exame', styles: { halign: 'center', fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [120, 53, 15] } }
        ] : []),
        { content: 'MFD', styles: { halign: 'center', fontStyle: 'bold', fillColor: [226, 232, 240], textColor: [15, 23, 42] } },
        ...(isExam ? [
          { content: 'REC', styles: { halign: 'center', fontStyle: 'bold', fillColor: [219, 234, 254], textColor: [30, 64, 175] } }
        ] : [])
      ])
    ];

    const consolidatedRows = classStudents.map((student, idx) => {
      const row: any[] = [
        (idx + 1).toString(),
        student.name
      ];

      let sumMfd = 0;

      subjects.forEach(sub => {
        const mt1 = calculateMT(student.id, sub, '1º Trimestre', getGradeFunc, selectedClass.level);
        const mt2 = calculateMT(student.id, sub, '2º Trimestre', getGradeFunc, selectedClass.level);
        const mt3 = calculateMT(student.id, sub, '3º Trimestre', getGradeFunc, selectedClass.level);
        const mfd = calculateAnnual(student.id, sub, getGradeFunc, selectedClass.level);
        sumMfd += mfd;

        row.push(formatGrade(mt1));
        row.push(formatGrade(mt2));
        row.push(formatGrade(mt3));
        if (isExam) {
          const examGrade = getGradeFunc(student.id, sub, 'Exame', 'Exame') || getGradeFunc(student.id, sub, 'Exame', 'NPT') || 0;
          row.push(examGrade > 0 ? formatGrade(examGrade) : '-');
        }
        row.push(formatGrade(mfd));
        if (isExam) {
          const recGrade = getGradeFunc(student.id, sub, 'Recurso', 'REC') || getGradeFunc(student.id, sub, 'Recurso', 'Exame') || getGradeFunc(student.id, sub, 'Exame', 'REC') || 0;
          row.push(recGrade > 0 ? formatGrade(recGrade) : '-');
        }
      });

      const mfdGlobal = subjects.length > 0 ? sumMfd / subjects.length : 0;
      let estadoStr = 'Apto';
      if (student.enrollmentStatus === 'Desistente') estadoStr = 'Desistente';
      else if (mfdGlobal < threshold) estadoStr = 'N/Apto';

      row.push(estadoStr);
      return row;
    });

    autoTable(doc, {
      startY: 44,
      head: [headRow1, headRow2],
      body: consolidatedRows,
      theme: 'grid',
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: tblFontSize,
        halign: 'center',
        valign: 'middle'
      },
      styles: {
        fontSize: tblFontSize,
        cellPadding: tblPadding,
        halign: 'center',
        textColor: [30, 41, 59]
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 7 },
        1: { halign: 'left', cellWidth: studentNameWidth }
      },
      didParseCell: (data) => {
        if (data.section === 'body') {
          if (data.column.index >= 2 && data.column.index < totalCols - 1) {
            const val = parseFloat(data.cell.text[0]);
            if (!isNaN(val) && val < threshold) {
              data.cell.styles.textColor = [225, 29, 72];
              data.cell.styles.fontStyle = 'bold';
            }
          }
          if (data.column.index === totalCols - 1) {
            const st = data.cell.text[0];
            if (st === 'Apto') data.cell.styles.textColor = [22, 101, 52];
            else if (st === 'N/Apto') data.cell.styles.textColor = [225, 29, 72];
            else data.cell.styles.textColor = [100, 116, 139];
          }
        }
      },
      margin: { left: 8, right: 8 }
    });

    let cFinalY = (doc as any).lastAutoTable?.finalY || 130;
    if (cFinalY > pageHeight - 35) {
      doc.addPage();
      cFinalY = 20;
    } else {
      cFinalY = Math.max(cFinalY + 8, pageHeight - 35);
    }

    const sigWidth = (pageWidth - 16) / 3;
    doc.setFontSize(8);
    doc.setFont("Helvetica", "bold");
    doc.setTextColor(51, 65, 85);
    
    doc.text("O Director de Turma", 8 + sigWidth / 2, cFinalY, { align: "center" });
    doc.setDrawColor(148, 163, 184);
    doc.line(8 + 10, cFinalY + 10, 8 + sigWidth - 10, cFinalY + 10);

    doc.text("O Subdirector Pedagógico", 8 + sigWidth + sigWidth / 2, cFinalY, { align: "center" });
    doc.line(8 + sigWidth + 10, cFinalY + 10, 8 + sigWidth * 2 - 10, cFinalY + 10);
    if (schoolSettings.subdirectorName) {
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text(schoolSettings.subdirectorName.toUpperCase(), 8 + sigWidth + sigWidth / 2, cFinalY + 14.5, { align: "center" });
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
    }

    doc.text("O Director Geral da Escola", 8 + sigWidth * 2 + sigWidth / 2, cFinalY, { align: "center" });
    doc.line(8 + sigWidth * 2 + 10, cFinalY + 10, pageWidth - 8 - 10, cFinalY + 10);
    if (schoolSettings.directorName) {
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text(schoolSettings.directorName.toUpperCase(), 8 + sigWidth * 2 + sigWidth / 2, cFinalY + 14.5, { align: "center" });
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
    }

    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFontSize(7);
      doc.setFont("Helvetica", "normal");
      doc.setTextColor(148, 163, 184);
      doc.text(`Página ${i} de ${totalPages}   |   Pauta Geral Consolidada Oficial   |   ${schoolSettings.nomeEscola || 'EduGest Angola'}`, pageWidth / 2, pageHeight - 4, { align: "center" });
    }

    doc.save(`Pauta_Consolidada_Turma_${selectedClass.name.replace(/ /g, '_')}_${schoolSettings.anoLectivo}.pdf`);
    notify('Pauta Consolidada em PDF gerada com sucesso!', 'success');
  } catch (err) {
    console.error("Erro ao gerar Pauta Consolidada:", err);
    notify('Erro ao gerar o ficheiro PDF da pauta consolidada.', 'error');
  }
};

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => authService.isAuthenticated());
  const [currentUser, setCurrentUser] = useState<SystemUser | null>(() => authService.getCurrentUser());
  const [activeView, setActiveView] = useState<View>('dashboard');
  const [selectedListClassId, setSelectedListClassId] = useState<string>('');
  const [certInitData, setCertInitData] = useState<{ studentId?: string, tab?: 'list' | 'editor' | 'issue', bulkIds?: string[] }>({});

  // Core Data States
  const [students, setStudents] = useState<Student[]>(() => {
    const saved = localStorage.getItem('edugest_students');
    return saved ? JSON.parse(saved) : INITIAL_STUDENTS;
  });
  const [classes, setClasses] = useState<Class[]>(() => {
    const saved = localStorage.getItem('edugest_classes');
    return saved ? JSON.parse(saved) : INITIAL_CLASSES;
  });
  const [teachers, setTeachers] = useState<Teacher[]>(() => {
    const saved = localStorage.getItem('edugest_teachers');
    return saved ? JSON.parse(saved) : INITIAL_TEACHERS;
  });
  const [payments, setPayments] = useState<Payment[]>(() => {
    const saved = localStorage.getItem('edugest_payments');
    return saved ? JSON.parse(saved) : INITIAL_PAYMENTS;
  });
  const [expenses, setExpenses] = useState<Expense[]>(() => {
    const saved = localStorage.getItem('edugest_expenses');
    return saved ? JSON.parse(saved) : INITIAL_EXPENSES;
  });
  const [grades, setGrades] = useState<Grade[]>(() => loadGradesFromLocalStorage());
  const gradesHydratedRef = useRef<boolean>(!isGradesStoredInIndexedDB());
  useEffect(() => {
    if (!isGradesStoredInIndexedDB()) {
      gradesHydratedRef.current = true;
      return;
    }
    let cancelled = false;
    loadGradesFromIndexedDB().then(stored => {
      if (cancelled) return;
      gradesHydratedRef.current = true;
      if (stored && stored.length > 0) {
        setGrades(prev => (prev.length === 0 ? stored : prev));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const [absences, setAbsences] = useState<AbsenceRecord[]>(() => {
    try {
      const saved = localStorage.getItem('edugest_absences');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [users, setUsers] = useState<SystemUser[]>(() => {
    const saved = localStorage.getItem('edugest_users');
    return saved ? JSON.parse(saved) : INITIAL_USERS;
  });
  const [templates, setTemplates] = useState<CertificateTemplate[]>(() => {
    const saved = localStorage.getItem('edugest_templates');
    return saved ? JSON.parse(saved) : [];
  });
  const [announcements, setAnnouncements] = useState<Announcement[]>(() => {
    const saved = localStorage.getItem('edugest_announcements');
    return saved ? JSON.parse(saved) : [];
  });
  const [schools, setSchools] = useState<School[]>(() => {
    const saved = localStorage.getItem('edugest_schools');
    return saved ? JSON.parse(saved) : INITIAL_SCHOOLS;
  });
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>(() => {
    const saved = localStorage.getItem('edugest_selected_school_id');
    if (!saved || saved === 's1') return 'all';
    return saved;
  });
  const [selectedAcademicYearBySchool, setSelectedAcademicYearBySchool] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem('edugest_selected_academic_year_by_school');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => {
    try {
      const saved = localStorage.getItem('edugest_audit_logs');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const logAuditEvent = (action: string, details?: string, userOverride?: SystemUser | null) => {
    const user = userOverride || currentUser;
    if (!user) return;
    const newLog: AuditLog = {
      id: `audit-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      userRole: user.role,
      action,
      timestamp: new Date().toLocaleString('pt-PT'),
      details
    };
    setAuditLogs(prev => {
      const updated = [newLog, ...prev].slice(0, 200);
      safeLocalStorageSetItem('edugest_audit_logs', JSON.stringify(updated));
      return updated;
    });
  };

  const handleLogout = () => {
    if (currentUser) {
      logAuditEvent('Logout', 'Encerrou sessão com sucesso', currentUser);
    }
    authService.logout();
    setIsAuthenticated(false);
    setCurrentUser(null);
  };

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [navFilter, setNavFilter] = useState<string>('Todas');
  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' | 'info' | 'warning' } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    onCancel: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
    onCancel: () => {}
  });

  const showToast = (message: string, type: 'success' | 'error' | 'info' | 'warning' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const confirmAction = (title: string, message: string, onConfirm: () => void) => {
    setConfirmDialog({
      isOpen: true,
      title,
      message,
      onConfirm: () => {
        onConfirm();
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
      },
      onCancel: () => setConfirmDialog(prev => ({ ...prev, isOpen: false }))
    });
  };
  const [isMobile, setIsMobile] = useState(false);

  // States for offline storage and automatic cloud synchronization (e.g. Supabase compatibility)
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [isSimulatedOffline, setIsSimulatedOffline] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState<boolean>(false);
  const [syncModalTab, setSyncModalTab] = useState<'status' | 'data' | 'sql'>('status');
  const [syncRetryCount, setSyncRetryCount] = useState<number>(0);
  const [syncQueue, setSyncQueue] = useState<{ id: string; type: string; description: string; timestamp: string; data: any }[]>(() => {
    const saved = localStorage.getItem('edugest_sync_queue');
    if (!saved) return [];
    try {
      const parsed = JSON.parse(saved);
      return validateAndCleanSyncQueue(parsed);
    } catch {
      return [];
    }
  });

  const pullInFlightRef = useRef(false);
  const lastPullAtRef = useRef(0);
  const isSyncingRef = useRef(false);
  useEffect(() => {
    isSyncingRef.current = isSyncing;
  }, [isSyncing]);

  // Track online/offline status
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    // Sincronização Imediata com o Backend na inicialização do Frontend
    triggerSilentSupabasePull(true).catch(err => {
      console.warn('Sincronização inicial no arranque:', err);
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const triggerSilentSupabasePull = async (force: boolean = false) => {
    const actuallyOnline = navigator.onLine && !isSimulatedOffline;
    if (!actuallyOnline || pullInFlightRef.current) return;
    const now = Date.now();
    if (!force && now - lastPullAtRef.current < 4000) return;

    pullInFlightRef.current = true;
    lastPullAtRef.current = now;
    setIsSyncing(true);
    try {
      const cloudData = await pullFromSupabase();
      if (cloudData) {
        const enriched = applyAcademicYearIndexToPulledData({
          classes: cloudData.classes,
          students: cloudData.students,
          grades: cloudData.grades,
          payments: cloudData.payments,
          expenses: cloudData.expenses,
          schools: cloudData.schools,
          localClasses: classes,
          localStudents: students,
          localGrades: grades,
          localPayments: payments,
          localExpenses: expenses,
        });
        const syncSlice = <T,>(key: string, next: T[] | undefined, setter: React.Dispatch<React.SetStateAction<T[]>>) => {
          if (!Array.isArray(next)) return;
          if (key === 'edugest_grades') {
            const compacted = compactGrades(next as unknown as Grade[]);
            const encoded = encodeGradesCompact(compacted);
            let prevRaw: string | null = null;
            try {
              prevRaw = localStorage.getItem(key);
            } catch {
              prevRaw = null;
            }
            if (prevRaw !== encoded || isGradesStoredInIndexedDB()) {
              gradesHydratedRef.current = true;
              setter(compacted as unknown as T[]);
              saveGradesToStorage(compacted);
            }
            return;
          }
          const nextJson = JSON.stringify(next);
          if (localStorage.getItem(key) !== nextJson) {
            setter(next);
            safeLocalStorageSetItem(key, nextJson);
          }
        };
        syncSlice('edugest_schools', cloudData.schools, setSchools);
        syncSlice('edugest_classes', enriched.classes, setClasses);
        syncSlice('edugest_students', enriched.students, setStudents);
        syncSlice('edugest_teachers', cloudData.teachers, setTeachers);
        syncSlice('edugest_grades', enriched.grades, setGrades);
        syncSlice('edugest_payments', enriched.payments, setPayments);
        syncSlice('edugest_expenses', enriched.expenses, setExpenses);
        syncSlice('edugest_users', cloudData.users, setUsers);
        syncSlice('edugest_announcements', cloudData.announcements, setAnnouncements);
        syncSlice('edugest_audit_logs', cloudData.auditLogs, setAuditLogs);
      }
    } catch (err) {
      console.error('Erro na sincronização directa com o backend:', err);
      throw err;
    } finally {
      pullInFlightRef.current = false;
      setIsSyncing(false);
    }
  };

  // Sync Action helper with exponential backoff & integrity validation
  const queueSyncAction = async (type: string, description: string, data: any = null, forceQueueOnly: boolean = false) => {
    const actuallyOnline = isOnline && !isSimulatedOffline;
    if (!actuallyOnline || forceQueueOnly) {
      const newItem = {
        id: Math.random().toString(36).substring(2, 11),
        type,
        description,
        timestamp: new Date().toLocaleTimeString('pt-PT') + ' ' + new Date().toLocaleDateString('pt-PT'),
        data
      };
      setSyncQueue(prev => {
        const cleaned = validateAndCleanSyncQueue([...prev, newItem]);
        safeLocalStorageSetItem('edugest_sync_queue', JSON.stringify(cleaned));
        return cleaned;
      });
      showToast(
        forceQueueOnly
          ? `Guardado localmente (fila de sincronização): ${description}`
          : `Guardado localmente (Modo Offline): ${description}`,
        forceQueueOnly ? 'warning' : 'info'
      );
    } else {
      try {
        await pushItemToSupabaseWithRetry({ type, data }, 3, 1000, 6000);
        showToast(`Sincronizado na Nuvem (Supabase): ${description}`, 'success');
        setSyncRetryCount(0);
      } catch (err) {
        console.warn('Erro ao enviar para o Supabase após retentativas. Adicionando à fila local...', err);
        const newItem = {
          id: Math.random().toString(36).substring(2, 11),
          type,
          description,
          timestamp: new Date().toLocaleTimeString('pt-PT') + ' ' + new Date().toLocaleDateString('pt-PT'),
          data
        };
        setSyncQueue(prev => {
          const cleaned = validateAndCleanSyncQueue([...prev, newItem]);
          safeLocalStorageSetItem('edugest_sync_queue', JSON.stringify(cleaned));
          return cleaned;
        });
        showToast(`Fila de sincronização (Guardado local devido a erro): ${description}`, 'warning');
      }
    }
  };

  // Periodic automatic sync background timer with exponential backoff on failure
  useEffect(() => {
    // Standard interval is 180s (3 min) since Realtime handles live updates.
    const currentInterval = syncRetryCount > 0 
      ? Math.min(300000, 15000 * Math.pow(2, syncRetryCount - 1))
      : 180000;

    const interval = setInterval(async () => {
      const actuallyOnline = navigator.onLine && !isSimulatedOffline;
      if (actuallyOnline && !isSyncingRef.current && !pullInFlightRef.current) {
        try {
          await triggerSilentSupabasePull();
          setSyncRetryCount(0);
        } catch (e) {
          console.warn(`Falha no poll em segundo plano. Aplicando backoff exponencial (tentativa ${syncRetryCount + 1})...`, e);
          setSyncRetryCount(prev => prev + 1);
        }
      }
    }, currentInterval);

    return () => clearInterval(interval);
  }, [isSimulatedOffline, syncRetryCount]);

  // Supabase Realtime Subscription: Instant live sync across all devices & users with debounced pull
  useEffect(() => {
    const actuallyOnline = isOnline && !isSimulatedOffline;
    if (!actuallyOnline) return;

    let debounceTimer: any = null;

    const channel = supabase
      .channel('edugest-realtime-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public' },
        (payload) => {
          if (payload.table === 'audit_logs') return;
          if (debounceTimer) clearTimeout(debounceTimer);
          debounceTimer = setTimeout(() => {
            triggerSilentSupabasePull().catch(err => {
              console.warn('[Supabase Realtime] Erro ao actualizar dados:', err);
            });
          }, 2500);
        }
      )
      .subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      supabase.removeChannel(channel);
    };
  }, [isOnline, isSimulatedOffline]);

  // Automatic synchronization effect with queue integrity verification and exponential retry
  useEffect(() => {
    const actuallyOnline = isOnline && !isSimulatedOffline;
    if (actuallyOnline && syncQueue.length > 0 && !isSyncing) {
      setIsSyncing(true);
      
      // 1. Verify queue integrity before processing to eliminate redundant/conflicting actions
      const cleanQueue = validateAndCleanSyncQueue(syncQueue);
      if (cleanQueue.length !== syncQueue.length) {
        console.log(`[Sync Integrity] Fila de sincronização otimizada: de ${syncQueue.length} para ${cleanQueue.length} itens.`);
        setSyncQueue(cleanQueue);
        safeLocalStorageSetItem('edugest_sync_queue', JSON.stringify(cleanQueue));
      }

      if (cleanQueue.length === 0) {
        setIsSyncing(false);
        safeLocalStorageRemoveItem('edugest_sync_queue');
        return;
      }

      showToast(`A sincronizar dados com o Supabase (${cleanQueue.length} pendentes)...`, 'info');
      
      const syncAll = async () => {
        let successCount = 0;
        const failedItems = [];
        
        for (const item of cleanQueue) {
          try {
            await pushItemToSupabaseWithRetry({ type: item.type, data: item.data }, 3, 1000, 8000);
            successCount++;
          } catch (e) {
            console.error(`Falha ao sincronizar item ${item.id} (${item.type}) após retentativas:`, e);
            failedItems.push(item);
          }
        }
        
        if (successCount > 0) {
          logAuditEvent('Sincronização Nuvem', `Sincronizou ${successCount} de ${cleanQueue.length} alterações pendentes de forma automática com o Supabase.`);
        }
        
        setSyncQueue(failedItems);
        if (failedItems.length > 0) {
          safeLocalStorageSetItem('edugest_sync_queue', JSON.stringify(failedItems));
          showToast(`Sincronização parcial: ${failedItems.length} alterações ainda pendentes. Agendada retentativa com backoff...`, 'warning');
          setSyncRetryCount(prev => prev + 1);
        } else {
          safeLocalStorageRemoveItem('edugest_sync_queue');
          showToast('Sincronização concluída! Todos os dados integrados com o Supabase com sucesso.', 'success');
          setSyncRetryCount(0);
        }
        setIsSyncing(false);
      };

      const timer = setTimeout(() => {
        syncAll();
      }, 1500);
      
      return () => clearTimeout(timer);
    }
  }, [isOnline, isSimulatedOffline, syncQueue.length, isSyncing]);

  const handleExportAllToSupabase = async () => {
    if (!isOnline || isSimulatedOffline) {
      showToast('Tem que estar Online para exportar para o Supabase!', 'error');
      return;
    }
    setIsSyncing(true);
    showToast('A preparar envio em massa para o Supabase...', 'info');
    
    try {
      await performFullBackup({
        schools,
        classes,
        students,
        teachers,
        grades,
        payments,
        expenses,
        users,
        announcements,
        auditLogs
      });
      const totalExported = schools.length + classes.length + students.length + teachers.length + grades.length + payments.length + expenses.length + users.length + announcements.length + auditLogs.length;
      logAuditEvent('Sincronização Nuvem', `Exportação em massa concluída. ${totalExported} registos exportados para o Supabase.`);
      showToast(`Sucesso! ${totalExported} registos locais foram exportados (semeados) para o Supabase.`, 'success');
    } catch (err: any) {
      console.error('Falha na exportação em massa:', err);
      showToast(`Falha ao exportar dados: ${err.message || err}`, 'error');
    } finally {
      setIsSyncing(false);
    }
    return;
    /*
    try {
      let totalExported = 0;
      
      // 1. Export Schools
      for (const s of schools) {
        await supabase.from('escolas').upsert({
          id: s.id,
          name: s.name,
          nif: s.nif || null,
          address: s.address || null,
          phone: s.phone || null,
          email: s.email || null,
          director_name: s.directorName || null,
          subdirector_name: s.subdirectorName || null,
          status: s.status,
          republica: s.republica || null,
          governo_provincia: s.governoProvincia || null,
          administracao_municipal: s.administracaoMunicipal || null,
          direccao_municipal: s.direccaoMunicipal || null,
          ano_lectivo: s.anoLectivo || null,
          subscription: s.subscription || null
        });
        totalExported++;
      }
      
      // 2. Export Classes
      for (const c of classes) {
        await supabase.from('turmas').upsert({
          id: c.id,
          name: c.name,
          level: c.level,
          course: c.course || null,
          shift: c.shift,
          room: c.room,
          capacity: c.capacity,
          subjects: c.subjects || [],
          school_id: c.schoolId || 's1'
        });
        totalExported++;
      }
      
      // 3. Export Students
      for (const st of students) {
        await supabase.from('alunos').upsert({
          id: st.id,
          name: st.name,
          bi: st.bi,
          birth_date: st.birthDate || null,
          gender: st.gender,
          guardian_name: st.guardianName || null,
          guardian_phone: st.guardianPhone || null,
          class_id: st.classId || null,
          enrollment_status: st.enrollmentStatus,
          enrollment_date: st.enrollmentDate || null,
          school_id: st.schoolId || 's1',
          residential_zone: st.residentialZone || null
        });
        totalExported++;
      }
      
      // 4. Export Teachers
      for (const t of teachers) {
        await supabase.from('professores').upsert({
          id: t.id,
          name: t.name,
          specialization: t.specialization || null,
          phone: t.phone || null,
          assignments: t.assignments || [],
          portal_token: t.portalToken || null,
          school_id: t.schoolId || 's1'
        });
        totalExported++;
      }

      // 5. Export Grades
      if (grades.length > 0) {
        const payloads = grades.map(g => ({
          student_id: g.studentId,
          subject_id: g.subjectId,
          period: g.period,
          type: g.type,
          value: g.value,
          nota_exame: g.notaExame !== undefined ? g.notaExame : (g.type === 'Exame' || g.period === 'Exame' ? g.value : null),
          school_id: g.schoolId || 's1'
        }));
        await supabase.from('pautas').upsert(payloads, { onConflict: 'student_id,subject_id,period,type' });
        totalExported += grades.length;
      }

      // 6. Export Payments
      for (const p of payments) {
        await supabase.from('pagamentos').upsert({
          id: p.id,
          student_id: p.studentId,
          month: p.month || null,
          service: p.service,
          amount: p.amount,
          fine: p.fine || 0,
          discount: p.discount || 0,
          date: p.date,
          status: p.status,
          receipt_number: p.receiptNumber,
          school_id: p.schoolId || 's1'
        });
        totalExported++;
      }

      // 7. Export Expenses
      for (const exp of expenses) {
        await supabase.from('despesas').upsert({
          id: exp.id,
          description: exp.description,
          category: exp.category || null,
          amount: exp.amount,
          date: exp.date,
          receipt_number: exp.receiptNumber || null,
          school_id: exp.schoolId || 's1'
        });
        totalExported++;
      }

      // 8. Export Users
      for (const u of users) {
        await supabase.from('utilizadores').upsert({
          id: u.id,
          name: u.name,
          email: u.email,
          password: u.password || null,
          role: u.role,
          status: u.status,
          last_login: u.lastLogin || null,
          school_id: u.schoolId || 's1',
          assigned_class_ids: u.assignedClassIds || [],
          avatar_url: u.avatarUrl || null,
          student_id: u.studentId || null
        });
        totalExported++;
      }

      // 9. Export Announcements
      for (const a of announcements) {
        await supabase.from('comunicados').upsert({
          id: a.id,
          title: a.title,
          content: a.content,
          date: a.date,
          sender_id: a.senderId,
          sender_name: a.senderName,
          sender_role: a.senderRole,
          target_audience: (a.targetAudience === 'specific_users' || a.targetAudience === 'specific_role' || (a.targetUserIds && a.targetUserIds.length > 0) || a.targetRole)
            ? JSON.stringify({ audience: a.targetAudience, userIds: a.targetUserIds || [], role: a.targetRole || null })
            : a.targetAudience,
          school_id: a.schoolId || 's1'
        });
        totalExported++;
      }

      // 10. Export Audit Logs
      for (const al of auditLogs) {
        await supabase.from('audit_logs').upsert({
          id: al.id,
          user_id: al.userId,
          user_name: al.userName,
          user_email: al.userEmail,
          user_role: al.userRole,
          action: al.action,
          timestamp: al.timestamp,
          details: al.details || null
        });
        totalExported++;
      }
      
      logAuditEvent('Sincronização Nuvem', `Exportação em massa concluída. ${totalExported} registos exportados para o Supabase.`);
      showToast(`Sucesso! ${totalExported} registos locais foram exportados (semeados) para o Supabase.`, 'success');
    } catch (err: any) {
      console.error('Falha na exportação em massa:', err);
      showToast(`Falha ao exportar dados: ${err.message || err}`, 'error');
    } finally {
      setIsSyncing(false);
    }
    */
  };

  const handleImportAllFromSupabase = async () => {
    if (!isOnline || isSimulatedOffline) {
      showToast('Tem que estar Online para importar do Supabase!', 'error');
      return;
    }
    setIsSyncing(true);
    showToast('A importar todos os dados do Supabase...', 'info');
    
    try {
      const cloudData = await pullFromSupabase();
      if (!cloudData) {
        showToast('Nenhum dado encontrado no Supabase. Verifique se criou as tabelas utilizando o Script SQL!', 'warning');
        return;
      }
      
      const enriched = applyAcademicYearIndexToPulledData({
        classes: cloudData.classes,
        students: cloudData.students,
        grades: cloudData.grades,
        payments: cloudData.payments,
        expenses: cloudData.expenses,
        schools: cloudData.schools,
        localClasses: classes,
        localStudents: students,
        localGrades: grades,
        localPayments: payments,
        localExpenses: expenses,
      });

      if (cloudData.schools.length > 0) setSchools(cloudData.schools);
      if (enriched.classes && enriched.classes.length > 0) setClasses(enriched.classes);
      if (enriched.students && enriched.students.length > 0) setStudents(enriched.students);
      if (cloudData.teachers.length > 0) setTeachers(cloudData.teachers);
      if (enriched.grades && enriched.grades.length > 0) setGrades(enriched.grades);
      if (enriched.payments && enriched.payments.length > 0) setPayments(enriched.payments);
      if (enriched.expenses && enriched.expenses.length > 0) setExpenses(enriched.expenses);
      if (cloudData.users.length > 0) setUsers(cloudData.users);
      if (cloudData.announcements.length > 0) setAnnouncements(cloudData.announcements);
      if (cloudData.auditLogs.length > 0) setAuditLogs(cloudData.auditLogs);
      
      const count = cloudData.schools.length + cloudData.classes.length + cloudData.students.length + cloudData.teachers.length + cloudData.grades.length + cloudData.payments.length + cloudData.expenses.length + cloudData.users.length;
      
      logAuditEvent('Sincronização Nuvem', `Importação completa realizada com sucesso. ${count} registos carregados.`);
      showToast(`Sucesso! ${count} registos carregados com sucesso do Supabase para o armazenamento local.`, 'success');
    } catch (err: any) {
      console.error('Falha na importação em massa:', err);
      showToast(`Falha ao importar dados: ${err.message || err}`, 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleClearAllSupabaseData = async () => {
    if (!isOnline || isSimulatedOffline) {
      showToast('Tem que estar Online para limpar o Supabase!', 'error');
      return;
    }
    setIsSyncing(true);
    showToast('A limpar dados do Supabase e armazenamento local...', 'info');

    try {
      // 1. Limpar as tabelas no Supabase via backend proxy
      await clearAllSupabaseData();

      // 2. Limpar o estado local da aplicação para sincronizar o reset completo
      setSchools([]);
      setClasses([]);
      setStudents([]);
      setTeachers([]);
      setGrades([]);
      setPayments([]);
      setExpenses([]);
      setAnnouncements([]);
      setAuditLogs([]);

      // 3. Limpar localStorage para garantir persistência local nula
      safeLocalStorageSetItem('edugest_schools', JSON.stringify([]));
      safeLocalStorageSetItem('edugest_classes', JSON.stringify([]));
      safeLocalStorageSetItem('edugest_students', JSON.stringify([]));
      safeLocalStorageSetItem('edugest_teachers', JSON.stringify([]));
      gradesHydratedRef.current = true;
      saveGradesToStorage([]);
      void clearGradesIndexedDB();
      safeLocalStorageSetItem('edugest_payments', JSON.stringify([]));
      safeLocalStorageSetItem('edugest_expenses', JSON.stringify([]));
      safeLocalStorageSetItem('edugest_announcements', JSON.stringify([]));
      safeLocalStorageSetItem('edugest_audit_logs', JSON.stringify([]));

      // 4. Se houver um utilizador actual logado no navegador, vamos reinserir apenas o seu perfil
      // na tabela remota para ele não perder o acesso ao painel de administração remota
      if (currentUser) {
        await pushItemToSupabaseWithRetry({
          type: 'CADASTRAR_UTILIZADOR',
          data: {
            id: currentUser.id,
            name: currentUser.name,
            email: currentUser.email,
            password: currentUser.password || null,
            role: currentUser.role,
            status: currentUser.status,
            schoolId: currentUser.schoolId || 's1',
            assignedClassIds: currentUser.assignedClassIds || []
          }
        });
        setUsers([currentUser]);
        safeLocalStorageSetItem('edugest_users', JSON.stringify([currentUser]));
      } else {
        setUsers([]);
        safeLocalStorageSetItem('edugest_users', JSON.stringify([]));
      }

      logAuditEvent('Limpeza Total', 'Todas as escolas, turmas, alunos e demais dados foram totalmente limpos do Supabase e do armazenamento local.');
      showToast('Sucesso! Toda a base de dados remota e local foi limpa. Pode iniciar os cadastros do zero.', 'success');
    } catch (err: any) {
      console.error('Falha ao limpar base de dados:', err);
      showToast(`Falha ao limpar dados: ${err.message || err}`, 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    const savedTheme = localStorage.getItem('edugest_theme') || 'light';
    document.documentElement.className = savedTheme;
    if (authService.isAuthenticated()) {
      setIsAuthenticated(true);
      const user = authService.getCurrentUser();
      setCurrentUser(user);
      if (user) {
        // Debounce or only log system access once per session-load
        logAuditEvent('Acesso ao Sistema', 'Sessão activa recuperada', user);
        // Direct Sync with Backend on mount!
        triggerSilentSupabasePull().catch(e => console.warn('Supabase sync warning:', e));
      }
    }
  }, []);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 1024);
      if (window.innerWidth >= 1024) {
        setSidebarOpen(true);
      } else {
        setSidebarOpen(false);
      }
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);
  

  const [viewConfigs, setViewConfigs] = useState<Record<View, { title: string, subtitle: string }>>(() => {
    const defaultConfigs = {
      dashboard: { title: 'Estatística (Painel)', subtitle: 'Bem-vindo ao sistema de gestão escolar' },
      students: { title: 'Alunos & Matrículas', subtitle: 'Gestão de matrículas e listagens' },
      academic: { title: 'Relatório Académico', subtitle: 'Controlo de pautas e aproveitamento' },
      performance: { title: 'Aproveitamento Escolar', subtitle: 'Mapa estatístico por trimestre, anual, turma e classe' },
      attendance: { title: 'Faltas Diárias', subtitle: 'Registo e acompanhamento diário da assiduidade dos alunos' },
      finance: { title: 'Finanças', subtitle: 'Gestão de propinas e pagamentos' },
      teachers: { title: 'Professores', subtitle: 'Gestão do corpo docente' },
      classes: { title: 'Classes & Turmas', subtitle: 'Gestão de turmas e salas' },
      lists: { title: 'Lançamento de Notas', subtitle: 'Listas de alunos por turma' },
      'mini-pautas': { title: 'Mini Pautas', subtitle: 'Gestão de notas por disciplina' },
      'pauta-final': { title: 'Pautas Finais', subtitle: 'Aproveitamento anual dos alunos' },
      boletim: { title: 'Boletim de Notas', subtitle: 'Relatório individual do aluno' },
      certificates: { title: 'Certificados & Declarações', subtitle: 'Emissão de certificados e diplomas' },
      settings: { title: 'Dados da Escola & Anos', subtitle: 'Ajustes e informações do sistema' },
      users: { title: 'Utilizadores & Funcionários', subtitle: 'Gestão de acessos e utilizadores do sistema' },
      backup: { title: 'Backup do Sistema', subtitle: 'Importar e exportar dados do sistema' },
      schools: { title: 'Gestão de Escolas', subtitle: 'Administração de instituições e filiais' },
      profile: { title: 'Perfil e Preferências', subtitle: 'Gestão de perfil e preferências do utilizador' },
      announcements: { title: 'Comunicados', subtitle: 'Envio e leitura de comunicados' },
      exams: { title: 'Exames', subtitle: 'Lançamento de notas de exames' },
      transfers: { title: 'Transferências de Alunos', subtitle: 'Gestão de transferências' },
      calendar: { title: 'Calendário Escolar', subtitle: 'Planeamento de atividades e avaliações' },
      archive: { title: 'Arquivo Digital', subtitle: 'Armazenamento seguro de documentos' },
      audit: { title: 'Auditoria de Acesso', subtitle: 'Histórico de acções e registo de acessos' },
      'pedagogical-criteria': { title: 'Configurações Pedagógicas', subtitle: 'Critérios de avaliação, aprovação, transição e gestão de recursos' }
    } as Record<View, { title: string, subtitle: string }>;

    const saved = localStorage.getItem('edugest_view_configs');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return {
          ...defaultConfigs,
          ...parsed,
          performance: parsed.performance || defaultConfigs.performance,
          attendance: parsed.attendance || defaultConfigs.attendance,
          'pedagogical-criteria': parsed['pedagogical-criteria'] || defaultConfigs['pedagogical-criteria']
        };
      } catch (e) {
        // Fallback to default
      }
    }
    return defaultConfigs;
  });
  const [isEditingHeader, setIsEditingHeader] = useState(false);
  const [tempHeader, setTempHeader] = useState({ title: '', subtitle: '' });

  useEffect(() => {
    setIsEditingHeader(false);
  }, [activeView]);

  const gradeIndex = useMemo(() => {
    const exactMap = new Map<string, Grade>();
    const recMap = new Map<string, number>();
    const examPrimaryMap = new Map<string, number>();
    const examNotaMap = new Map<string, number>();

    for (let i = 0; i < grades.length; i++) {
      const g = grades[i];
      const exactKey = `${g.studentId}\0${g.subjectId}\0${g.period}\0${g.type}`;
      if (!exactMap.has(exactKey)) {
        exactMap.set(exactKey, g);
      }
      const subKey = `${g.studentId}\0${g.subjectId}`;
      if (!recMap.has(subKey) && (g.type === 'REC' || g.period === 'Recurso' || (g.notaRecurso !== undefined && g.notaRecurso !== null))) {
        recMap.set(subKey, g.value || g.notaRecurso || 0);
      }
      if (!examPrimaryMap.has(subKey) && (g.type === 'Exame' || g.period === 'Exame')) {
        examPrimaryMap.set(subKey, g.value);
      }
      if (!examNotaMap.has(subKey) && g.notaExame !== undefined && g.notaExame !== null) {
        examNotaMap.set(subKey, g.notaExame);
      }
    }
    return { exactMap, recMap, examPrimaryMap, examNotaMap };
  }, [grades]);

  const getGrade = useCallback((studentId: string, subjectId: string, period: string, type: 'MAC' | 'NPT' | 'AC1' | 'AC2' | 'AC3' | 'Exame' | 'REC' = 'MAC') => {
    const subKey = `${studentId}\0${subjectId}`;
    if (type === 'REC' || period === 'Recurso') {
      const recVal = gradeIndex.recMap.get(subKey);
      if (recVal !== undefined) return recVal;
    }

    if (type === 'Exame' || period === 'Exame') {
      const exVal = gradeIndex.examPrimaryMap.get(subKey);
      if (exVal !== undefined) return exVal;
      const notaExVal = gradeIndex.examNotaMap.get(subKey);
      if (notaExVal !== undefined) return notaExVal;
    }

    const existing = gradeIndex.exactMap.get(`${subKey}\0${period}\0${type}`);
    if (existing) return existing.value;

    if (type === 'MAC') {
      const ac1 = gradeIndex.exactMap.get(`${subKey}\0${period}\0AC1`);
      const ac2 = gradeIndex.exactMap.get(`${subKey}\0${period}\0AC2`);
      const ac3 = gradeIndex.exactMap.get(`${subKey}\0${period}\0AC3`);
      if (ac1 || ac2 || ac3) {
        const v1 = ac1?.value ?? 0;
        const v2 = ac2?.value ?? 0;
        const v3 = ac3?.value ?? 0;
        return Number(((v1 + v2 + v3) / 3).toFixed(1));
      }
    }

    return 0;
  }, [gradeIndex]);

  const [schoolSettings, setSchoolSettings] = useState<SchoolSettings>(() => {
    const saved = localStorage.getItem('edugest_school_settings');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // Fallback
      }
    }
    return {
      republica: 'República de Angola',
      governoProvincia: 'Governo da Província do Cuanza-Sul',
      administracaoMunicipal: 'Administração Municipal do Waku-Kungo',
      direccaoMunicipal: 'Direcção Municipal da Educação',
      nomeEscola: 'Escola Primária',
      anoLectivo: '2023/2024',
      directorName: '',
      subdirectorName: ''
    };
  });

  const currentSchoolId = currentUser?.role === 'Super-Administrador'
    ? selectedSchoolId
    : (currentUser?.schoolId || schools[0]?.id || 's1');

  const currentSchool = useMemo(() => {
    if (currentSchoolId === 'all') return schools.find(s => s.id === 's_2ts520h0z') || schools[0];
    return schools.find(s => s.id === currentSchoolId) || schools[0];
  }, [schools, currentSchoolId]);

  useEffect(() => {
    schools.forEach((sc) => {
      setBaselineYearForSchool(sc.id, sc.anoLectivo || '2023/2024');
    });
  }, [schools]);

  const activeSchoolKey = currentSchoolId !== 'all' ? currentSchoolId : (currentSchool?.id || 's1');

  const schoolAcademicYears = useMemo(
    () => getSchoolAcademicYears(currentSchool, classes, students, schoolSettings.anoLectivo || '2023/2024'),
    [currentSchool, classes, students, schoolSettings.anoLectivo]
  );

  const activeAcademicYear = useMemo(() => {
    const manual = selectedAcademicYearBySchool[activeSchoolKey];
    if (manual && schoolAcademicYears.some((y) => y.year === manual)) {
      return manual;
    }
    const activeFromList = schoolAcademicYears.find((y) => y.status === 'Activo')?.year;
    return currentSchool?.anoLectivo || activeFromList || schoolSettings.anoLectivo || '2023/2024';
  }, [selectedAcademicYearBySchool, activeSchoolKey, schoolAcademicYears, currentSchool, schoolSettings.anoLectivo]);

  const activeYearRecord = useMemo(
    () => schoolAcademicYears.find((y) => y.year === activeAcademicYear),
    [schoolAcademicYears, activeAcademicYear]
  );

  const schoolBaselineYearMap = useMemo(() => {
    const map = new Map<string, string>();
    schools.forEach((sc) => {
      map.set(sc.id, getSchoolBaselineYear(sc, sc.anoLectivo || '2023/2024'));
    });
    return map;
  }, [schools]);

  const storedYearIndex = useMemo(
    () => loadAcademicYearIndex(),
    [classes, students, grades, payments, expenses, absences, schools, activeAcademicYear]
  );

  const classYearById = useMemo(() => {
    const map = new Map<string, string>();
    classes.forEach((c) => {
      const yr = c.academicYear || storedYearIndex.classes[c.id] || schoolBaselineYearMap.get(c.schoolId || 's1') || '2023/2024';
      map.set(c.id, yr);
    });
    return map;
  }, [classes, storedYearIndex, schoolBaselineYearMap]);

  const resolveClassYear = useCallback(
    (c: Class) => classYearById.get(c.id) || c.academicYear || storedYearIndex.classes[c.id] || schoolBaselineYearMap.get(c.schoolId || 's1') || '2023/2024',
    [classYearById, storedYearIndex, schoolBaselineYearMap]
  );

  const studentYearById = useMemo(() => {
    const map = new Map<string, string>();
    students.forEach((s) => {
      const yr =
        s.academicYear ||
        storedYearIndex.students[s.id] ||
        (s.classId ? classYearById.get(s.classId) : undefined) ||
        schoolBaselineYearMap.get(s.schoolId || 's1') ||
        '2023/2024';
      map.set(s.id, yr);
    });
    return map;
  }, [students, storedYearIndex, classYearById, schoolBaselineYearMap]);

  const resolveStudentYear = useCallback(
    (s: Student) =>
      studentYearById.get(s.id) ||
      s.academicYear ||
      storedYearIndex.students[s.id] ||
      (s.classId ? classYearById.get(s.classId) : undefined) ||
      schoolBaselineYearMap.get(s.schoolId || 's1') ||
      '2023/2024',
    [studentYearById, storedYearIndex, classYearById, schoolBaselineYearMap]
  );

  const resolveGradeYear = useCallback(
    (g: Grade) =>
      g.academicYear ||
      storedYearIndex.grades[makeGradeYearKey(g)] ||
      studentYearById.get(g.studentId) ||
      schoolBaselineYearMap.get(g.schoolId || 's1') ||
      '2023/2024',
    [storedYearIndex, studentYearById, schoolBaselineYearMap]
  );

  const resolvePaymentYear = useCallback(
    (p: Payment) =>
      p.academicYear ||
      storedYearIndex.payments[p.id] ||
      studentYearById.get(p.studentId) ||
      schoolBaselineYearMap.get(p.schoolId || 's1') ||
      '2023/2024',
    [storedYearIndex, studentYearById, schoolBaselineYearMap]
  );

  const resolveExpenseYear = useCallback(
    (e: Expense) =>
      e.academicYear ||
      storedYearIndex.expenses[e.id] ||
      schoolBaselineYearMap.get(e.schoolId || 's1') ||
      '2023/2024',
    [storedYearIndex, schoolBaselineYearMap]
  );

  const resolveAbsenceYear = useCallback(
    (a: AbsenceRecord) =>
      a.academicYear ||
      storedYearIndex.absences[a.id] ||
      studentYearById.get(a.studentId) ||
      (a.classId ? classYearById.get(a.classId) : undefined) ||
      schoolBaselineYearMap.get(a.schoolId || 's1') ||
      '2023/2024',
    [storedYearIndex, studentYearById, classYearById, schoolBaselineYearMap]
  );

  const handleSelectAcademicYear = useCallback(
    (year: string) => {
      setSelectedAcademicYearBySchool((prev) => {
        const next = { ...prev, [activeSchoolKey]: year };
        try {
          localStorage.setItem('edugest_selected_academic_year_by_school', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      setSchoolSettings((prev) => ({ ...prev, anoLectivo: year }));
      showToast(`Ano lectivo alterado para ${year}`, 'info');
    },
    [activeSchoolKey]
  );

  const handleCreateAcademicYear = useCallback(
    (newYear: string, activateImmediately: boolean) => {
      const targetSchool = currentSchool || schools[0];
      if (!targetSchool) return;
      const trimmed = newYear.trim();
      if (!trimmed) return;

      const existing = getSchoolAcademicYears(targetSchool, classes, students, activeAcademicYear);
      if (existing.some((y) => y.year === trimmed)) {
        if (activateImmediately) handleSelectAcademicYear(trimmed);
        showToast(`O ano lectivo ${trimmed} já existe nesta escola.`, 'info');
        return;
      }

      const baseline = getSchoolBaselineYear(targetSchool, targetSchool.anoLectivo || activeAcademicYear);
      const nowIso = new Date().toISOString();

      // Tag any untagged school items into baseline year before introducing a new year
      setClasses((prev) =>
        prev.map((c) => ((c.schoolId || 's1') === targetSchool.id && !c.academicYear ? { ...c, academicYear: baseline } : c))
      );
      setStudents((prev) =>
        prev.map((s) => ((s.schoolId || 's1') === targetSchool.id && !s.academicYear ? { ...s, academicYear: baseline } : s))
      );

      const newStatus: AcademicYearRecord['status'] = activateImmediately ? 'Activo' : 'Planeado';
      const nextRecords: AcademicYearRecord[] = [
        ...existing.map((y) =>
          activateImmediately && y.status === 'Activo' ? { ...y, status: 'Planeado' as const } : y
        ),
        {
          id: `${targetSchool.id}::${trimmed}`,
          schoolId: targetSchool.id,
          year: trimmed,
          status: newStatus,
          createdAt: nowIso,
        },
      ].sort((a, b) => b.year.localeCompare(a.year));

      const updatedSchool: School = {
        ...targetSchool,
        anoLectivo: activateImmediately ? trimmed : targetSchool.anoLectivo,
        academicYears: nextRecords,
      };
      const updatedSchools = schools.map((s) => (s.id === targetSchool.id ? updatedSchool : s));
      setSchools(updatedSchools);
      safeLocalStorageSetItem('edugest_schools', JSON.stringify(updatedSchools));
      queueSyncAction('ACTUALIZAR_ESCOLA', `Criação do ano lectivo ${trimmed} em "${targetSchool.name}"`, updatedSchool);

      if (activateImmediately) {
        handleSelectAcademicYear(trimmed);
      }
      showToast(`Ano lectivo ${trimmed} criado com sucesso!`, 'success');
    },
    [currentSchool, schools, classes, students, activeAcademicYear, handleSelectAcademicYear]
  );

  const handleConfirmYearRollover = useCallback(
    (preview: YearRolloverPreview) => {
      const targetSchool = schools.find((s) => s.id === preview.schoolId) || currentSchool || schools[0];
      if (!targetSchool) return;

      const allExistingStudentIds = new Set(students.map((s) => s.id));
      const { createdClasses, createdStudents, closingStudentUpdatesById, updatedAcademicYears } = executeYearRollover({
        preview,
        school: targetSchool,
        closedByName: currentUser?.name || 'Administrador',
        allExistingStudentIds,
      });

      const closingYr = preview.closingYear;

      // 1. Freeze/stamp closing year records so they never mix with the new academic year
      setClasses((prev) => {
        const stamped = prev.map((c) => {
          if ((c.schoolId || 's1') === targetSchool.id && !c.academicYear && resolveClassYear(c) === closingYr) {
            return { ...c, academicYear: closingYr };
          }
          return c;
        });
        return [...stamped, ...createdClasses];
      });

      setStudents((prev) => {
        const updated = prev.map((s) => {
          const closingUpdate = closingStudentUpdatesById.get(s.id);
          if (closingUpdate) return closingUpdate;
          if ((s.schoolId || 's1') === targetSchool.id && !s.academicYear && resolveStudentYear(s) === closingYr) {
            return { ...s, academicYear: closingYr };
          }
          return s;
        });
        return [...updated, ...createdStudents];
      });

      setGrades((prev) =>
        prev.map((g) =>
          (g.schoolId || 's1') === targetSchool.id && !g.academicYear && resolveGradeYear(g) === closingYr
            ? { ...g, academicYear: closingYr }
            : g
        )
      );
      setPayments((prev) =>
        prev.map((p) =>
          (p.schoolId || 's1') === targetSchool.id && !p.academicYear && resolvePaymentYear(p) === closingYr
            ? { ...p, academicYear: closingYr }
            : p
        )
      );
      setExpenses((prev) =>
        prev.map((e) =>
          (e.schoolId || 's1') === targetSchool.id && !e.academicYear && resolveExpenseYear(e) === closingYr
            ? { ...e, academicYear: closingYr }
            : e
        )
      );
      setAbsences((prev) =>
        prev.map((a) =>
          (a.schoolId || 's1') === targetSchool.id && !a.academicYear && resolveAbsenceYear(a) === closingYr
            ? { ...a, academicYear: closingYr }
            : a
        )
      );

      // Persist year mapping index so Supabase pulls preserve exact year separation
      registerAcademicYearEntities({
        classes: [
          ...Array.from(classes.filter((c) => (c.schoolId || 's1') === targetSchool.id && resolveClassYear(c) === closingYr)).map((c) => ({
            id: c.id,
            academicYear: closingYr,
          })),
          ...createdClasses,
        ],
        students: [
          ...Array.from(closingStudentUpdatesById.values()),
          ...createdStudents,
        ],
      });

      const updatedSchool: School = {
        ...targetSchool,
        anoLectivo: preview.targetNextYear,
        academicYears: updatedAcademicYears,
      };
      const updatedSchools = schools.map((s) => (s.id === targetSchool.id ? updatedSchool : s));
      setSchools(updatedSchools);
      safeLocalStorageSetItem('edugest_schools', JSON.stringify(updatedSchools));

      // Switch active year to the newly opened year
      setSelectedAcademicYearBySchool((prev) => {
        const next = { ...prev, [targetSchool.id]: preview.targetNextYear };
        try {
          localStorage.setItem('edugest_selected_academic_year_by_school', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      setSchoolSettings((prev) => ({ ...prev, anoLectivo: preview.targetNextYear }));

      // Sync changes to Supabase
      queueSyncAction('ACTUALIZAR_ESCOLA', `Encerramento de ${closingYr} e abertura de ${preview.targetNextYear}`, updatedSchool);
      createdClasses.forEach((cls) => {
        queueSyncAction('CRIAR_TURMA', `Turma "${cls.name}" criada na transição para ${preview.targetNextYear}`, cls);
      });
      if (createdStudents.length > 0) {
        queueSyncAction(
          'IMPORTAR_ALUNOS',
          `Transição de ${createdStudents.length} aluno(s) para ${preview.targetNextYear}`,
          createdStudents
        );
      }

      logAuditEvent(
        'Encerrar Ano Lectivo',
        `Encerrou ${closingYr} e iniciou ${preview.targetNextYear}: ${preview.counts.approvedCount} aprovados (subiram de classe), ${preview.counts.failedCount} reprovados (mesma classe), ${preview.counts.graduatedCount} concluintes.`
      );
      showToast(
        `Ano lectivo ${closingYr} encerrado! ${preview.counts.approvedCount} aprovados transitaram para a classe posterior e ${preview.counts.failedCount} reprovados permanecem nas mesmas classes em ${preview.targetNextYear}.`,
        'success'
      );
    },
    [
      schools,
      currentSchool,
      students,
      classes,
      currentUser,
      resolveClassYear,
      resolveStudentYear,
      resolveGradeYear,
      resolvePaymentYear,
      resolveExpenseYear,
      resolveAbsenceYear,
    ]
  );

  // Acesso 100% ilimitado sem qualquer restrição de licença ou assinatura para todos os utilizadores
  const hasActiveSubscription = true;
  const showSubscriptionAlert = false;

  // Sync schoolSettings with the active school & active academic year when either changes
  useEffect(() => {
    if (currentSchool) {
      setSchoolSettings(prev => ({
        ...prev,
        republica: currentSchool.republica || 'República de Angola',
        governoProvincia: currentSchool.governoProvincia || 'Governo da Província do Cuanza-Sul',
        administracaoMunicipal: currentSchool.administracaoMunicipal || 'Administração Municipal',
        direccaoMunicipal: currentSchool.direccaoMunicipal || 'Direcção Municipal da Educação',
        nomeEscola: currentSchool.name,
        anoLectivo: activeAcademicYear || currentSchool.anoLectivo || '2023/2024',
        directorName: currentSchool.directorName || '',
        subdirectorName: currentSchool.subdirectorName || '',
        logoBase64: currentSchool.logoBase64 || prev.logoBase64
      }));
    }
  }, [currentSchool, activeAcademicYear]);

  const isSingleSchool = schools.length <= 1;

  // 1. Alunos: Isolados por Escola e Ano Lectivo Activo
  const filteredStudents = useMemo(() => {
    const yearFiltered = students.filter(s => resolveStudentYear(s) === activeAcademicYear);
    if (currentUser?.role === 'Professor') {
      const assigned = currentUser.assignedClassIds || [];
      if (assigned.length === 0) return [];
      return yearFiltered.filter(s => s.classId && assigned.includes(s.classId));
    }
    if (currentUser?.role !== 'Super-Administrador') {
      const targetSchool = currentUser?.schoolId || currentSchoolId;
      return yearFiltered.filter(s => (s.schoolId || 's1') === targetSchool);
    }
    if (!currentSchoolId || currentSchoolId === 'all') {
      return yearFiltered;
    }
    return yearFiltered.filter(s => (s.schoolId || 's1') === currentSchoolId);
  }, [students, currentSchoolId, currentUser, resolveStudentYear, activeAcademicYear]);

  // 2. Turmas: Isoladas por Escola e Ano Lectivo Activo
  const filteredClasses = useMemo(() => {
    const yearFiltered = classes.filter(c => resolveClassYear(c) === activeAcademicYear);
    if (currentUser?.role === 'Professor') {
      const assigned = currentUser.assignedClassIds || [];
      if (assigned.length === 0) return [];
      return yearFiltered.filter(c => assigned.includes(c.id));
    }
    if (currentUser?.role !== 'Super-Administrador') {
      const targetSchool = currentUser?.schoolId || currentSchoolId;
      return yearFiltered.filter(c => (c.schoolId || 's1') === targetSchool);
    }
    if (!currentSchoolId || currentSchoolId === 'all') {
      return yearFiltered;
    }
    return yearFiltered.filter(c => (c.schoolId || 's1') === currentSchoolId);
  }, [classes, currentSchoolId, currentUser, resolveClassYear, activeAcademicYear]);

  // 3. Professores: Administradores só vêem da sua escola; Professor vê a si próprio
  const filteredTeachers = useMemo(() => {
    if (currentUser?.role === 'Professor') {
      return teachers.filter(t => t.id === currentUser.id || t.name.toLowerCase() === currentUser.name.toLowerCase());
    }
    if (currentUser?.role !== 'Super-Administrador') {
      const targetSchool = currentUser?.schoolId || currentSchoolId;
      return teachers.filter(t => (t.schoolId || 's1') === targetSchool);
    }
    if (!currentSchoolId || currentSchoolId === 'all') return teachers;
    return teachers.filter(t => (t.schoolId || 's1') === currentSchoolId);
  }, [teachers, currentSchoolId, currentUser]);

  // 4. Pagamentos: Isolados por Escola e Ano Lectivo Activo
  const filteredPayments = useMemo(() => {
    if (currentUser?.role === 'Professor') return [];
    const yearFiltered = payments.filter(p => resolvePaymentYear(p) === activeAcademicYear);
    if (currentUser?.role !== 'Super-Administrador') {
      const targetSchool = currentUser?.schoolId || currentSchoolId;
      return yearFiltered.filter(p => (p.schoolId || 's1') === targetSchool);
    }
    if (!currentSchoolId || currentSchoolId === 'all') return yearFiltered;
    return yearFiltered.filter(p => (p.schoolId || 's1') === currentSchoolId);
  }, [payments, currentSchoolId, currentUser, resolvePaymentYear, activeAcademicYear]);

  // 5. Despesas: Isoladas por Escola e Ano Lectivo Activo
  const filteredExpenses = useMemo(() => {
    if (currentUser?.role === 'Professor') return [];
    const yearFiltered = expenses.filter(e => resolveExpenseYear(e) === activeAcademicYear);
    if (currentUser?.role !== 'Super-Administrador') {
      const targetSchool = currentUser?.schoolId || currentSchoolId;
      return yearFiltered.filter(e => (e.schoolId || 's1') === targetSchool);
    }
    if (!currentSchoolId || currentSchoolId === 'all') return yearFiltered;
    return yearFiltered.filter(e => (e.schoolId || 's1') === currentSchoolId);
  }, [expenses, currentSchoolId, currentUser, resolveExpenseYear, activeAcademicYear]);

  // 6. Notas: Isoladas por Escola e Ano Lectivo Activo
  const filteredGrades = useMemo(() => {
    const yearFiltered = grades.filter(g => resolveGradeYear(g) === activeAcademicYear);
    if (currentUser?.role === 'Professor') {
      const assigned = currentUser.assignedClassIds || [];
      if (assigned.length === 0) return [];
      const assignedStudentIds = new Set(
        filteredStudents.filter(s => s.classId && assigned.includes(s.classId)).map(s => s.id)
      );
      return yearFiltered.filter(g => assignedStudentIds.has(g.studentId));
    }
    if (currentUser?.role !== 'Super-Administrador') {
      const targetSchool = currentUser?.schoolId || currentSchoolId;
      return yearFiltered.filter(g => (g.schoolId || 's1') === targetSchool);
    }
    if (!currentSchoolId || currentSchoolId === 'all') return yearFiltered;
    return yearFiltered.filter(g => (g.schoolId || 's1') === currentSchoolId);
  }, [grades, filteredStudents, currentSchoolId, currentUser, resolveGradeYear, activeAcademicYear]);

  // 6.1. Faltas Diárias: Professor vê turmas atribuídas; Administrador vê toda a escola (somente leitura)
  useEffect(() => {
    let active = true;
    fetchAbsencesFromSupabase(currentSchoolId).then((cloudAbsences) => {
      if (!active || !cloudAbsences || cloudAbsences.length === 0) return;
      setAbsences((prev) => {
        const yearIdx = loadAcademicYearIndex();
        const map = new Map<string, AbsenceRecord>();
        prev.forEach((a) => map.set(a.id, a));
        cloudAbsences.forEach((ca) => {
          const existing = map.get(ca.id);
          const preservedYear = ca.academicYear || yearIdx.absences[ca.id] || existing?.academicYear;
          if (!existing) {
            map.set(ca.id, { ...ca, academicYear: preservedYear });
          } else {
            const cTime = ca.updatedAt || ca.createdAt || '';
            const lTime = existing.updatedAt || existing.createdAt || '';
            if (cTime >= lTime) map.set(ca.id, { ...ca, academicYear: preservedYear });
          }
        });
        const merged = Array.from(map.values());
        try {
          localStorage.setItem('edugest_absences', JSON.stringify(merged));
        } catch {
          // ignore storage quota
        }
        return merged;
      });
    });
    return () => {
      active = false;
    };
  }, [currentSchoolId]);

  const filteredAbsences = useMemo(() => {
    const yearFiltered = absences.filter((a) => resolveAbsenceYear(a) === activeAcademicYear);
    if (currentUser?.role === 'Professor') {
      const assigned = new Set<string>(currentUser.assignedClassIds || []);
      (currentUser.assignments || []).forEach((a) => assigned.add(a.classId));
      if (assigned.size === 0) return [];
      return yearFiltered.filter((a) => assigned.has(a.classId));
    }
    if (currentUser?.role !== 'Super-Administrador') {
      const targetSchool = currentUser?.schoolId || currentSchoolId;
      return yearFiltered.filter((a) => (a.schoolId || 's1') === targetSchool);
    }
    if (!currentSchoolId || currentSchoolId === 'all') return yearFiltered;
    return yearFiltered.filter((a) => (a.schoolId || 's1') === currentSchoolId);
  }, [absences, currentSchoolId, currentUser, resolveAbsenceYear, activeAcademicYear]);

  // 7. Modelos: da escola do utilizador
  const filteredTemplates = useMemo(() => {
    if (currentUser?.role !== 'Super-Administrador') {
      const targetSchool = currentUser?.schoolId || currentSchoolId;
      return templates.filter(t => (t.schoolId || 's1') === targetSchool);
    }
    if (!currentSchoolId || currentSchoolId === 'all') return templates;
    return templates.filter(t => (t.schoolId || 's1') === currentSchoolId);
  }, [templates, currentSchoolId, currentUser]);
  const filteredUsers = useMemo(() => 
    users.filter(u => 
      currentUser?.role === 'Super-Administrador'
        ? (!currentSchoolId || currentSchoolId === 'all' || u.schoolId === currentSchoolId || u.role === 'Super-Administrador')
        : (u.schoolId === currentUser?.schoolId)
    ),
    [users, currentSchoolId, currentUser]
  );

  async function exportClassStudentListPDF(cls: Class, paperSize: 'A4' | 'A3' | 'A5' = 'A4') {
    const classStudents = students
      .filter(s => s.classId === cls.id)
      .sort((a, b) => a.name.localeCompare(b.name));

    const doc = new jsPDF('p', 'mm', paperSize.toLowerCase());
    const insignia = await loadAngolaInsignia(schoolSettings?.logoBase64);
    
    const paperWidth = paperSize === 'A3' ? 297 : paperSize === 'A5' ? 148 : 210;
    const centerX = paperWidth / 2;
    const margin = paperSize === 'A5' ? 10 : 15;

    const drawWrappedCenteredSchool = (startYPos: number, fontSize: number, lineHeight: number) => {
      doc.setFontSize(fontSize);
      doc.setFont('helvetica', 'bold');
      const lines = doc.splitTextToSize((schoolSettings.nomeEscola || 'Sistema de Gestão Escolar').toUpperCase(), paperWidth - margin * 2) as string[];
      let curY = startYPos;
      lines.forEach((line, idx) => {
        doc.text(line, centerX, curY, { align: 'center' });
        if (idx < lines.length - 1) curY += lineHeight;
      });
      return curY;
    };
    
    let startY = 56;
    
    if (insignia) {
      if (paperSize === 'A3') {
        doc.addImage(insignia, getImageFormat(insignia), centerX - 12.5, 10, 25, 25);
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text(schoolSettings.republica || 'REPÚBLICA DE ANGOLA', centerX, 38, { align: 'center' });
        const afterSchoolY = drawWrappedCenteredSchool(44, 11, 5);
        doc.setFontSize(16);
        doc.text('LISTA NOMINAL DE ALUNOS', centerX, afterSchoolY + 8, { align: 'center' });
        
        doc.setFontSize(10.5);
        doc.setFont('helvetica', 'bold');
        doc.text(`Turma: ${cls.name}   |   Classe: ${cls.level}   |   Ano Lectivo: ${schoolSettings.anoLectivo}   |   Sala: ${cls.room || 'N/A'}   |   Total Matriculados: ${classStudents.length} Alunos`, centerX, afterSchoolY + 16, { align: 'center' });
        
        startY = afterSchoolY + 21;
      } else if (paperSize === 'A5') {
        doc.addImage(insignia, getImageFormat(insignia), centerX - 7, 8, 14, 14);
        doc.setFontSize(8.5);
        doc.setFont('helvetica', 'bold');
        doc.text(schoolSettings.republica || 'REPÚBLICA DE ANGOLA', centerX, 25, { align: 'center' });
        const afterSchoolY = drawWrappedCenteredSchool(29, 7, 3.4);
        doc.setFontSize(9.5);
        doc.text('LISTA NOMINAL DE ALUNOS', centerX, afterSchoolY + 5, { align: 'center' });
        
        doc.setFontSize(7);
        doc.setFont('helvetica', 'bold');
        doc.text(`Turma: ${cls.name} | Classe: ${cls.level} | Total: ${classStudents.length} Alunos`, centerX, afterSchoolY + 11, { align: 'center' });
        
        startY = afterSchoolY + 15;
      } else {
        // A4
        doc.addImage(insignia, getImageFormat(insignia), centerX - 10, 10, 20, 20);
        doc.setFontSize(11);
        doc.setFont('helvetica', 'bold');
        doc.text(schoolSettings.republica || 'REPÚBLICA DE ANGOLA', centerX, 33, { align: 'center' });
        const afterSchoolY = drawWrappedCenteredSchool(38, 9, 4.2);
        doc.setFontSize(12);
        doc.text('LISTA NOMINAL DE ALUNOS', centerX, afterSchoolY + 7, { align: 'center' });
        
        doc.setFontSize(8.5);
        doc.setFont('helvetica', 'bold');
        doc.text(`Turma: ${cls.name}   |   Classe: ${cls.level}   |   Ano Lectivo: ${schoolSettings.anoLectivo}   |   Sala: ${cls.room || 'N/A'}   |   Total Matriculados: ${classStudents.length} Alunos`, centerX, afterSchoolY + 13, { align: 'center' });
        
        startY = afterSchoolY + 17;
      }
    } else {
      if (paperSize === 'A3') {
        doc.setFontSize(13);
        doc.setFont('helvetica', 'bold');
        doc.text(schoolSettings.republica || 'REPÚBLICA DE ANGOLA', centerX, 14, { align: 'center' });
        const afterSchoolY = drawWrappedCenteredSchool(20, 11, 5);
        doc.setFontSize(16);
        doc.text('LISTA NOMINAL DE ALUNOS', centerX, afterSchoolY + 8, { align: 'center' });
        
        doc.setFontSize(10.5);
        doc.setFont('helvetica', 'bold');
        doc.text(`Turma: ${cls.name}   |   Classe: ${cls.level}   |   Ano Lectivo: ${schoolSettings.anoLectivo}   |   Sala: ${cls.room || 'N/A'}   |   Total Matriculados: ${classStudents.length} Alunos`, centerX, afterSchoolY + 16, { align: 'center' });
        
        startY = afterSchoolY + 21;
      } else if (paperSize === 'A5') {
        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.text(schoolSettings.republica || 'REPÚBLICA DE ANGOLA', centerX, 10, { align: 'center' });
        const afterSchoolY = drawWrappedCenteredSchool(14, 7, 3.4);
        doc.setFontSize(10);
        doc.text('LISTA NOMINAL DE ALUNOS', centerX, afterSchoolY + 5, { align: 'center' });
        
        doc.setFontSize(7);
        doc.setFont('helvetica', 'bold');
        doc.text(`Turma: ${cls.name} | Classe: ${cls.level} | Total: ${classStudents.length} Alunos`, centerX, afterSchoolY + 11, { align: 'center' });
        
        startY = afterSchoolY + 15;
      } else {
        // A4
        doc.setFontSize(10);
        doc.setFont('helvetica', 'bold');
        doc.text(schoolSettings.republica || 'REPÚBLICA DE ANGOLA', centerX, 13, { align: 'center' });
        const afterSchoolY = drawWrappedCenteredSchool(18, 9, 4.2);
        doc.setFontSize(12);
        doc.text('LISTA NOMINAL DE ALUNOS', centerX, afterSchoolY + 7, { align: 'center' });
        
        doc.setFontSize(8.5);
        doc.setFont('helvetica', 'bold');
        doc.text(`Turma: ${cls.name}   |   Classe: ${cls.level}   |   Ano Lectivo: ${schoolSettings.anoLectivo}   |   Sala: ${cls.room || 'N/A'}   |   Total Matriculados: ${classStudents.length} Alunos`, centerX, afterSchoolY + 13, { align: 'center' });
        
        startY = afterSchoolY + 17;
      }
    }

    const tableHeaders = [['Nº', 'Nome Completo', 'Documento BI', 'Gênero', 'Estado']];
    
    // Include all registered students without any limit or artificial padding
    const tableData = classStudents.map((student, index) => [
      index + 1,
      student.name,
      student.bi || '-',
      student.gender || '-',
      student.enrollmentStatus || 'Matriculado'
    ]);

    let headSize = 8.5;
    let bodySize = 8.5;
    let cellPadding = 1.5;
    let columnStyles = {};

    if (paperSize === 'A3') {
      headSize = 12;
      bodySize = 11;
      cellPadding = 3;
      columnStyles = {
        0: { cellWidth: 20 },
        2: { cellWidth: 50 },
        3: { cellWidth: 20 },
        4: { cellWidth: 40 }
      };
    } else if (paperSize === 'A5') {
      headSize = 6.5;
      bodySize = 6.5;
      cellPadding = 1;
      columnStyles = {
        0: { cellWidth: 10 },
        2: { cellWidth: 22 },
        3: { cellWidth: 12 },
        4: { cellWidth: 18 }
      };
    } else {
      // A4
      headSize = 8.5;
      bodySize = 8.5;
      cellPadding = 1.5;
      columnStyles = {
        0: { cellWidth: 12 },
        2: { cellWidth: 35 },
        3: { cellWidth: 15 },
        4: { cellWidth: 25 }
      };
    }

    autoTable(doc, {
      startY: startY,
      head: tableHeaders,
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [15, 23, 42], fontSize: headSize, fontStyle: 'bold', halign: 'center' },
      styles: { fontSize: bodySize, cellPadding: cellPadding },
      columnStyles: columnStyles,
      margin: { left: margin, right: margin }
    });

    // Add space for signatures and date
    const finalY = (doc as any).lastAutoTable?.finalY || (startY + 150);
    const pageHeight = paperSize === 'A3' ? 420 : paperSize === 'A5' ? 210 : 297;
    
    let sigY = finalY + 10;
    const requiredHeight = paperSize === 'A3' ? 50 : paperSize === 'A5' ? 28 : 40;
    
    if (sigY + requiredHeight > pageHeight - margin) {
      doc.addPage();
      sigY = margin + (paperSize === 'A5' ? 8 : 15);
    }
    
    // Date line
    doc.setFont('helvetica', 'bold');
    const dateFontSize = paperSize === 'A3' ? 11 : paperSize === 'A5' ? 7 : 9;
    doc.setFontSize(dateFontSize);
    const dateText = "Em _________________________, aos _____ de _________________ de 20____";
    doc.text(dateText, paperWidth - margin, sigY, { align: 'right' });
    
    // Signatures columns
    const colWidth = (paperWidth - (margin * 2)) / 3;
    const sigLabelY = sigY + (paperSize === 'A3' ? 12 : paperSize === 'A5' ? 8 : 10);
    const lineY = sigLabelY + (paperSize === 'A3' ? 18 : paperSize === 'A5' ? 10 : 14);
    const nameOffset = paperSize === 'A3' ? 5 : paperSize === 'A5' ? 3.5 : 4.5;
    const descOffset = paperSize === 'A3' ? 4.5 : paperSize === 'A5' ? 3 : 4;
    
    const sigLabelFontSize = paperSize === 'A3' ? 11 : paperSize === 'A5' ? 7 : 9;
    const sigNameFontSize = paperSize === 'A3' ? 10 : paperSize === 'A5' ? 6.5 : 8;
    const sigDescFontSize = paperSize === 'A3' ? 9 : paperSize === 'A5' ? 5.5 : 7.5;
    
    const sigs = [
      { label: "O Professor", name: '', desc: "(Assinatura legível)" },
      { label: "O Subdirector Pedagógico", name: schoolSettings.subdirectorName || '', desc: "(Assinatura legível)" },
      { label: "O Director da Escola", name: schoolSettings.directorName || '', desc: "(Assinatura legível)" }
    ];
    
    sigs.forEach((sig, index) => {
      const colCenterX = margin + (index * colWidth) + (colWidth / 2);
      
      // Label
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(sigLabelFontSize);
      doc.setTextColor(15, 23, 42);
      doc.text(sig.label, colCenterX, sigLabelY, { align: 'center' });
      
      // Line
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(sigLabelFontSize);
      const lineText = paperSize === 'A3' ? "________________________________" : paperSize === 'A5' ? "____________________" : "__________________________";
      doc.text(lineText, colCenterX, lineY, { align: 'center' });
      
      // Name below line
      let descY = lineY + nameOffset;
      if (sig.name) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(sigNameFontSize);
        doc.setTextColor(15, 23, 42);
        doc.text(sig.name.toUpperCase(), colCenterX, lineY + nameOffset, { align: 'center' });
        descY = lineY + nameOffset + descOffset;
      }

      // Description
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(sigDescFontSize);
      doc.setTextColor(100, 116, 139);
      doc.text(sig.desc, colCenterX, descY, { align: 'center' });
    });

    // Add page numbers and total count to all pages
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(paperSize === 'A3' ? 9 : paperSize === 'A5' ? 6.5 : 7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(`Total de Alunos Matriculados: ${classStudents.length}   |   Página ${i} de ${totalPages}   |   ${schoolSettings.nomeEscola || 'EduGest Angola'}`, paperWidth / 2, pageHeight - (paperSize === 'A5' ? 4 : 6), { align: "center" });
    }

    doc.save(`Lista_Alunos_${cls.name.replace(/ /g, '_')}_${paperSize}.pdf`);
  }

  const handleLogin = (user: { email: string, name: string, role: string, schoolId?: string }) => {
    const savedUsers = JSON.parse(localStorage.getItem('edugest_users') || '[]');
    setUsers(savedUsers);
    
    const fullUser = savedUsers.find((u: any) => u.email === user.email);
    if (!fullUser) return;
    
    setIsAuthenticated(true);
    setCurrentUser(fullUser);
    authService.login(fullUser);
    logAuditEvent('Login', 'Iniciou sessão com sucesso', fullUser);
    
    // Check if new school settings were registered
    const newSettings = localStorage.getItem('edugest_school_settings');
    if (newSettings) {
      setSchoolSettings(JSON.parse(newSettings));
    }

    // Direct Sync with Backend on login!
    triggerSilentSupabasePull();
  };

  const [isAddingStudent, setIsAddingStudent] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);

  const [portalTeacher, setPortalTeacher] = useState<Teacher | null>(null);

  const handleSaveAbsence = useCallback((record: AbsenceRecord) => {
    const isTeacher = Boolean(portalTeacher) || currentUser?.role === 'Professor';
    if (!isTeacher) {
      showToast('Acesso de leitura: apenas professores podem registar ou justificar faltas.', 'error');
      return;
    }
    if (portalTeacher) {
      const allowed = new Set(portalTeacher.assignments.map((a) => a.classId));
      if (!allowed.has(record.classId)) {
        showToast('Sem permissão para registar faltas nesta turma.', 'error');
        return;
      }
    } else if (currentUser?.role === 'Professor') {
      const allowed = new Set<string>(currentUser.assignedClassIds || []);
      (currentUser.assignments || []).forEach((a) => allowed.add(a.classId));
      if (allowed.size > 0 && !allowed.has(record.classId)) {
        showToast('Sem permissão para registar faltas nesta turma.', 'error');
        return;
      }
    }

    const targetSchoolId =
      record.schoolId ||
      portalTeacher?.schoolId ||
      (currentSchoolId !== 'all' ? currentSchoolId : undefined) ||
      currentUser?.schoolId ||
      schools[0]?.id ||
      's1';
    const normalized: AbsenceRecord = {
      ...record,
      schoolId: targetSchoolId,
      academicYear: record.academicYear || activeAcademicYear,
    };
    registerAcademicYearEntities({ absences: [normalized] });

    const prevExisting = absences.find((item) => item.id === normalized.id);
    const actionLabel = prevExisting
      ? prevExisting.status !== normalized.status
        ? normalized.status === 'Justificada'
          ? 'Justificar Falta'
          : 'Reverter Justificação de Falta'
        : 'Actualizar Falta'
      : 'Registar Falta';

    setAbsences((prev) => {
      const exists = prev.some((item) => item.id === normalized.id);
      const next = exists
        ? prev.map((item) => (item.id === normalized.id ? normalized : item))
        : [normalized, ...prev];
      try {
        localStorage.setItem('edugest_absences', JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });

    upsertAbsenceToSupabase(normalized);
    const stName = students.find((s) => s.id === normalized.studentId)?.name || normalized.studentId;
    logAuditEvent(
      actionLabel,
      `${stName} · ${normalized.date} · ${normalized.subject} (${normalized.lessonsCount} tempo(s), ${normalized.status})`
    );
  }, [portalTeacher, currentUser, currentSchoolId, schools, students, absences]);

  const handleDeleteAbsence = useCallback((id: string) => {
    const isTeacher = Boolean(portalTeacher) || currentUser?.role === 'Professor';
    if (!isTeacher) {
      showToast('Acesso de leitura: apenas professores podem apagar faltas.', 'error');
      return;
    }

    const target = absences.find((a) => a.id === id);
    if (!target) return;

    if (portalTeacher) {
      const allowed = new Set(portalTeacher.assignments.map((a) => a.classId));
      if (!allowed.has(target.classId)) {
        showToast('Sem permissão para apagar faltas desta turma.', 'error');
        return;
      }
    } else if (currentUser?.role === 'Professor') {
      const allowed = new Set<string>(currentUser.assignedClassIds || []);
      (currentUser.assignments || []).forEach((a) => allowed.add(a.classId));
      if (allowed.size > 0 && !allowed.has(target.classId)) {
        showToast('Sem permissão para apagar faltas desta turma.', 'error');
        return;
      }
    }

    setAbsences((prev) => {
      const next = prev.filter((item) => item.id !== id);
      try {
        localStorage.setItem('edugest_absences', JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });

    deleteAbsenceFromSupabase(id);
    const stName = students.find((s) => s.id === target.studentId)?.name || target.studentId;
    logAuditEvent('Apagar Falta', `Removeu falta de ${stName} (${target.date} · ${target.subject})`);
    showToast('Falta apagada com sucesso.', 'info');
  }, [portalTeacher, currentUser, absences, students]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    const portal = params.get('portal');
    if (portal === 'teacher' && token && teachers.length > 0) {
      const teacher = teachers.find(t => t.portalToken === token);
      if (teacher) {
        setPortalTeacher(teacher);
      }
    }
  }, [teachers]);

  // Save each slice independently and debounced to avoid blocking UI thread on unrelated updates
  useEffect(() => {
    const t = setTimeout(() => safeLocalStorageSetItem('edugest_students', JSON.stringify(students)), 200);
    return () => clearTimeout(t);
  }, [students]);
  useEffect(() => {
    const t = setTimeout(() => safeLocalStorageSetItem('edugest_classes', JSON.stringify(classes)), 200);
    return () => clearTimeout(t);
  }, [classes]);
  useEffect(() => {
    const t = setTimeout(() => safeLocalStorageSetItem('edugest_teachers', JSON.stringify(teachers)), 200);
    return () => clearTimeout(t);
  }, [teachers]);
  useEffect(() => {
    const t = setTimeout(() => safeLocalStorageSetItem('edugest_payments', JSON.stringify(payments)), 200);
    return () => clearTimeout(t);
  }, [payments]);
  useEffect(() => {
    const t = setTimeout(() => safeLocalStorageSetItem('edugest_expenses', JSON.stringify(expenses)), 200);
    return () => clearTimeout(t);
  }, [expenses]);
  useEffect(() => {
    if (!gradesHydratedRef.current) return;
    const t = setTimeout(() => saveGradesToStorage(grades), 250);
    return () => clearTimeout(t);
  }, [grades]);
  useEffect(() => {
    const t = setTimeout(() => safeLocalStorageSetItem('edugest_users', JSON.stringify(users)), 200);
    return () => clearTimeout(t);
  }, [users]);
  useEffect(() => {
    const t = setTimeout(() => safeLocalStorageSetItem('edugest_templates', JSON.stringify(templates)), 200);
    return () => clearTimeout(t);
  }, [templates]);
  useEffect(() => {
    const t = setTimeout(() => safeLocalStorageSetItem('edugest_view_configs', JSON.stringify(viewConfigs)), 200);
    return () => clearTimeout(t);
  }, [viewConfigs]);
  useEffect(() => {
    const t = setTimeout(() => safeLocalStorageSetItem('edugest_school_settings', JSON.stringify(schoolSettings)), 200);
    return () => clearTimeout(t);
  }, [schoolSettings]);
  useEffect(() => {
    const t = setTimeout(() => safeLocalStorageSetItem('edugest_schools', JSON.stringify(schools)), 200);
    return () => clearTimeout(t);
  }, [schools]);
  useEffect(() => {
    const t = setTimeout(() => safeLocalStorageSetItem('edugest_announcements', JSON.stringify(announcements)), 200);
    return () => clearTimeout(t);
  }, [announcements]);
  useEffect(() => {
    if (selectedSchoolId) {
      safeLocalStorageSetItem('edugest_selected_school_id', selectedSchoolId);
    }
  }, [selectedSchoolId]);

  const onUpdateStudents = (newStudents: Student[]) => {
    const invalid = newStudents.some(s => s.schoolId && !authService.canAccessSchool(s.schoolId));
    if (invalid) {
      showToast('Erro de Permissão: Não tem autorização para modificar alunos fora da sua escola.', 'error');
      return;
    }
    setStudents(newStudents);
    showToast('Lista de alunos actualizada');
  };
  const onUpdateTeachers = (newTeachers: Teacher[]) => {
    const invalid = newTeachers.some(t => t.schoolId && !authService.canAccessSchool(t.schoolId));
    if (invalid) {
      showToast('Erro de Permissão: Não tem autorização para modificar professores fora da sua escola.', 'error');
      return;
    }
    setTeachers(newTeachers);
    showToast('Lista de professores actualizada');
  };
  const onUpdateClasses = (newClasses: Class[]) => {
    const invalid = newClasses.some(c => c.schoolId && !authService.canAccessSchool(c.schoolId));
    if (invalid) {
      showToast('Erro de Permissão: Não tem autorização para modificar turmas fora da sua escola.', 'error');
      return;
    }
    setClasses(newClasses);
    showToast('Lista de turmas actualizada');
  };
  const onUpdateGrades = (newGrades: Grade[]) => {
    const targetSchoolId = (currentSchoolId !== 'all' ? currentSchoolId : undefined) || (currentUser?.schoolId) || (schools[0]?.id || 's1');
    const withSchoolId = newGrades.map(g => ({ 
      ...g, 
      schoolId: g.schoolId || targetSchoolId,
      academicYear: g.academicYear || activeAcademicYear
    }));

    const existingMap = new Map<string, Grade>();
    for (let i = 0; i < grades.length; i++) {
      const g = grades[i];
      existingMap.set(getGradeKey(g), g);
    }

    const changedGrades: Grade[] = [];
    const seenChangeKeys = new Map<string, number>();
    const recordChange = (g: Grade) => {
      const k = getGradeKey(g);
      const idx = seenChangeKeys.get(k);
      if (idx !== undefined) {
        changedGrades[idx] = g;
      } else {
        seenChangeKeys.set(k, changedGrades.length);
        changedGrades.push(g);
      }
    };

    for (let i = 0; i < withSchoolId.length; i++) {
      const g = withSchoolId[i];
      const key = getGradeKey(g);
      const prev = existingMap.get(key);
      if (isMeaningfulGrade(g)) {
        const changed =
          !prev ||
          Number(prev.value) !== Number(g.value) ||
          (prev.notaExame ?? null) !== (g.notaExame ?? null) ||
          (prev.notaRecurso ?? null) !== (g.notaRecurso ?? null) ||
          (prev.schoolId || '') !== (g.schoolId || '') ||
          (prev.academicYear || '') !== (g.academicYear || '');
        if (changed) recordChange(g);
      } else if (prev && isMeaningfulGrade(prev)) {
        // Explicit reset from non-zero to 0: propagate 0 to backend and remove locally.
        recordChange({ ...g, value: 0 });
      }
    }

    gradesHydratedRef.current = true;
    setGrades(prevGrades => {
      const updatedMap = new Map<string, Grade>();
      for (let i = 0; i < prevGrades.length; i++) {
        const g = prevGrades[i];
        if (isMeaningfulGrade(g)) {
          updatedMap.set(getGradeKey(g), g);
        }
      }
      for (let i = 0; i < withSchoolId.length; i++) {
        const g = withSchoolId[i];
        const key = getGradeKey(g);
        if (isMeaningfulGrade(g)) {
          updatedMap.set(key, g);
        } else {
          updatedMap.delete(key);
        }
      }
      return Array.from(updatedMap.values());
    });

    if (changedGrades.length === 0) {
      showToast('Nenhuma alteração de nota para guardar.', 'info');
      return;
    }

    registerAcademicYearEntities({ grades: changedGrades.filter(isMeaningfulGrade) });
    const actuallyOnline = isOnline && !isSimulatedOffline;
    if (!actuallyOnline) {
      queueSyncAction('ACTUALIZAR_NOTAS', 'Actualização de pauta de notas', changedGrades, true);
      return;
    }

    showToast('Notas guardadas! A sincronizar na nuvem...', 'info');
    sendGradesToBackend(changedGrades)
      .then((ok) => {
        if (ok) {
          showToast('Notas enviadas e guardadas com sucesso!', 'success');
          setSyncRetryCount(0);
        } else {
          queueSyncAction('ACTUALIZAR_NOTAS', 'Actualização de pauta de notas', changedGrades, true);
        }
      })
      .catch(err => {
        console.warn('Erro ao enviar notas ao backend:', err);
        queueSyncAction('ACTUALIZAR_NOTAS', 'Actualização de pauta de notas', changedGrades, true);
      });
  };

  const onAddUser = (user: SystemUser) => {
    const targetSchoolId = user.schoolId || currentSchoolId || '';
    if (!authService.canManageSchoolUsers(targetSchoolId)) {
      showToast('Erro de Permissão: Não tem autorização para registar utilizadores nesta escola.', 'error');
      return;
    }
    const newUserObj = { ...user, schoolId: targetSchoolId };
    setUsers(prev => [...prev, newUserObj]);

    // Sincronizar com o corpo docente (teachers) se o utilizador for Professor
    if (user.role === 'Professor') {
      const existingTeacher = teachers.find(t => t.id === user.id || t.name.toLowerCase() === user.name.toLowerCase());
      const teacherAssignments: TeacherAssignment[] = user.assignments || [];
      const teacherObj: Teacher = {
        id: existingTeacher?.id || user.id,
        name: user.name,
        specialization: user.specialization || (user.assignedSubjects && user.assignedSubjects.length > 0 ? user.assignedSubjects.join(', ') : 'Docente'),
        phone: user.phone || existingTeacher?.phone || '',
        assignments: teacherAssignments,
        schoolId: targetSchoolId
      };

      if (existingTeacher) {
        setTeachers(prev => {
          const updated = prev.map(t => t.id === teacherObj.id ? teacherObj : t);
          safeLocalStorageSetItem('edugest_teachers', JSON.stringify(updated));
          return updated;
        });
        queueSyncAction('ACTUALIZAR_PROFESSOR', `Atualização do professor "${user.name}"`, teacherObj);
      } else {
        setTeachers(prev => {
          const updated = [...prev, teacherObj];
          safeLocalStorageSetItem('edugest_teachers', JSON.stringify(updated));
          return updated;
        });
        queueSyncAction('CADASTRAR_PROFESSOR', `Cadastro do professor "${user.name}"`, teacherObj);
      }
    }

    showToast('Utilizador criado com sucesso', 'success');
    logAuditEvent('Criar Utilizador', `Criou o utilizador ${user.name} (${user.role})`);
    queueSyncAction('CADASTRAR_UTILIZADOR', `Cadastro do utilizador "${user.name}"`, newUserObj);
  };
  const onUpdateUser = (user: SystemUser) => {
    const targetSchoolId = user.schoolId || currentSchoolId || '';
    if (!authService.canManageSchoolUsers(targetSchoolId)) {
      showToast('Erro de Permissão: Não tem autorização para modificar utilizadores nesta escola.', 'error');
      return;
    }
    const updatedUserObj = { ...user, schoolId: targetSchoolId };
    setUsers(prev => prev.map(u => u.id === user.id ? updatedUserObj : u));

    // Sincronizar com o corpo docente (teachers) se o utilizador for Professor
    if (user.role === 'Professor') {
      const existingTeacher = teachers.find(t => t.id === user.id || t.name.toLowerCase() === user.name.toLowerCase());
      const teacherAssignments: TeacherAssignment[] = user.assignments || [];
      const teacherObj: Teacher = {
        id: existingTeacher?.id || user.id,
        name: user.name,
        specialization: user.specialization || (user.assignedSubjects && user.assignedSubjects.length > 0 ? user.assignedSubjects.join(', ') : (existingTeacher?.specialization || 'Docente')),
        phone: user.phone || existingTeacher?.phone || '',
        assignments: teacherAssignments,
        schoolId: targetSchoolId
      };

      if (existingTeacher) {
        setTeachers(prev => {
          const updated = prev.map(t => t.id === teacherObj.id ? teacherObj : t);
          safeLocalStorageSetItem('edugest_teachers', JSON.stringify(updated));
          return updated;
        });
        queueSyncAction('ACTUALIZAR_PROFESSOR', `Atualização do professor "${user.name}"`, teacherObj);
      } else {
        setTeachers(prev => {
          const updated = [...prev, teacherObj];
          safeLocalStorageSetItem('edugest_teachers', JSON.stringify(updated));
          return updated;
        });
        queueSyncAction('CADASTRAR_PROFESSOR', `Cadastro do professor "${user.name}"`, teacherObj);
      }
    }

    showToast('Dados do utilizador actualizados', 'success');
    logAuditEvent('Actualizar Utilizador', `Actualizou o utilizador ${user.name} (${user.role})`);
    queueSyncAction('ACTUALIZAR_UTILIZADOR', `Atualização do utilizador "${user.name}"`, updatedUserObj);
  };
  const onDeleteUser = (id: string) => {
    const user = users.find(u => u.id === id);
    if (user && !authService.canManageSchoolUsers(user.schoolId)) {
      showToast('Erro de Permissão: Não tem autorização para eliminar utilizadores desta escola.', 'error');
      return;
    }
    confirmAction(
      'Eliminar Utilizador',
      `Tem a certeza que deseja eliminar o utilizador ${user?.name}? Esta acção não pode ser desfeita.`,
      () => {
        setUsers(users.filter(u => u.id !== id));
        showToast('Utilizador eliminado', 'success');
        if (user) {
          logAuditEvent('Eliminar Utilizador', `Eliminou o utilizador ${user.name} (${user.role})`);
          queueSyncAction('ELIMINAR_UTILIZADOR', `Eliminação do utilizador "${user.name}"`, { id });
        }
      }
    );
  };

  const handleAddSchool = (newSchool: School, admin: SystemUser) => {
    if (!authService.canManageSchools()) {
      showToast('Erro de Permissão: Apenas o Super-Administrador pode cadastrar escolas.', 'error');
      return;
    }
    setSchools([...schools, newSchool]);
    setUsers([...users, admin]);
    logAuditEvent('Criar Escola', `Adicionou a escola ${newSchool.name} e criou o seu administrador ${admin.name}`);
    queueSyncAction('CRIAR_ESCOLA', `Criação da escola "${newSchool.name}"`, newSchool);
    queueSyncAction('CADASTRAR_UTILIZADOR', `Cadastro do administrador "${admin.name}"`, admin);
  };

  const handleUpdateSchool = (updatedSchool: School) => {
    if (!authService.canManageSchools()) {
      showToast('Erro de Permissão: Apenas o Super-Administrador pode actualizar dados de escolas.', 'error');
      return;
    }
    setSchools(schools.map(s => s.id === updatedSchool.id ? updatedSchool : s));
    logAuditEvent('Actualizar Escola', `Actualizou os dados da escola ${updatedSchool.name}`);
    queueSyncAction('ACTUALIZAR_ESCOLA', `Atualização da escola "${updatedSchool.name}"`, updatedSchool);
  };

  const handleDeleteSchool = (id: string) => {
    if (!authService.canManageSchools()) {
      showToast('Erro de Permissão: Apenas o Super-Administrador pode eliminar escolas.', 'error');
      return;
    }
    const school = schools.find(s => s.id === id);
    confirmAction(
      'Eliminar Escola',
      'Tem a certeza que deseja eliminar esta escola? Todos os dados associados a esta escola (alunos, turmas, etc.) não serão apagados automaticamente, mas não estarão mais acessíveis.',
      () => {
        setSchools(schools.filter(s => s.id !== id));
        showToast('Escola eliminada com sucesso', 'success');
        if (school) {
          logAuditEvent('Eliminar Escola', `Eliminou a escola ${school.name}`);
          queueSyncAction('ELIMINAR_ESCOLA', `Eliminação da escola "${school.name}"`, { id });
        }
      }
    );
  };

  const onExportData = () => {
    const data = {
      students,
      classes,
      teachers,
      payments,
      expenses,
      grades,
      users,
      templates,
      schools,
      schoolSettings,
      viewConfigs
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `edugest_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup exportado com sucesso', 'success');
  };

  const onImportData = (jsonString: string) => {
    confirmAction(
      'Restaurar Backup',
      'Tem a certeza que deseja restaurar os dados? Todos os dados actuais serão perdidos e substituídos pelo conteúdo do ficheiro.',
      () => {
        try {
          const data = JSON.parse(jsonString);
          if (data.students) setStudents(data.students);
          if (data.classes) setClasses(data.classes);
          if (data.teachers) setTeachers(data.teachers);
          if (data.payments) setPayments(data.payments);
          if (data.expenses) setExpenses(data.expenses);
          if (data.grades) setGrades(data.grades);
          if (data.users) setUsers(data.users);
          if (data.templates) setTemplates(data.templates);
          if (data.schools) setSchools(data.schools);
          if (data.schoolSettings) setSchoolSettings(data.schoolSettings);
          if (data.viewConfigs) setViewConfigs(data.viewConfigs);
          
          performFullBackup(data).catch(err => console.error('Erro ao sincronizar backup para a nuvem:', err));

          showToast('Dados restaurados com sucesso!', 'success');
          setActiveView('dashboard');
        } catch (error) {
          showToast('Erro ao importar ficheiro. Formato inválido.', 'error');
        }
      }
    );
  };

  const onDeleteStudent = (id: string) => {
    const student = students.find(s => s.id === id);
    if (student && !authService.canAccessData(student)) {
      showToast('Sem permissão para eliminar este aluno', 'error');
      return;
    }
    confirmAction(
      'Eliminar Aluno',
      `Tem a certeza que deseja eliminar o aluno ${student?.name}? Esta acção não pode ser desfeita.`,
      () => {
        setStudents(students.filter(s => s.id !== id));
        showToast('Aluno eliminado com sucesso', 'success');
        queueSyncAction('ELIMINAR_ALUNO', `Eliminação do aluno "${student?.name || id}"`, { id });
      }
    );
  };

  const onDeleteTeacher = (id: string) => {
    const teacher = teachers.find(t => t.id === id);
    if (teacher && !authService.canAccessData(teacher)) {
      showToast('Sem permissão para eliminar este professor', 'error');
      return;
    }
    confirmAction(
      'Eliminar Professor',
      `Tem a certeza que deseja eliminar o professor ${teacher?.name}? Esta acção não pode ser desfeita.`,
      () => {
        setTeachers(teachers.filter(t => t.id !== id));
        showToast('Professor eliminado com sucesso', 'success');
        queueSyncAction('ELIMINAR_PROFESSOR', `Eliminação do professor "${teacher?.name || id}"`, { id });
      }
    );
  };

  const onDeleteClass = (id: string) => {
    const cls = classes.find(c => c.id === id);
    if (cls && !authService.canAccessData(cls)) {
      showToast('Sem permissão para eliminar esta turma', 'error');
      return;
    }
    confirmAction(
      'Eliminar Turma',
      `Tem a certeza que deseja eliminar a turma ${cls?.name}? Todos os alunos desta turma ficarão sem turma atribuída.`,
      () => {
        setClasses(classes.filter(c => c.id !== id));
        setStudents(students.map(s => s.classId === id ? { ...s, classId: '' } : s));
        showToast('Turma eliminada com sucesso', 'success');
        queueSyncAction('ELIMINAR_TURMA', `Eliminação da turma "${cls?.name || id}"`, { id });
      }
    );
  };

  const userRole = currentUser?.role || 'Administrador';

  const allNavItems = [
    { id: 'dashboard', label: 'Estatística', icon: LayoutDashboard, roles: ['Super-Administrador', 'Administrador', 'Secretário', 'Financeiro', 'Professor'], group: 'Área Administrativa' },
    { id: 'announcements', label: 'Comunicados', icon: Megaphone, roles: ['Super-Administrador', 'Administrador', 'Secretário', 'Financeiro', 'Professor'], group: 'Geral' },
    { id: 'schools', label: 'Escolas', icon: SchoolIcon, roles: ['Super-Administrador'], group: 'Geral' },
    
    { id: 'students', label: 'Alunos & Matrículas', icon: Users, roles: ['Administrador', 'Secretário'], group: 'Área Académica' },
    { id: 'teachers', label: 'Professores', icon: UserRound, roles: ['Administrador', 'Secretário'], group: 'Área Académica' },
    { id: 'classes', label: 'Classes & Turmas', icon: Layers, roles: ['Administrador', 'Secretário', 'Professor'], group: 'Área Académica' },
    { id: 'lists', label: 'Lançamento de Notas', icon: Check, roles: ['Administrador', 'Secretário', 'Professor'], group: 'Área Académica' },
    { id: 'attendance', label: 'Faltas Diárias', icon: UserCheck, roles: ['Super-Administrador', 'Administrador', 'Professor'], group: 'Área Académica' },
    { id: 'exams', label: 'Exames', icon: BookOpen, roles: ['Administrador', 'Secretário', 'Professor'], group: 'Área Académica' },
    { id: 'mini-pautas', label: 'Mini Pautas', icon: FileSpreadsheet, roles: ['Administrador', 'Professor', 'Secretário'], group: 'Área Académica' },
    { id: 'pauta-final', label: 'Pautas Finais', icon: GraduationCap, roles: ['Administrador', 'Professor', 'Secretário'], group: 'Área Académica' },
    { id: 'pedagogical-criteria', label: 'Configurações Pedagógicas', icon: Sliders, roles: ['Super-Administrador', 'Administrador', 'Professor', 'Secretário'], group: 'Área Académica' },
    { id: 'boletim', label: 'Boletim de Notas', icon: FileDown, roles: ['Administrador', 'Professor', 'Secretário', 'Aluno'], group: 'Área Académica' },
    { id: 'certificates', label: 'Certificados & Declarações', icon: Award, roles: ['Administrador', 'Secretário'], group: 'Área Académica' },
    { id: 'transfers', label: 'Transferências de Alunos', icon: Award, roles: ['Administrador', 'Secretário'], group: 'Área Académica' },
    { id: 'performance', label: 'Aproveitamento Escolar', icon: BarChart3, roles: ['Super-Administrador', 'Administrador', 'Secretário', 'Professor'], group: 'Área Académica' },
    { id: 'academic', label: 'Relatório Académico', icon: BookOpen, roles: ['Super-Administrador', 'Administrador', 'Secretário'], group: 'Área Académica' },

    { id: 'users', label: 'Utilizadores & Funcionários', icon: UserCog, roles: ['Super-Administrador', 'Administrador'], group: 'Área Administrativa' },
    { id: 'finance', label: 'Finanças', icon: CreditCard, roles: ['Financeiro'], group: 'Área Administrativa' },
    { id: 'calendar', label: 'Calendário Escolar', icon: CalendarDays, roles: ['Administrador'], group: 'Área Administrativa' },
    { id: 'archive', label: 'Arquivo Digital', icon: Archive, roles: ['Super-Administrador', 'Administrador'], group: 'Área Administrativa' },
    { id: 'backup', label: 'Backup do Sistema', icon: Database, roles: ['Super-Administrador'], group: 'Área Administrativa' },
    { id: 'audit', label: 'Auditoria de Acesso', icon: History, roles: ['Super-Administrador'], group: 'Área Administrativa' },

    { id: 'settings', label: 'Dados da Escola & Anos', icon: Settings, roles: ['Super-Administrador', 'Administrador'], group: 'Área de Configuração' },
    { id: 'profile', label: 'Perfil e Preferências', icon: UserRound, roles: ['Super-Administrador', 'Administrador', 'Secretário', 'Financeiro', 'Professor', 'Aluno'], group: 'Área de Configuração' },
  ];

  const navItems = allNavItems.filter(item => item.roles.includes(userRole));

  useEffect(() => {
    const isAllowed = navItems.some(item => item.id === activeView);
    if (!isAllowed && navItems.length > 0) {
      setActiveView(navItems[0].id as View);
    }
  }, [navItems, activeView]);

  if (portalTeacher) {
    return (
      <TeacherPortalView 
        teacher={portalTeacher} 
        students={students} 
        classes={classes} 
        grades={grades}
        onUpdateGrades={onUpdateGrades}
        getGrade={getGrade}
        schoolSettings={schoolSettings}
        setSchoolSettings={setSchoolSettings}
        showToast={showToast}
        onLogout={() => {
          setPortalTeacher(null);
          window.history.replaceState({}, document.title, window.location.pathname);
        }}
        onExportPDF={exportClassStudentListPDF}
        currentUser={currentUser}
        absences={absences}
        onSaveAbsence={handleSaveAbsence}
        onDeleteAbsence={handleDeleteAbsence}
      />
    );
  }

  if (!isAuthenticated) {
    return <AuthView onLogin={handleLogin} />;
  }

  return (
    <div className="flex h-screen bg-neutral-50 font-sans text-neutral-900 overflow-hidden">
      {/* Mobile Sidebar Overlay */}
      <AnimatePresence>
        {isMobile && sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <aside 
        className={cn(
          "bg-blue-900 border-r border-blue-800 transition-all duration-300 flex flex-col z-50",
          isMobile 
            ? cn("fixed inset-y-0 left-0 shadow-2xl", sidebarOpen ? "translate-x-0 w-72" : "-translate-x-full w-72")
            : cn("relative", sidebarOpen ? "w-64" : "w-20")
        )}
      >
        <div className="p-6 flex items-center justify-between border-b border-blue-800">
          <div className="flex items-center gap-3">
            <div className={cn(
              "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-lg",
              schoolSettings.logoBase64 ? "bg-white p-1" : "bg-blue-500 text-white shadow-blue-400/20"
            )}>
              {schoolSettings.logoBase64 ? (
                <img src={schoolSettings.logoBase64} alt="Escola" className="w-full h-full object-contain" />
              ) : (
                <GraduationCap size={24} />
              )}
            </div>
            {(sidebarOpen || isMobile) && (
              <div className="overflow-hidden whitespace-nowrap">
                <h1 className="font-bold text-lg tracking-tight text-white">B.A GestEscola</h1>
                <p className="text-[10px] uppercase tracking-widest font-bold text-blue-300">Angola • Sistema</p>
              </div>
            )}
          </div>
          {isMobile && (
            <button onClick={() => setSidebarOpen(false)} className="p-2 text-blue-300 hover:text-white lg:hidden">
              <X size={20} />
            </button>
          )}
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {currentUser?.role === 'Administrador' && (sidebarOpen || isMobile) && (
            <div className="mb-4 space-y-1">
              <label className="text-[10px] uppercase tracking-widest font-bold text-blue-300 ml-1">Filtro de Navegação</label>
              <select
                value={navFilter}
                onChange={(e) => setNavFilter(e.target.value)}
                className="w-full bg-blue-800/50 text-white text-sm rounded-xl px-3 py-2.5 outline-none focus:ring-2 focus:ring-blue-400 border-none font-semibold cursor-pointer appearance-none"
              >
                <option value="Todas">Todas as Áreas</option>
                <option value="Geral">Geral</option>
                <option value="Área Académica">Área Académica</option>
                <option value="Área Administrativa">Área Administrativa</option>
                <option value="Área de Configuração">Área de Configuração</option>
              </select>
            </div>
          )}
          {navItems
            .filter(item => {
              if (currentUser?.role !== 'Administrador') return true;
              if (navFilter === 'Todas') return true;
              return item.group === navFilter || !item.group;
            })
            .map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setActiveView(item.id as View);
                if (isMobile) setSidebarOpen(false);
              }}
              className={cn(
                "w-full flex items-center gap-3 p-3 rounded-xl transition-all duration-200 group relative",
                activeView === item.id 
                  ? "bg-blue-800 text-white shadow-sm" 
                  : "text-blue-200 hover:bg-blue-800/50 hover:text-white"
              )}
            >
              <item.icon size={20} className={cn(
                "shrink-0 transition-colors",
                activeView === item.id ? "text-blue-400" : "group-hover:text-blue-300"
              )} />
              {(sidebarOpen || isMobile) && (
                <span className={cn(
                  "flex-1 text-left text-sm font-semibold tracking-tight",
                  activeView === item.id ? "text-white" : "text-blue-200 group-hover:text-white"
                )}>
                  {item.label}
                </span>
              )}
              {activeView === item.id && (
                <motion.div 
                  layoutId="active-indicator"
                  className="absolute left-0 w-1 h-6 bg-blue-400 rounded-r-full"
                />
              )}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-blue-800 space-y-1">
          <button 
            onClick={handleLogout}
            className="w-full flex items-center gap-3 p-3 text-red-400 hover:bg-red-500/10 rounded-xl transition-all font-semibold"
          >
            <LogOut size={20} />
            {(sidebarOpen || isMobile) && <span>Sair do Sistema</span>}
          </button>
          {!isMobile && (
            <button 
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="w-full flex items-center gap-3 p-3 text-blue-200 hover:text-white transition-colors"
            >
              {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
              {sidebarOpen && <span>Recolher Menu</span>}
            </button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto relative">
        <header className="h-20 bg-white/80 backdrop-blur-md border-b border-neutral-200 px-4 sm:px-8 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-4 flex-1 mr-4">
            {isMobile && (
              <button 
                onClick={() => setSidebarOpen(true)}
                className="p-2.5 bg-neutral-100 text-neutral-600 rounded-xl hover:bg-neutral-200 transition-all active:scale-95"
              >
                <Menu size={20} />
              </button>
            )}
            <div className="flex-1">
              {isEditingHeader ? (
              <div className="flex items-center gap-3">
                <div className="flex-1 space-y-1">
                  <input 
                    type="text" 
                    value={tempHeader.title}
                    onChange={(e) => setTempHeader({ ...tempHeader, title: e.target.value })}
                    className="w-full text-lg font-bold bg-neutral-50 border border-neutral-200 rounded-xl px-3 py-1 outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                    autoFocus
                  />
                  <input 
                    type="text" 
                    value={tempHeader.subtitle}
                    onChange={(e) => setTempHeader({ ...tempHeader, subtitle: e.target.value })}
                    className="w-full text-xs text-neutral-500 bg-neutral-50 border border-neutral-200 rounded-xl px-3 py-1 outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                  />
                </div>
                <div className="flex gap-1">
                  <button 
                    onClick={() => {
                      setViewConfigs({ ...viewConfigs, [activeView]: tempHeader });
                      setIsEditingHeader(false);
                    }}
                    className="p-2.5 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-all shadow-sm shadow-emerald-200 active:scale-95"
                  >
                    <Check size={18} />
                  </button>
                  <button 
                    onClick={() => setIsEditingHeader(false)}
                    className="p-2.5 bg-neutral-100 text-neutral-600 rounded-xl hover:bg-neutral-200 transition-all active:scale-95"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 group">
                <div>
                  <h2 className="text-xl font-bold text-neutral-900 tracking-tight">
                    {viewConfigs[activeView]?.title || 'Configurações Pedagógicas'}
                  </h2>
                  <p className="text-xs font-medium text-neutral-400 uppercase tracking-wider">
                    {viewConfigs[activeView]?.subtitle || 'Critérios de avaliação e resultados escolares'}
                  </p>
                </div>
                <button 
                  onClick={() => {
                    setTempHeader(viewConfigs[activeView] || { title: 'Configurações Pedagógicas', subtitle: 'Critérios de avaliação e resultados escolares' });
                    setIsEditingHeader(true);
                  }}
                  className="p-2 text-neutral-300 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl opacity-0 group-hover:opacity-100 transition-all"
                  title="Editar cabeçalho"
                >
                  <Pencil size={14} />
                </button>
              </div>
            )}
          </div>
        </div>
        
        <div className="flex items-center gap-6">
            {/* Connection & Sync Status Indicator */}
            <button 
              onClick={() => setIsSyncModalOpen(true)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-2xl border transition-all active:scale-95 text-xs font-black tracking-tight shadow-sm cursor-pointer ${
                isOnline && !isSimulatedOffline
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100/80'
                  : 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100/80 animate-pulse'
              }`}
              title="Estado de Ligação e Sincronização"
            >
              {isOnline && !isSimulatedOffline ? (
                <>
                  <Wifi size={14} className="text-emerald-500 animate-bounce" />
                  <span className="hidden sm:inline">Online</span>
                  {isSyncing && <RefreshCw size={12} className="animate-spin text-emerald-500 ml-1" />}
                </>
              ) : (
                <>
                  <WifiOff size={14} className="text-amber-500" />
                  <span>Offline</span>
                  {syncQueue.length > 0 && (
                    <span className="bg-amber-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-black animate-bounce ml-1">
                      {syncQueue.length}
                    </span>
                  )}
                </>
              )}
            </button>

            {/* Direct Refresh / Sincronizar com Backend */}
            <button
              onClick={async () => {
                showToast('A sincronizar com a base de dados remota...', 'info');
                try {
                  await triggerSilentSupabasePull();
                  showToast('Frontend sincronizado e actualizado com sucesso a partir do backend!', 'success');
                } catch (e: any) {
                  showToast('Erro ao sincronizar com o backend: ' + (e?.message || e), 'error');
                }
              }}
              disabled={isSyncing}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 transition-all active:scale-95 text-xs font-bold shadow-sm cursor-pointer"
              title="Clique para sincronizar os dados do backend agora"
            >
              <RefreshCw size={13} className={isSyncing ? "animate-spin text-blue-600" : "text-blue-600"} />
              <span className="hidden sm:inline">Actualizar Dados</span>
            </button>

            <div className="flex items-center gap-2 bg-neutral-50 px-3 py-1.5 rounded-2xl border border-neutral-200">
              <CalendarDays size={13} className={activeYearRecord?.status === 'Encerrado' ? 'text-amber-600' : 'text-emerald-600'} />
              <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest hidden xl:inline">Ano:</span>
              <select
                value={activeAcademicYear}
                onChange={(e) => handleSelectAcademicYear(e.target.value)}
                className="bg-transparent border-none text-xs font-black text-neutral-800 outline-none pr-1 cursor-pointer focus:ring-0"
                title="Seleccionar Ano Lectivo (dados separados por ano)"
              >
                {schoolAcademicYears.map((yr) => (
                  <option key={yr.year} value={yr.year}>
                    {yr.year} ({yr.status})
                  </option>
                ))}
              </select>
            </div>

            {currentUser?.role === 'Super-Administrador' ? (
              <div className="flex items-center gap-2 bg-neutral-50 px-3 py-1.5 rounded-2xl border border-neutral-200">
                <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest hidden lg:inline ml-1">Escola Activa:</span>
                <select
                  value={selectedSchoolId}
                  onChange={(e) => {
                    setSelectedSchoolId(e.target.value);
                    safeLocalStorageSetItem('edugest_selected_school_id', e.target.value);
                  }}
                  className="bg-transparent border-none text-xs font-black text-neutral-800 outline-none pr-2 cursor-pointer focus:ring-0"
                >
                  <option value="all">🌐 Todas as Escolas ({filteredStudents.length} alunos em {activeAcademicYear})</option>
                  {schools.map(s => {
                    const count = students.filter(st => (st.schoolId || 's1') === s.id && resolveStudentYear(st) === activeAcademicYear).length;
                    return (
                      <option key={s.id} value={s.id}>
                        🏫 {s.name} ({count} alunos)
                      </option>
                    );
                  })}
                </select>
              </div>
            ) : (
              currentSchool && (
                <div className="bg-emerald-50 border border-emerald-100 text-emerald-800 px-4 py-2 rounded-2xl text-xs font-black tracking-tight max-w-[280px] sm:max-w-md truncate shadow-sm flex items-center gap-2">
                  <span className="truncate">🏫 {currentSchool.name}</span>
                  <span className="bg-emerald-200/70 text-emerald-900 px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0">
                    {currentUser?.role === 'Professor' 
                      ? `${filteredStudents.length} alunos (${filteredClasses.length} turmas)`
                      : `${filteredStudents.length} alunos`
                    }
                  </span>
                </div>
              )
            )}

            <div className="relative hidden md:block">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={16} />
              <input 
                type="text" 
                placeholder="Pesquisar..." 
                className="pl-11 pr-4 py-2.5 bg-neutral-100 border-transparent focus:bg-white focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 rounded-2xl text-sm w-72 transition-all outline-none font-medium"
              />
            </div>
            <div className="flex items-center gap-3 pl-6 border-l border-neutral-100">
              <div className="text-right hidden sm:block">
                <p className="text-sm font-bold text-neutral-900 leading-none">{currentUser?.name || 'Administrador'}</p>
                <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-tighter mt-1">Nível de Acesso Total</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-neutral-100 border-2 border-white shadow-sm overflow-hidden ring-1 ring-neutral-200">
                <img src={`https://ui-avatars.com/api/?name=${encodeURIComponent(currentUser?.name || 'Admin')}&background=random`} alt="Admin" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              </div>
              <button 
                onClick={handleLogout}
                className="px-4 py-2.5 bg-rose-50 border border-rose-200 text-rose-600 rounded-2xl font-black text-xs hover:bg-rose-100 hover:text-rose-700 transition-all active:scale-95 flex items-center gap-2"
                title="Sair do Sistema"
              >
                <LogOut size={14} />
                <span>Sair</span>
              </button>
            </div>
          </div>
        </header>

        {activeYearRecord?.status === 'Encerrado' && (
          <div className="mx-4 sm:mx-6 lg:mx-8 mt-4 px-5 py-3 rounded-2xl border border-amber-200 bg-amber-50 flex flex-wrap items-center justify-between gap-3 shadow-sm no-print">
            <div className="flex items-center gap-2.5 text-xs font-bold text-amber-900">
              <Lock size={16} className="text-amber-600 shrink-0" />
              <span>
                Está a consultar o histórico do Ano Lectivo Encerrado <strong className="font-black">{activeAcademicYear}</strong>. As turmas, alunos, notas e finanças deste ano permanecem separados.
              </span>
            </div>
            {schoolAcademicYears.find((y) => y.status === 'Activo') && (
              <button
                type="button"
                onClick={() => {
                  const openYr = schoolAcademicYears.find((y) => y.status === 'Activo');
                  if (openYr) handleSelectAcademicYear(openYr.year);
                }}
                className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-[11px] font-black transition-all cursor-pointer"
              >
                Voltar ao Ano Activo ({schoolAcademicYears.find((y) => y.status === 'Activo')?.year})
              </button>
            )}
          </div>
        )}

        {showSubscriptionAlert && (
          <div className="mx-4 sm:mx-6 lg:mx-8 mt-6 p-4 rounded-2xl border border-rose-200 bg-rose-50 flex items-start gap-4 shadow-sm">
            <div className="p-2 bg-rose-100 rounded-xl text-rose-600 shrink-0">
              <ShieldAlert size={24} />
            </div>
            <div className="flex-1">
              <h3 className="text-sm font-bold text-rose-900 mb-1">
                Atenção: A assinatura da sua instituição encontra-se {currentSchool?.subscription?.status === 'Expirada' ? 'expirada' : 'pendente'}.
              </h3>
              <p className="text-xs font-medium text-rose-700 leading-relaxed mb-3">
                Algumas funcionalidades do sistema foram temporariamente restritas. Por favor, regularize a sua subscrição ({currentSchool?.subscription?.plan || 'N/A'}) para restaurar o acesso total.
              </p>
              <button
                onClick={async () => {
                  if (currentSchool) {
                    const updatedSchool: School = {
                      ...currentSchool,
                      subscription: {
                        plan: currentSchool.subscription?.plan || 'Mensal',
                        startDate: currentSchool.subscription?.startDate || new Date().toISOString().split('T')[0],
                        endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                        status: 'Activa'
                      }
                    };
                    const updatedSchools = schools.map(s => s.id === currentSchool.id ? updatedSchool : s);
                    setSchools(updatedSchools);
                    safeLocalStorageSetItem('edugest_schools', JSON.stringify(updatedSchools));
                    showToast('Assinatura activada com sucesso! Todas as funcionalidades foram restauradas.', 'success');
                    try {
                      await pushItemToSupabaseWithRetry({
                        type: 'ACTUALIZAR_ESCOLA',
                        data: updatedSchool
                      });
                    } catch (e) {
                      console.error('Erro ao sincronizar activação de escola:', e);
                    }
                  }
                }}
                className="px-4 py-2 bg-rose-600 text-white rounded-xl text-xs font-black hover:bg-rose-700 transition-all active:scale-95 shadow-md shadow-rose-600/10 inline-flex items-center gap-2"
              >
                Activar Assinatura Agora
              </button>
            </div>
          </div>
        )}

        <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto w-full">
          <div key={activeView} className="animate-fade-in">
              {activeView === 'dashboard' && (
                <DashboardView 
                  students={filteredStudents} 
                  classes={filteredClasses} 
                  payments={filteredPayments} 
                  expenses={filteredExpenses}
                  grades={filteredGrades}
                  getGrade={getGrade}
                  isMobile={isMobile}
                  setActiveView={setActiveView}
                  currentUser={currentUser}
                />
              )}
              {activeView === 'announcements' && (
                <AnnouncementsView
                  announcements={announcements}
                  setAnnouncements={setAnnouncements}
                  currentUser={currentUser!}
                  currentSchoolId={currentSchoolId}
                  users={users}
                  showToast={showToast}
                  queueSyncAction={queueSyncAction}
                />
              )}
              {activeView === 'students' && (
                <StudentsView 
                  students={filteredStudents} 
                  classes={filteredClasses} 
                  grades={filteredGrades}
                  onAddStudent={(s) => {
                    const targetSchoolId = s.schoolId || (currentSchoolId !== 'all' ? currentSchoolId : undefined) || currentUser?.schoolId || (schools[0]?.id || 's1');
                    const studentWithSchool: Student = { ...s, schoolId: targetSchoolId, academicYear: s.academicYear || activeAcademicYear };
                    registerAcademicYearEntities({ students: [studentWithSchool] });
                    setStudents(prev => [...prev.filter(item => item.id !== studentWithSchool.id), studentWithSchool]);
                    showToast('Aluno matriculado e enviado para o backend com sucesso!', 'success');
                    sendStudentEnrollmentToBackend(studentWithSchool).catch(err => {
                      console.warn('Erro ao enviar matrícula ao backend:', err);
                    });
                    queueSyncAction('CADASTRAR_ALUNO', `Matrícula do aluno "${studentWithSchool.name}"`, studentWithSchool);
                  }}
                  onUpdateStudent={(s) => {
                    const targetSchoolId = s.schoolId || (currentSchoolId !== 'all' ? currentSchoolId : undefined) || currentUser?.schoolId || (schools[0]?.id || 's1');
                    const updatedStudent: Student = { ...s, schoolId: targetSchoolId, academicYear: s.academicYear || activeAcademicYear };
                    registerAcademicYearEntities({ students: [updatedStudent] });
                    setStudents(prev => prev.map(item => item.id === s.id ? updatedStudent : item));
                    showToast('Dados do aluno actualizados', 'success');
                    queueSyncAction('ACTUALIZAR_ALUNO', `Dados de "${s.name}" actualizados`, updatedStudent);
                  }}
                  onDeleteStudent={onDeleteStudent}
                  getGrade={getGrade}
                  setActiveView={setActiveView}
                  isAdding={isAddingStudent}
                  setIsAdding={setIsAddingStudent}
                  editingStudent={editingStudent}
                  setEditingStudent={setEditingStudent}
                  currentUser={currentUser || undefined}
                  schoolSettings={schoolSettings}
                  schoolSubsystems={currentSchool?.subsystems}
                  onImportStudents={(importedStudents) => {
                    const incomingByClass = new Map<string, number>();
                    importedStudents.forEach(s => {
                      if (s.classId && !s.classId.startsWith('new_')) {
                        incomingByClass.set(s.classId, (incomingByClass.get(s.classId) || 0) + 1);
                      }
                    });

                    for (const [cid, incomingCount] of incomingByClass.entries()) {
                      const cls = classes.find(c => c.id === cid);
                      if (cls && typeof cls.capacity === 'number' && cls.capacity > 0) {
                        const existingCount = students.filter(st => st.classId === cls.id && resolveStudentYear(st) === activeAcademicYear).length;
                        if (existingCount + incomingCount > cls.capacity) {
                          showToast(
                            `Matrícula em massa rejeitada: a turma "${cls.name}" tem lotação máxima de ${cls.capacity} alunos (${existingCount} já matriculados + ${incomingCount} a importar = ${existingCount + incomingCount}).`,
                            'error'
                          );
                          return false;
                        }
                      }
                    }

                    const resolvedActiveSchoolId = currentSchoolId && currentSchoolId !== 'all' ? currentSchoolId : undefined;
                    const targetSchoolId = currentUser?.role !== 'Super-Administrador'
                      ? (currentUser?.schoolId || resolvedActiveSchoolId || schools[0]?.id || 's1')
                      : (resolvedActiveSchoolId || schools[0]?.id || 's1');

                    const createdClassesMap: { [key: string]: string } = {};
                    const newClassesToAdd: Class[] = [];

                    importedStudents.forEach(s => {
                      if (s.classId && s.classId.startsWith('new_')) {
                        const originalClassName = s.classId.substring(4);
                        if (!createdClassesMap[originalClassName]) {
                          const newId = 'c_' + Math.random().toString(36).substr(2, 9);
                          createdClassesMap[originalClassName] = newId;
                          
                          let guessedLevel = '7ª Classe';
                          const levelMatch = originalClassName.match(/(\d+)\s*ª?/);
                          if (levelMatch) {
                            guessedLevel = `${levelMatch[1]}ª Classe`;
                          }

                          const newClassObj: Class = {
                            id: newId,
                            name: originalClassName,
                            level: guessedLevel,
                            shift: 'Manhã',
                            room: 'N/A',
                            capacity: 40,
                            subjects: getSubjectsByLevel(guessedLevel) || [],
                            schoolId: targetSchoolId,
                            academicYear: activeAcademicYear
                          };
                          newClassesToAdd.push(newClassObj);
                        }
                      }
                    });

                    if (newClassesToAdd.length > 0) {
                      const targetSchoolObj = schools.find(sc => sc.id === targetSchoolId);
                      const currentSchoolClassCount = classes.filter(c => (c.schoolId || 's1') === targetSchoolId && resolveClassYear(c) === activeAcademicYear).length;
                      if (targetSchoolObj?.maxClasses && targetSchoolObj.maxClasses > 0 && currentSchoolClassCount + newClassesToAdd.length > targetSchoolObj.maxClasses) {
                        showToast(
                          `Limite de turmas atingido: a escola "${targetSchoolObj.name}" permite no máximo ${targetSchoolObj.maxClasses} turma(s) no ano lectivo ${activeAcademicYear} (actuais: ${currentSchoolClassCount}, novas na planilha: ${newClassesToAdd.length}).`,
                          'error'
                        );
                        return false;
                      }
                      registerAcademicYearEntities({ classes: newClassesToAdd });
                      setClasses(prev => [...prev, ...newClassesToAdd]);
                      newClassesToAdd.forEach(cls => {
                        queueSyncAction('CRIAR_TURMA', `Turma "${cls.name}" criada automaticamente durante importação`, cls);
                      });
                    }

                    const newStudents: Student[] = importedStudents.map(s => {
                      let resolvedClassId = s.classId;
                      if (s.classId && s.classId.startsWith('new_')) {
                        const originalClassName = s.classId.substring(4);
                        resolvedClassId = createdClassesMap[originalClassName] || '';
                      }

                      return {
                        ...s,
                        classId: resolvedClassId,
                        id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
                        enrollmentDate: new Date().toISOString(),
                        schoolId: targetSchoolId,
                        academicYear: activeAcademicYear
                      };
                    });

                    registerAcademicYearEntities({ students: newStudents });
                    setStudents([...students, ...newStudents]);
                    if (newClassesToAdd.length > 0) {
                      showToast(`${newStudents.length} alunos importados e ${newClassesToAdd.length} novas turmas criadas e enviadas ao backend!`, 'success');
                    } else {
                      showToast(`${newStudents.length} alunos importados e enviados para o backend com sucesso!`, 'success');
                    }
                    sendBulkStudentsToBackend(newStudents).catch(err => {
                      console.warn('Erro ao enviar importação em massa ao backend:', err);
                    });
                    queueSyncAction('IMPORTAR_ALUNOS', `Importação de ${newStudents.length} alunos`, newStudents);
                    return true;
                  }}
                />
              )}
              {activeView === 'academic' && (
                <AcademicView 
                  classes={filteredClasses} 
                  students={filteredStudents}
                  grades={filteredGrades}
                  onUpdateGrades={(newGrades) => {
                    onUpdateGrades(newGrades);
                  }}
                  getGrade={getGrade}
                  teachers={filteredTeachers}
                  onUpdateTeachers={(newTeachers) => {
                    const otherSchoolsTeachers = teachers.filter(t => t.schoolId !== currentSchoolId);
                    const withSchoolId = newTeachers.map(t => ({ ...t, schoolId: (currentSchoolId !== 'all' ? currentSchoolId : undefined) || t.schoolId || 's1' }));
                    setTeachers([...otherSchoolsTeachers, ...withSchoolId]);
                    queueSyncAction('ACTUALIZAR_PROFESSORES', `Lista de professores actualizada`, newTeachers);
                  }}
                  schoolSettings={schoolSettings}
                  schoolSubsystems={currentSchool?.subsystems}
                  showToast={showToast}
                />
              )}
              {activeView === 'finance' && (
                <FinanceView 
                  students={filteredStudents} 
                  payments={filteredPayments}
                  expenses={filteredExpenses}
                  classes={filteredClasses}
                  onAddPayment={(p) => {
                    const paymentWithYear: Payment = {
                      ...p,
                      schoolId: (currentSchoolId !== 'all' ? currentSchoolId : undefined) || p.schoolId || '',
                      academicYear: p.academicYear || activeAcademicYear
                    };
                    registerAcademicYearEntities({ payments: [paymentWithYear] });
                    setPayments(prev => [...prev, paymentWithYear]);
                    queueSyncAction('REGISTAR_PAGAMENTO', `Pagamento de MZN ${p.amount} (${p.service}) registado para o aluno`, paymentWithYear);
                  }}
                  onAddExpense={(exp) => {
                    const expenseWithYear: Expense = {
                      ...exp,
                      schoolId: (currentSchoolId !== 'all' ? currentSchoolId : undefined) || exp.schoolId || '',
                      academicYear: exp.academicYear || activeAcademicYear
                    };
                    registerAcademicYearEntities({ expenses: [expenseWithYear] });
                    setExpenses(prev => [...prev, expenseWithYear]);
                    queueSyncAction('REGISTAR_DESPESA', `Despesa "${exp.description}" (${exp.amount} MZN) registada`, expenseWithYear);
                  }}
                  onDeleteExpense={(id) => {
                    setExpenses(prev => prev.filter(e => e.id !== id));
                    queueSyncAction('ELIMINAR_DESPESA', `Despesa ID: ${id} eliminada`, { id });
                  }}
                  onUpdateExpense={(exp) => {
                    const updatedExp: Expense = {
                      ...exp,
                      schoolId: exp.schoolId || (currentSchoolId !== 'all' ? currentSchoolId : undefined) || '',
                      academicYear: exp.academicYear || activeAcademicYear
                    };
                    registerAcademicYearEntities({ expenses: [updatedExp] });
                    setExpenses(prev => prev.map(item => item.id === exp.id ? updatedExp : item));
                    queueSyncAction('ACTUALIZAR_DESPESA', `Despesa "${exp.description}" actualizada`, updatedExp);
                  }}
                  confirmAction={confirmAction}
                  currentUser={currentUser}
                  schoolName={schools.find(s => s.id === currentSchoolId)?.name}
                  schoolSettings={schoolSettings}
                />
              )}
              {activeView === 'teachers' && (
                <TeachersView 
                  teachers={filteredTeachers} 
                  classes={filteredClasses}
                  onAddTeacher={(t) => {
                    setTeachers([...teachers, { ...t, schoolId: (currentSchoolId !== 'all' ? currentSchoolId : undefined) || t.schoolId || '' }]);
                    showToast('Professor cadastrado com sucesso');
                    queueSyncAction('CADASTRAR_PROFESSOR', `Cadastro do professor "${t.name}"`, t);
                  }}
                  onUpdateTeacher={(t) => {
                    setTeachers(teachers.map(item => item.id === t.id ? { ...t, schoolId: t.schoolId || (currentSchoolId !== 'all' ? currentSchoolId : undefined) || '' } : item));
                    showToast('Dados do professor actualizados');
                    queueSyncAction('ACTUALIZAR_PROFESSOR', `Dados de "${t.name}" actualizados`, t);
                  }}
                  onDeleteTeacher={onDeleteTeacher}
                  schoolSettings={schoolSettings}
                  showToast={showToast}
                />
              )}
              {activeView === 'classes' && (
                <ClassesView 
                  classes={filteredClasses} 
                  onAddClass={(currentUser?.role === 'Super-Administrador' || currentUser?.role === 'Administrador' || currentUser?.role === 'Secretário' || !currentUser?.role) ? (c) => {
                    const resolvedActiveSchoolId = currentSchoolId && currentSchoolId !== 'all' ? currentSchoolId : undefined;
                    const targetSchoolId = currentUser?.role !== 'Super-Administrador'
                      ? (currentUser?.schoolId || resolvedActiveSchoolId || c.schoolId || schools[0]?.id || 's1')
                      : (c.schoolId || resolvedActiveSchoolId || schools[0]?.id || 's1');
                    const targetSchoolObj = schools.find(s => s.id === targetSchoolId);
                    const currentSchoolClassCount = classes.filter(item => (item.schoolId || 's1') === targetSchoolId && resolveClassYear(item) === activeAcademicYear).length;
                    if (targetSchoolObj?.maxClasses && targetSchoolObj.maxClasses > 0 && currentSchoolClassCount >= targetSchoolObj.maxClasses) {
                      showToast(
                        `Limite de turmas atingido: a escola "${targetSchoolObj.name}" permite no máximo ${targetSchoolObj.maxClasses} turma(s) no ano lectivo ${activeAcademicYear}.`,
                        'error'
                      );
                      return;
                    }
                    const generatedId = c.id && c.id.trim() !== '' ? c.id : `c_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
                    const newClass: Class = {
                      ...c,
                      id: generatedId,
                      schoolId: targetSchoolId,
                      academicYear: c.academicYear || activeAcademicYear
                    };
                    registerAcademicYearEntities({ classes: [newClass] });
                    setClasses(prev => [...prev.filter(item => item.id !== newClass.id), newClass]);
                    showToast('Turma criada e sincronizada com sucesso!', 'success');
                    queueSyncAction('CRIAR_TURMA', `Criação da turma "${newClass.name}"`, newClass);
                  } : undefined}
                  onUpdateClass={(currentUser?.role === 'Super-Administrador' || currentUser?.role === 'Administrador' || currentUser?.role === 'Secretário' || !currentUser?.role) ? (c) => {
                    const resolvedActiveSchoolId = currentSchoolId && currentSchoolId !== 'all' ? currentSchoolId : undefined;
                    const targetSchoolId = currentUser?.role !== 'Super-Administrador'
                      ? (currentUser?.schoolId || resolvedActiveSchoolId || c.schoolId || schools[0]?.id || 's1')
                      : (c.schoolId || resolvedActiveSchoolId || schools[0]?.id || 's1');
                    const updatedClass: Class = { ...c, schoolId: targetSchoolId, academicYear: c.academicYear || activeAcademicYear };
                    registerAcademicYearEntities({ classes: [updatedClass] });
                    setClasses(prev => prev.map(item => item.id === c.id ? updatedClass : item));
                    showToast('Dados da turma actualizados e sincronizados!', 'success');
                    queueSyncAction('ACTUALIZAR_TURMA', `Dados da turma "${c.name}" actualizados`, updatedClass);
                  } : undefined}
                  onDeleteClass={onDeleteClass}
                  students={filteredStudents}
                  setActiveView={setActiveView}
                  setSelectedListClassId={setSelectedListClassId}
                  schoolSettings={schoolSettings}
                  setSchoolSettings={setSchoolSettings}
                  currentUser={currentUser}
                  onExportPDF={exportClassStudentListPDF}
                  schoolName={schools.find(s => s.id === currentSchoolId)?.name}
                  maxClasses={currentSchool?.maxClasses}
                  schoolSubsystems={currentSchool?.subsystems}
                />
              )}
              {activeView === 'lists' && (
                <ListsView 
                  classes={filteredClasses} 
                  students={filteredStudents}
                  selectedClassId={selectedListClassId}
                  onClassChange={setSelectedListClassId}
                  setActiveView={setActiveView}
                  schoolSettings={schoolSettings}
                  setSchoolSettings={setSchoolSettings}
                  onEditStudent={(student) => {
                    setEditingStudent(student);
                    setActiveView('students');
                  }}
                  onDeleteStudent={onDeleteStudent}
                  onExportPDF={exportClassStudentListPDF}
                />
              )}
              {activeView === 'mini-pautas' && (
                <MiniPautasView 
                  classes={filteredClasses} 
                  students={filteredStudents}
                  grades={filteredGrades}
                  onUpdateGrades={onUpdateGrades}
                  getGrade={getGrade}
                  schoolSettings={schoolSettings}
                  setSchoolSettings={setSchoolSettings}
                  currentUser={currentUser}
                  showToast={showToast}
                />
              )}
              {activeView === 'pauta-final' && (
                <PautaFinalView 
                  classes={filteredClasses} 
                  students={filteredStudents}
                  grades={filteredGrades}
                  getGrade={getGrade}
                  schoolSettings={schoolSettings}
                  setSchoolSettings={setSchoolSettings}
                  onIssueCertificate={(studentId, bulkIds) => {
                    setCertInitData({ studentId, tab: 'issue', bulkIds });
                    setActiveView('certificates');
                  }}
                  showToast={showToast}
                  currentUser={currentUser}
                />
              )}
              {activeView === 'boletim' && (
                <BoletimView 
                  students={currentUser?.role === 'Aluno' ? filteredStudents.filter(s => s.id === currentUser.studentId || s.originStudentId === currentUser.studentId || s.name === currentUser.name) : filteredStudents}
                  classes={filteredClasses}
                  grades={filteredGrades}
                  getGrade={getGrade}
                  schoolSettings={schoolSettings}
                  setSchoolSettings={setSchoolSettings}
                  currentUser={currentUser}
                  absences={filteredAbsences}
                  showToast={showToast}
                />
              )}
              {activeView === 'certificates' && (
                <CertificatesView 
                  students={filteredStudents} 
                  classes={filteredClasses}
                  templates={filteredTemplates}
                  onUpdateTemplates={(newTemplates) => {
                    const otherSchoolsTemplates = templates.filter(t => t.schoolId !== currentSchoolId);
                    const withSchoolId = newTemplates.map(t => ({ ...t, schoolId: (currentSchoolId !== 'all' ? currentSchoolId : undefined) || t.schoolId || 's1' }));
                    setTemplates([...otherSchoolsTemplates, ...withSchoolId]);
                  }}
                  schoolSettings={schoolSettings}
                  initialStudentId={certInitData.studentId}
                  initialTab={certInitData.tab}
                  initialBulkIds={certInitData.bulkIds}
                  getGrade={getGrade}
                  showToast={showToast}
                  schoolSubsystems={currentSchool?.subsystems}
                />
              )}
              {activeView === 'users' && (
                <UsersView 
                  users={filteredUsers}
                  onAddUser={onAddUser}
                  onUpdateUser={onUpdateUser}
                  onDeleteUser={onDeleteUser}
                  showToast={showToast}
                  currentUser={currentUser}
                  schools={schools}
                  classes={classes}
                  students={students}
                  teachers={teachers}
                />
              )}
              {activeView === 'profile' && (
                <ProfileView 
                  currentUser={currentUser!}
                  users={users}
                  setUsers={setUsers}
                  setCurrentUser={setCurrentUser}
                  showToast={showToast}
                  onUpdateUser={onUpdateUser}
                />
              )}

              {activeView === 'schools' && (
                <SchoolsView 
                  schools={schools}
                  classes={classes}
                  onAddSchool={handleAddSchool}
                  onUpdateSchool={handleUpdateSchool}
                  onDeleteSchool={handleDeleteSchool}
                  users={users}
                  showToast={showToast}
                  currentUser={currentUser}
                />
              )}

              {activeView === 'backup' && (
                <BackupView 
                  onExport={onExportData}
                  onImport={onImportData}
                />
              )}

              {activeView === 'audit' && (
                <AuditView 
                  logs={auditLogs}
                  onClearLogs={() => {
                    setAuditLogs([]);
                    localStorage.removeItem('edugest_audit_logs');
                    showToast('Histórico de auditoria limpo com sucesso', 'success');
                  }}
                />
              )}

              {activeView === 'settings' && (
                <SettingsView 
                  schoolSettings={schoolSettings}
                  showToast={showToast}
                  setSchoolSettings={(newSettings) => {
                    setSchoolSettings(newSettings);
                    safeLocalStorageSetItem('edugest_school_settings', JSON.stringify(newSettings));
                    if (currentSchool) {
                      const targetId = currentSchool.id;
                      const updatedSchools = schools.map(s => s.id === targetId ? {
                        ...s,
                        name: newSettings.nomeEscola,
                        republica: newSettings.republica,
                        governoProvincia: newSettings.governoProvincia,
                        administracaoMunicipal: newSettings.administracaoMunicipal,
                        direccaoMunicipal: newSettings.direccaoMunicipal,
                        anoLectivo: newSettings.anoLectivo,
                        directorName: newSettings.directorName,
                        subdirectorName: newSettings.subdirectorName,
                        logoBase64: newSettings.logoBase64,
                      } : s);
                      setSchools(updatedSchools);
                      safeLocalStorageSetItem('edugest_schools', JSON.stringify(updatedSchools));
                      pushItemToSupabaseWithRetry({
                        type: 'ACTUALIZAR_ESCOLA',
                        data: updatedSchools.find(s => s.id === targetId)
                      }).catch(e => console.error(e));
                    }
                  }}
                  academicYearManager={
                    <AcademicYearManagerPanel
                      school={currentSchool}
                      activeAcademicYear={activeAcademicYear}
                      academicYears={schoolAcademicYears}
                      allClasses={classes}
                      allStudents={students}
                      resolveClassYear={resolveClassYear}
                      resolveStudentYear={resolveStudentYear}
                      getGrade={getGrade}
                      getSubjectsForClass={getSubjectsForClass}
                      calculateAnnual={calculateAnnual}
                      getGradeScale={getGradeScale}
                      onSelectAcademicYear={handleSelectAcademicYear}
                      onCreateAcademicYear={handleCreateAcademicYear}
                      onConfirmRollover={handleConfirmYearRollover}
                      showToast={showToast}
                    />
                  }
                />
              )}
              {activeView === 'calendar' && (
                <CalendarView />
              )}
              {activeView === 'archive' && (
                <ArchiveView />
              )}
              {activeView === 'exams' && (
                <ExamsView 
                  classes={filteredClasses} 
                  students={filteredStudents} 
                  grades={filteredGrades}
                  onUpdateGrades={onUpdateGrades}
                  schoolSettings={schoolSettings}
                  showToast={showToast}
                  currentUser={currentUser}
                />
              )}
              {activeView === 'performance' && (
                <PerformanceView
                  classes={filteredClasses}
                  students={filteredStudents}
                  grades={filteredGrades}
                  getGrade={getGrade}
                  schoolSettings={schoolSettings}
                  schoolSubsystems={currentSchool?.subsystems}
                  currentUser={currentUser}
                  showToast={showToast}
                />
              )}
              {activeView === 'attendance' && (
                <AttendanceView
                  classes={filteredClasses}
                  students={filteredStudents}
                  absences={filteredAbsences}
                  onSaveAbsence={handleSaveAbsence}
                  onDeleteAbsence={handleDeleteAbsence}
                  schoolSettings={schoolSettings}
                  schoolSubsystems={currentSchool?.subsystems}
                  currentUser={currentUser}
                  showToast={showToast}
                />
              )}
              {activeView === 'transfers' && (
                <TransfersView
                  students={filteredStudents}
                  classes={filteredClasses}
                  onUpdateStudent={(s) => {
                    const targetSchoolId = s.schoolId || (currentSchoolId !== 'all' ? currentSchoolId : undefined) || currentUser?.schoolId || (schools[0]?.id || 's1');
                    const updatedStudent: Student = { ...s, schoolId: targetSchoolId };
                    setStudents(prev => prev.map(item => item.id === s.id ? updatedStudent : item));
                    queueSyncAction('ACTUALIZAR_ALUNO', `Estado de transferência de "${s.name}" actualizado para ${s.enrollmentStatus}`, updatedStudent);
                  }}
                  showToast={showToast}
                />
              )}
              {activeView === 'pedagogical-criteria' && (
                <PedagogicalCriteriaView
                  classes={filteredClasses}
                  students={filteredStudents}
                  grades={filteredGrades}
                  getGrade={getGrade}
                  schoolSettings={schoolSettings}
                  currentSchoolId={currentSchoolId !== 'all' ? currentSchoolId : (currentUser?.schoolId || schools[0]?.id || 's1')}
                  schoolSubsystems={currentSchool?.subsystems}
                  currentUser={currentUser}
                  showToast={showToast}
                  onAuditLog={(action, details) => logAuditEvent(action, details)}
                />
              )}
          </div>
        </div>
      </main>

      <AnimatePresence>
        {toast && (
          <Toast 
            message={toast.message} 
            type={toast.type} 
            onClose={() => setToast(null)} 
          />
        )}
      </AnimatePresence>

      <ConfirmDialog 
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        onConfirm={confirmDialog.onConfirm}
        onCancel={confirmDialog.onCancel}
      />

      {/* Offline & Sync Modal */}
      {isSyncModalOpen && (
        <div className="fixed inset-0 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl border border-neutral-100 animate-scale-up">
            {/* Header */}
            <div className="p-6 border-b border-neutral-100 flex items-center justify-between bg-gradient-to-r from-emerald-500/5 to-blue-500/5">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-xl ${isOnline && !isSimulatedOffline ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'}`}>
                  {isOnline && !isSimulatedOffline ? <Wifi size={22} className="animate-pulse" /> : <WifiOff size={22} />}
                </div>
                <div>
                  <h3 className="text-base font-black text-neutral-900">Integração Supabase Cloud</h3>
                  <p className="text-xs text-neutral-500">Tecnologia Offline-First & Sincronização em Tempo Real</p>
                </div>
              </div>
              <button 
                onClick={() => setIsSyncModalOpen(false)}
                className="p-2 text-neutral-400 hover:text-neutral-600 hover:bg-neutral-50 rounded-xl transition-all cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Navigation Tabs */}
            <div className="flex border-b border-neutral-100 px-6 bg-neutral-50/50">
              <button
                onClick={() => setSyncModalTab('status')}
                className={`py-3.5 px-4 text-xs font-black uppercase tracking-wider border-b-2 transition-all cursor-pointer ${
                  syncModalTab === 'status' 
                    ? 'border-emerald-600 text-emerald-700' 
                    : 'border-transparent text-neutral-400 hover:text-neutral-600'
                }`}
              >
                Conectividade & Fila ({syncQueue.length})
              </button>
              <button
                onClick={() => setSyncModalTab('data')}
                className={`py-3.5 px-4 text-xs font-black uppercase tracking-wider border-b-2 transition-all cursor-pointer ${
                  syncModalTab === 'data' 
                    ? 'border-emerald-600 text-emerald-700' 
                    : 'border-transparent text-neutral-400 hover:text-neutral-600'
                }`}
              >
                Transferência de Dados
              </button>
              <button
                onClick={() => setSyncModalTab('sql')}
                className={`py-3.5 px-4 text-xs font-black uppercase tracking-wider border-b-2 transition-all cursor-pointer ${
                  syncModalTab === 'sql' 
                    ? 'border-emerald-600 text-emerald-700' 
                    : 'border-transparent text-neutral-400 hover:text-neutral-600'
                }`}
              >
                Script SQL (Supabase)
              </button>
            </div>

            {/* Content */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1">
              {syncModalTab === 'status' && (
                <>
                  {/* Connection Toggle Panel */}
                  <div className="p-5 bg-neutral-50 rounded-3xl border border-neutral-200/80 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-black text-neutral-400 uppercase tracking-wider">Simulador de Conectividade</h4>
                        <p className="text-sm font-bold text-neutral-800 mt-1">
                          Estado: {isOnline && !isSimulatedOffline ? (
                            <span className="text-emerald-600 font-black">LIGADO À INTERNET (Nuvem Activa)</span>
                          ) : (
                            <span className="text-amber-600 font-black">OFFLINE (Modo Local Seguro)</span>
                          )}
                        </p>
                      </div>
                      {/* Custom Toggle Switch */}
                      <label className="relative inline-flex items-center cursor-pointer select-none">
                        <input 
                          type="checkbox" 
                          checked={!isSimulatedOffline}
                          onChange={(e) => {
                            const newOnlineState = !e.target.checked;
                            setIsSimulatedOffline(newOnlineState);
                            showToast(newOnlineState ? 'Modo Offline Simulado Activo' : 'Ligação restaurada, a reconectar...', 'info');
                          }}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-neutral-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                      </label>
                    </div>
                    <p className="text-xs text-neutral-500 leading-relaxed">
                      Use o interruptor acima para simular a perda de ligação à Internet. Quando estiver Offline, todas as suas ações (matrículas, pautas, pagamentos) serão guardadas de forma segura localmente no navegador e enviadas automaticamente quando voltar Online.
                    </p>
                  </div>

                  {/* Sync Queue List */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-black text-neutral-400 uppercase tracking-wider">Fila de Alterações Locais ({syncQueue.length})</h4>
                      {syncQueue.length > 0 && (
                        <button 
                          onClick={() => {
                            confirmAction(
                              'Limpar Fila de Alterações',
                              'Tem a certeza de que deseja limpar a fila local? Todas as alterações feitas offline serão descartadas permanentemente.',
                              () => {
                                setSyncQueue([]);
                                localStorage.removeItem('edugest_sync_queue');
                                showToast('Fila de alterações limpa', 'warning');
                              }
                            );
                          }}
                          className="text-[10px] font-black text-rose-600 hover:underline uppercase tracking-wider cursor-pointer"
                        >
                          Limpar Fila
                        </button>
                      )}
                    </div>

                    {syncQueue.length > 0 ? (
                      <div className="border border-neutral-100 rounded-3xl divide-y divide-neutral-100 max-h-48 overflow-y-auto">
                        {syncQueue.map((item) => (
                          <div key={item.id} className="p-3.5 flex items-center justify-between bg-white hover:bg-neutral-50/50 transition-colors">
                            <div className="space-y-1">
                              <p className="text-xs font-bold text-neutral-800">{item.description}</p>
                              <div className="flex items-center gap-2">
                                <span className="text-[9px] font-black bg-neutral-100 text-neutral-600 px-1.5 py-0.5 rounded-md uppercase">
                                  {item.type}
                                </span>
                                <span className="text-[10px] text-neutral-400 font-medium">
                                  {item.timestamp}
                                </span>
                              </div>
                            </div>
                            <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-6 bg-emerald-50/50 border border-emerald-100/80 rounded-3xl text-center space-y-2">
                        <CheckCircle2 size={32} className="text-emerald-500 mx-auto" />
                        <p className="text-xs font-bold text-emerald-800">Tudo Sincronizado!</p>
                        <p className="text-[11px] text-emerald-600">Todas as operações estão gravadas em segurança na base de dados central do Supabase.</p>
                      </div>
                    )}
                  </div>
                </>
              )}

              {syncModalTab === 'data' && (
                <div className="space-y-5">
                  <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-3xl">
                    <p className="text-xs font-bold text-emerald-800">Conexão Estabelecida com o Supabase</p>
                    <p className="text-[11px] text-emerald-600 mt-0.5">URL: {SUPABASE_URL}</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Export Card */}
                    <div className="p-5 bg-white border border-neutral-200/80 rounded-3xl space-y-3 shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
                      <div className="space-y-2">
                        <div className="p-2 w-max bg-blue-50 text-blue-600 rounded-xl">
                          <Upload size={18} />
                        </div>
                        <h4 className="text-sm font-black text-neutral-900">Exportar para o Supabase</h4>
                        <p className="text-xs text-neutral-500 leading-relaxed">
                          Semeia todo o armazenamento local atual (escolas, turmas, alunos, notas, despesas e pagamentos) diretamente para as tabelas no Supabase.
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          confirmAction(
                            'Sincronizar e Exportar tudo',
                            'Esta ação irá enviar todos os seus dados locais para o Supabase, integrando com as tabelas na nuvem. Deseja continuar?',
                            handleExportAllToSupabase
                          );
                        }}
                        disabled={isSyncing}
                        className="w-full mt-2 py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-black text-xs transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        <Upload size={12} />
                        <span>Semeador (Exportar Tudo)</span>
                      </button>
                    </div>

                    {/* Import Card */}
                    <div className="p-5 bg-white border border-neutral-200/80 rounded-3xl space-y-3 shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
                      <div className="space-y-2">
                        <div className="p-2 w-max bg-emerald-50 text-emerald-600 rounded-xl">
                          <Download size={18} />
                        </div>
                        <h4 className="text-sm font-black text-neutral-900">Importar do Supabase</h4>
                        <p className="text-xs text-neutral-500 leading-relaxed">
                          Puxa e atualiza todo o seu painel de administração local com os dados reais salvos no seu banco de dados relacional em nuvem.
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          confirmAction(
                            'Importar todos os dados',
                            'Tem a certeza de que deseja carregar os dados do Supabase? Isto irá atualizar os dados no seu navegador para corresponder à nuvem.',
                            handleImportAllFromSupabase
                          );
                        }}
                        disabled={isSyncing}
                        className="w-full mt-2 py-2 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        <Download size={12} />
                        <span>Sincronizar (Importar Tudo)</span>
                      </button>
                    </div>

                    {/* Clear All Database Data (Começar do Zero) */}
                    <div className="p-5 bg-rose-50/50 border border-rose-200 rounded-3xl space-y-3 shadow-sm hover:shadow-md transition-all flex flex-col justify-between sm:col-span-2">
                      <div className="space-y-2">
                        <div className="p-2 w-max bg-rose-100 text-rose-600 rounded-xl">
                          <Trash2 size={18} />
                        </div>
                        <h4 className="text-sm font-black text-rose-950">Limpar Banco de Dados (Recomeçar do Zero)</h4>
                        <p className="text-xs text-rose-800 leading-relaxed">
                          Esta ação irá <span className="font-bold">eliminar permanentemente</span> todos os dados de escolas, turmas, alunos, professores, pautas, pagamentos e despesas tanto no Supabase quanto localmente neste navegador. Use esta opção para iniciar novos cadastros do zero.
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          confirmAction(
                            'LIMPAR BANCO DE DADOS E DADOS LOCAIS',
                            'ATENÇÃO EXTREMA: Esta acção é irreversível! Irá apagar todos os dados de escolas, turmas, alunos e demais registos na base de dados do Supabase e no armazenamento local deste navegador. Deseja prosseguir?',
                            handleClearAllSupabaseData
                          );
                        }}
                        disabled={isSyncing}
                        className="w-full mt-2 py-2 px-4 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-black text-xs transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-sm"
                      >
                        <Trash2 size={12} />
                        <span>Limpar Toda a Base de Dados (Remoto + Local)</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {syncModalTab === 'sql' && (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <h4 className="text-xs font-black text-neutral-800 uppercase tracking-wider">Passo Único: Configuração SQL no Supabase</h4>
                    <p className="text-[11px] text-neutral-500 leading-relaxed">
                      Para que as operações em nuvem funcionem perfeitamente, copie o código abaixo e execute-o na aba <span className="font-bold">SQL Editor</span> no painel do seu projeto do Supabase. Isso criará todas as tabelas com suporte relacional e as regras de segurança apropriadas.
                    </p>
                  </div>

                  <div className="relative">
                    <pre className="p-4 bg-neutral-900 text-neutral-200 text-[10px] font-mono rounded-2xl max-h-56 overflow-y-auto whitespace-pre leading-relaxed select-text border border-neutral-800">
                      {SUPABASE_SQL_SCHEMA}
                    </pre>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(SUPABASE_SQL_SCHEMA);
                        showToast('Script SQL copiado para a área de transferência!', 'success');
                      }}
                      className="absolute top-3 right-3 p-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 hover:text-white rounded-xl transition-all cursor-pointer border border-neutral-700 active:scale-95 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider"
                      title="Copiar Script"
                    >
                      <Copy size={12} />
                      <span>Copiar</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 bg-neutral-50 border-t border-neutral-100 flex items-center justify-end gap-3">
              <button 
                onClick={() => setIsSyncModalOpen(false)}
                className="px-4 py-2.5 bg-white border border-neutral-200 text-neutral-700 rounded-2xl font-bold text-xs hover:bg-neutral-50 transition-all cursor-pointer"
              >
                Fechar
              </button>
              {syncQueue.length > 0 && syncModalTab === 'status' && (
                <button 
                  onClick={async () => {
                    if (!isOnline || isSimulatedOffline) {
                      showToast('Impossível sincronizar. Ligue-se à internet primeiro!', 'error');
                      return;
                    }
                    setIsSyncing(true);
                    showToast('Sincronização manual iniciada...', 'info');
                    
                    const cleanQueue = validateAndCleanSyncQueue(syncQueue);
                    if (cleanQueue.length !== syncQueue.length) {
                      setSyncQueue(cleanQueue);
                      safeLocalStorageSetItem('edugest_sync_queue', JSON.stringify(cleanQueue));
                    }

                    let successCount = 0;
                    const failedItems = [];
                    
                    for (const item of cleanQueue) {
                      try {
                        await pushItemToSupabaseWithRetry({ type: item.type, data: item.data }, 3, 1000, 8000);
                        successCount++;
                      } catch (e) {
                        console.error(`Erro na sincronização manual para o item ${item.id}:`, e);
                        failedItems.push(item);
                      }
                    }
                    
                    setSyncQueue(failedItems);
                    setIsSyncing(false);
                    
                    if (failedItems.length > 0) {
                      safeLocalStorageSetItem('edugest_sync_queue', JSON.stringify(failedItems));
                      showToast(`Sincronização parcial: ${failedItems.length} restantes.`, 'warning');
                      setSyncRetryCount(prev => prev + 1);
                    } else {
                      safeLocalStorageRemoveItem('edugest_sync_queue');
                      showToast('Todos os dados sincronizados com sucesso!', 'success');
                      setSyncRetryCount(0);
                    }
                  }}
                  disabled={isSyncing || !isOnline || isSimulatedOffline}
                  className="px-4 py-2.5 bg-emerald-600 text-white rounded-2xl font-black text-xs hover:bg-emerald-700 transition-all active:scale-95 disabled:opacity-50 disabled:pointer-events-none flex items-center gap-2 cursor-pointer shadow-md shadow-emerald-200"
                >
                  {isSyncing ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>Sincronizando...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw size={14} />
                      <span>Sincronizar Agora ({syncQueue.length})</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// --- Custom Feedback Components ---

function Toast({ message, type, onClose }: { message: string, type: 'success' | 'error' | 'info' | 'warning', onClose: () => void }) {
  const icons = {
    success: <CheckCircle2 className="text-emerald-500" size={20} />,
    error: <XCircle className="text-rose-500" size={20} />,
    info: <Info className="text-blue-500" size={20} />,
    warning: <AlertCircle className="text-amber-500" size={20} />
  };

  const bgColors = {
    success: "bg-emerald-50 border-emerald-100",
    error: "bg-rose-50 border-rose-100",
    info: "bg-blue-50 border-blue-100",
    warning: "bg-amber-50 border-amber-100"
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 50, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
      className={cn(
        "fixed bottom-8 right-8 z-[100] p-4 rounded-2xl border shadow-2xl flex items-center gap-4 min-w-[300px] max-w-md",
        bgColors[type]
      )}
    >
      <div className="flex-shrink-0">
        {icons[type]}
      </div>
      <p className="text-sm font-bold text-neutral-800 flex-1">{message}</p>
      <button 
        onClick={onClose}
        className="text-neutral-400 hover:text-neutral-600 transition-colors"
      >
        <X size={18} />
      </button>
    </motion.div>
  );
}

function ConfirmDialog({ isOpen, title, message, onConfirm, onCancel }: { 
  isOpen: boolean, 
  title: string, 
  message: string, 
  onConfirm: () => void, 
  onCancel: () => void 
}) {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onCancel}
            className="absolute inset-0 bg-neutral-900/60 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="relative bg-white rounded-[32px] shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="p-8">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-6">
                <AlertCircle size={24} />
              </div>
              <h3 className="text-2xl font-black text-neutral-900 tracking-tight mb-2">{title}</h3>
              <p className="text-neutral-500 font-bold leading-relaxed">{message}</p>
            </div>
            <div className="p-6 bg-neutral-50 flex items-center justify-end gap-3">
              <button
                onClick={onCancel}
                className="px-6 py-3 rounded-xl font-black text-neutral-600 hover:bg-neutral-100 transition-all"
              >
                Cancelar
              </button>
              <button
                onClick={onConfirm}
                className="px-8 py-3 rounded-xl font-black bg-rose-600 text-white shadow-lg shadow-rose-200 hover:bg-rose-700 transition-all active:scale-95"
              >
                Confirmar
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function ListsView({ classes, students, selectedClassId, onClassChange, setActiveView, schoolSettings, setSchoolSettings, onEditStudent, onDeleteStudent, onExportPDF }: { 
  classes: Class[], 
  students: Student[],
  selectedClassId: string,
  onClassChange: (id: string) => void,
  setActiveView: (view: View) => void,
  schoolSettings: SchoolSettings,
  setSchoolSettings: (s: SchoolSettings) => void,
  onEditStudent?: (s: Student) => void,
  onDeleteStudent?: (id: string) => void,
  onExportPDF?: (cls: Class, paperSize?: 'A4' | 'A3' | 'A5') => void
} ) {
  const [searchTerm, setSearchTerm] = useState('');
  const [paperSize, setPaperSize] = useState<'A4' | 'A3' | 'A5'>('A4');
  const currentClassId = selectedClassId || classes[0]?.id || '';

  const selectedClass = classes.find(c => c.id === currentClassId);
  const classStudents = students
    .filter(s => s.classId === currentClassId)
    .filter(s => s.name.toLowerCase().includes(searchTerm.toLowerCase()) || s.bi.toLowerCase().includes(searchTerm.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));

  const calculateAge = (birthDate: string): number | string => {
    if (!birthDate) return '-';
    const today = new Date();
    const birth = new Date(birthDate);
    if (isNaN(birth.getTime())) return '-';
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    return age;
  };

  const exportToExcel = () => {
    if (!selectedClass) return;
    const data = classStudents.map((s, i) => ({
      'Nº': i + 1,
      'Nome Completo': s.name,
      'Gênero': s.gender,
      'Idade': calculateAge(s.birthDate),
      'BI': s.bi,
      'Estado': s.enrollmentStatus
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Lista de Alunos');
    XLSX.writeFile(wb, `Lista_${selectedClass.name}.xlsx`);
  };

  const config = {
    A3: {
      cardMaxW: "max-w-5xl",
      tableHeaderPadding: "px-4 py-4 sm:py-5 print:py-2.5 print:px-3",
      tableCellPadding: "px-4 py-3 sm:py-4 print:px-3 print:py-1.5",
      fontSize: "text-base print:text-[11px]",
      headerTitleSize: "text-2xl sm:text-3xl print:text-2xl",
      metaLabelSize: "text-[9px] print:text-[10px]",
      metaValueSize: "text-sm print:text-base",
      badgeSize: "print:border print:px-2 print:py-0.5 print:text-[9.5px]",
      sigLineSize: "text-sm print:text-[11px]",
      sigTitleSize: "text-base print:text-[12px]"
    },
    A4: {
      cardMaxW: "max-w-4xl",
      tableHeaderPadding: "px-4 py-4 print:py-1 print:px-2",
      tableCellPadding: "px-4 py-3 sm:py-4 print:px-2 print:py-0.5",
      fontSize: "text-sm print:text-[8.5px]",
      headerTitleSize: "text-2xl sm:text-3xl print:text-lg",
      metaLabelSize: "text-[9px] print:text-[9px]",
      metaValueSize: "text-sm print:text-xs",
      badgeSize: "print:border print:px-1 print:py-0 print:text-[7.5px]",
      sigLineSize: "text-xs print:text-[9px]",
      sigTitleSize: "text-sm print:text-[10px]"
    },
    A5: {
      cardMaxW: "max-w-2xl",
      tableHeaderPadding: "px-4 py-3 print:py-0.5 print:px-1.5",
      tableCellPadding: "px-4 py-2 print:px-1.5 print:py-0.5",
      fontSize: "text-xs print:text-[6.5px]",
      headerTitleSize: "text-xl sm:text-2xl print:text-xs",
      metaLabelSize: "text-[8px] print:text-[7px]",
      metaValueSize: "text-xs print:text-[8.5px]",
      badgeSize: "print:border print:px-0.5 print:py-0 print:text-[5.5px]",
      sigLineSize: "text-[9px] print:text-[6.5px]",
      sigTitleSize: "text-[10px] print:text-[7px]"
    }
  }[paperSize];

  return (
    <div className="space-y-8 print:space-y-0 print:p-0 print:m-0">
      <style>{`
        @media print {
          @page {
            size: ${paperSize.toLowerCase()} portrait !important;
            margin: ${paperSize === 'A5' ? '8mm' : paperSize === 'A3' ? '15mm' : '10mm'} !important;
          }
          .print-sheet-container {
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            border: none !important;
          }
          /* Custom size adaptations for printing */
          ${paperSize === 'A3' ? `
            .print-sheet-container, .print-sheet-container * {
              font-size: 11pt !important;
            }
            .print-sheet-container h2 {
              font-size: 18pt !important;
            }
            .print-sheet-container h1,
            .print-sheet-container h3,
            .print-sheet-container h4,
            .print-sheet-container h5 {
              font-size: 12pt !important;
            }
            .print-sheet-container table th {
              font-size: 11pt !important;
              padding: 10px 12px !important;
            }
            .print-sheet-container table td {
              font-size: 11pt !important;
              padding: 8px 12px !important;
            }
            .print-sheet-container img {
              width: 22mm !important;
              height: 22mm !important;
            }
          ` : ''}
          ${paperSize === 'A5' ? `
            .print-sheet-container, .print-sheet-container * {
              font-size: 6.5pt !important;
            }
            .print-sheet-container h2 {
              font-size: 9.5pt !important;
            }
            .print-sheet-container h1,
            .print-sheet-container h3,
            .print-sheet-container h4,
            .print-sheet-container h5 {
              font-size: 7.5pt !important;
            }
            .print-sheet-container table th {
              font-size: 6.5pt !important;
              padding: 2px 4px !important;
            }
            .print-sheet-container table td {
              font-size: 6.5pt !important;
              padding: 2px 4px !important;
            }
            .print-sheet-container img {
              width: 11mm !important;
              height: 11mm !important;
            }
          ` : ''}
        }
      `}</style>

      <div className="flex flex-col xl:flex-row items-center justify-between gap-4 bg-white p-6 rounded-[32px] border border-neutral-200 shadow-sm no-print print:hidden">
        <div className="flex flex-col sm:flex-row items-center gap-4 w-full xl:w-auto">
          <div className="flex items-center gap-4 w-full sm:w-auto">
            <button 
              onClick={() => setActiveView('classes')}
              className="p-3 bg-white border border-neutral-200 rounded-2xl text-neutral-400 hover:text-emerald-600 hover:border-emerald-100 transition-all active:scale-95"
            >
              <ChevronRight className="rotate-180" size={20} />
            </button>
            <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center text-emerald-600 border border-emerald-100">
              <Layers size={24} />
            </div>
            <div className="flex-1">
              <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Seleccionar Turma</p>
              <select 
                value={currentClassId}
                onChange={(e) => onClassChange(e.target.value)}
                className="w-full sm:w-64 bg-transparent font-black text-neutral-900 outline-none appearance-none cursor-pointer"
              >
                {classes.map(c => (
                  <option key={c.id} value={c.id}>{c.name} - {c.level}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="relative w-full sm:w-auto">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={16} />
            <input 
              type="text" 
              placeholder="Pesquisar na lista..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-11 pr-4 py-3 bg-neutral-50 border border-neutral-100 rounded-2xl text-xs font-bold w-full sm:w-64 outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3 w-full xl:w-auto">
          <div className="flex items-center gap-1.5 bg-neutral-100/80 p-1.5 rounded-2xl border border-neutral-200/50 w-full sm:w-auto justify-between sm:justify-start">
            <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest pl-2">Tamanho:</span>
            {(['A4', 'A3', 'A5'] as const).map((size) => (
              <button
                key={size}
                onClick={() => setPaperSize(size)}
                className={cn(
                  "px-3.5 py-1.5 text-xs font-black rounded-xl transition-all active:scale-95",
                  paperSize === size
                    ? "bg-white text-emerald-600 shadow-sm border border-neutral-200/20"
                    : "text-neutral-500 hover:text-neutral-900"
                )}
              >
                {size}
              </button>
            ))}
          </div>

          <div className="flex gap-2 w-full sm:w-auto">
            <button 
              onClick={() => window.print()}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-3 bg-white border border-neutral-200 text-neutral-700 rounded-2xl font-bold text-xs hover:bg-neutral-50 transition-all active:scale-95 shadow-sm"
            >
              <Printer size={16} />
              Imprimir
            </button>
            {onExportPDF && selectedClass && (
              <button 
                onClick={() => onExportPDF(selectedClass, paperSize)}
                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-3 bg-emerald-600 text-white rounded-2xl font-bold text-xs hover:bg-emerald-700 transition-all active:scale-95 shadow-sm"
              >
                <FileDown size={16} />
                PDF ({paperSize})
              </button>
            )}
            <button 
              onClick={exportToExcel}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-3 bg-neutral-900 text-white rounded-2xl font-bold text-xs hover:bg-neutral-800 transition-all active:scale-95 shadow-sm"
            >
              <FileSpreadsheet size={16} />
              Excel
            </button>
          </div>
        </div>
      </div>

      {selectedClass ? (
        <div className={cn(
          "bg-white rounded-[40px] border border-neutral-200 shadow-sm overflow-hidden p-8 sm:p-12 print:p-0 print:border-none print:shadow-none print:mx-auto print-sheet-container transition-all duration-300",
          config.cardMaxW
        )}>
          <OfficialHeader 
            settings={schoolSettings} 
            setSettings={setSchoolSettings} 
            extraInfo={{ classe: selectedClass.level, periodo: selectedClass.shift }}
          />
          <div className="border-b border-neutral-200 bg-neutral-50/50 rounded-2xl p-6 mb-6 print:bg-transparent print:p-2 print:mb-4 print:border-b">
            <div className="text-center space-y-3 print:space-y-1">
              <h2 className={cn("font-black text-neutral-900 tracking-tight uppercase", config.headerTitleSize)}>Lista Nominal de Alunos</h2>
              
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-center max-w-4xl mx-auto border-t border-neutral-200 pt-3 mt-2 print:pt-1 print:gap-2 print:border-t">
                <div>
                  <p className={cn("font-black text-neutral-400 uppercase tracking-wider", config.metaLabelSize)}>Turma</p>
                  <p className={cn("font-black text-neutral-800 uppercase", config.metaValueSize)}>{selectedClass.name}</p>
                </div>
                <div>
                  <p className={cn("font-black text-neutral-400 uppercase tracking-wider", config.metaLabelSize)}>Classe</p>
                  <p className={cn("font-black text-neutral-800 uppercase", config.metaValueSize)}>{selectedClass.level}</p>
                </div>
                <div>
                  <p className={cn("font-black text-neutral-400 uppercase tracking-wider", config.metaLabelSize)}>Ano Lectivo</p>
                  <p className={cn("font-black text-neutral-800 uppercase", config.metaValueSize)}>{schoolSettings.anoLectivo}</p>
                </div>
                <div>
                  <p className={cn("font-black text-neutral-400 uppercase tracking-wider", config.metaLabelSize)}>Sala</p>
                  <p className={cn("font-black text-neutral-800 uppercase", config.metaValueSize)}>{selectedClass.room || 'N/A'}</p>
                </div>
                <div>
                  <p className={cn("font-black text-emerald-600 uppercase tracking-wider", config.metaLabelSize)}>Total Matriculados</p>
                  <p className={cn("font-black text-emerald-700 uppercase", config.metaValueSize)}>{classStudents.length} Alunos</p>
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto w-full print:p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[600px] print:min-w-0">
                <thead>
                  <tr className="border-b-2 border-neutral-900 print:border-b">
                    <th className={cn("text-[10px] font-black text-neutral-900 uppercase tracking-widest w-16", config.tableHeaderPadding)}>Nº</th>
                    <th className={cn("text-[10px] font-black text-neutral-900 uppercase tracking-widest", config.tableHeaderPadding)}>Nome Completo</th>
                    <th className={cn("text-[10px] font-black text-neutral-900 uppercase tracking-widest w-24 text-center sm:text-left", config.tableHeaderPadding)}>Gênero</th>
                    <th className={cn("text-[10px] font-black text-neutral-900 uppercase tracking-widest w-24 text-center sm:text-left", config.tableHeaderPadding)}>Idade</th>
                    <th className={cn("text-[10px] font-black text-neutral-900 uppercase tracking-widest w-40", config.tableHeaderPadding)}>Documento BI</th>
                    <th className={cn("text-[10px] font-black text-neutral-900 uppercase tracking-widest w-32", config.tableHeaderPadding)}>Estado</th>
                    {(onEditStudent || onDeleteStudent) && <th className="px-4 py-4 text-[10px] font-black text-neutral-900 uppercase tracking-widest print:hidden w-24">Acções</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 print:divide-neutral-200">
                  {classStudents.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-12 text-sm font-bold text-neutral-400">
                        Nenhum aluno registado nesta turma.
                      </td>
                    </tr>
                  ) : (
                    classStudents.map((student, index) => (
                      <tr key={student.id} className="hover:bg-neutral-50 transition-colors border-b border-neutral-100 print:border-neutral-200">
                        <td className={cn("font-black text-neutral-400", config.tableCellPadding, config.fontSize)}>{index + 1}</td>
                        <td className={cn("font-bold text-neutral-900 uppercase tracking-tight", config.tableCellPadding, config.fontSize)}>{student.name}</td>
                        <td className={cn("font-bold text-neutral-500 text-center sm:text-left", config.tableCellPadding, config.fontSize)}>{student.gender}</td>
                        <td className={cn("font-bold text-neutral-500 text-center sm:text-left", config.tableCellPadding, config.fontSize)}>{calculateAge(student.birthDate)}</td>
                        <td className={cn("font-mono font-bold text-neutral-400", config.tableCellPadding, config.fontSize)}>{student.bi || '-'}</td>
                        <td className={config.tableCellPadding}>
                          <span className={cn(
                            "px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest print:border",
                            student.enrollmentStatus === 'Confirmado' ? "bg-emerald-100 text-emerald-700 print:bg-transparent print:text-emerald-800 print:border-emerald-300" :
                            student.enrollmentStatus === 'Matriculado' ? "bg-blue-100 text-blue-700 print:bg-transparent print:text-blue-800 print:border-blue-300" :
                            student.enrollmentStatus === 'Pendente' ? "bg-amber-100 text-amber-700 print:bg-transparent print:text-amber-800 print:border-amber-300" :
                            "bg-rose-100 text-rose-700 print:bg-transparent print:text-rose-800 print:border-rose-300",
                            config.badgeSize
                          )}>
                            {student.enrollmentStatus}
                          </span>
                        </td>
                        {(onEditStudent || onDeleteStudent) && (
                          <td className="px-4 py-3 sm:py-4 print:hidden">
                            <div className="flex gap-2">
                              {onEditStudent && (
                                <button 
                                  onClick={() => onEditStudent(student)}
                                  className="p-2 bg-neutral-100 text-neutral-600 hover:bg-blue-600 hover:text-white rounded-xl transition-all active:scale-95 shadow-sm"
                                  title="Editar Aluno"
                                >
                                  <Edit size={14} />
                                </button>
                              )}
                              {onDeleteStudent && (
                                <button 
                                  onClick={() => onDeleteStudent(student.id)}
                                  className="p-2 bg-neutral-100 text-neutral-600 hover:bg-rose-600 hover:text-white rounded-xl transition-all active:scale-95 shadow-sm"
                                  title="Eliminar Aluno"
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Espaço de Assinaturas e Data */}
          <div className={cn("mt-10 pt-8 border-t border-neutral-100 print:mt-6 print:pt-4 space-y-6 px-4 sm:px-6 lg:px-8", config.sigLineSize)}>
            <div className="flex justify-end text-neutral-800 font-bold uppercase tracking-wide">
              <span>Em _________________________, aos _____ de _________________ de 20____</span>
            </div>
            
            <div className="grid grid-cols-3 gap-6 text-center mt-6 print:grid-cols-3">
              <div className="flex flex-col items-center">
                <span className={cn("font-black text-neutral-900 uppercase tracking-wider", config.sigTitleSize)}>O Professor</span>
                <div className="w-full max-w-[200px] border-b border-dashed border-neutral-300 mt-12 print:mt-8"></div>
                <span className="text-neutral-400 mt-2 font-medium">(Assinatura legível)</span>
              </div>
              <div className="flex flex-col items-center">
                <span className={cn("font-black text-neutral-900 uppercase tracking-wider", config.sigTitleSize)}>O Subdirector Pedagógico</span>
                <div className="w-full max-w-[200px] border-b border-dashed border-neutral-300 mt-12 print:mt-8"></div>
                {schoolSettings.subdirectorName && (
                  <span className="font-bold text-neutral-900 uppercase mt-2 text-xs print:text-[9px]">{schoolSettings.subdirectorName}</span>
                )}
                <span className={cn("text-neutral-400 font-medium", schoolSettings.subdirectorName ? "mt-0.5" : "mt-2")}>(Assinatura legível)</span>
              </div>
              <div className="flex flex-col items-center">
                <span className={cn("font-black text-neutral-900 uppercase tracking-wider", config.sigTitleSize)}>O Director da Escola</span>
                <div className="w-full max-w-[200px] border-b border-dashed border-neutral-300 mt-12 print:mt-8"></div>
                {schoolSettings.directorName && (
                  <span className="font-bold text-neutral-900 uppercase mt-2 text-xs print:text-[9px]">{schoolSettings.directorName}</span>
                )}
                <span className={cn("text-neutral-400 font-medium", schoolSettings.directorName ? "mt-0.5" : "mt-2")}>(Assinatura legível)</span>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8 bg-neutral-50 border-t border-neutral-100 flex flex-col sm:flex-row items-center justify-between gap-4 no-print print:hidden">
            <div className="text-xs font-bold text-neutral-400 uppercase tracking-widest">
              Total de Alunos: {classStudents.length}
            </div>
            <div className="text-[10px] font-black text-neutral-300 uppercase tracking-widest">
              B.A GestEscola • Sistema de Gestão Escolar
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white p-20 rounded-[40px] border border-neutral-200 text-center">
          <p className="text-neutral-400 font-bold">Nenhuma turma seleccionada</p>
        </div>
      )}
    </div>
  );
}

interface SchoolSettings {
  republica: string;
  governoProvincia: string;
  administracaoMunicipal: string;
  direccaoMunicipal: string;
  nomeEscola: string;
  anoLectivo: string;
  directorName?: string;
  subdirectorName?: string;
  customLevels?: string[];
  logoBase64?: string;
}

const getImageFormat = (dataUrl: string | null): 'PNG' | 'JPEG' | 'WEBP' => {
  if (!dataUrl) return 'PNG';
  if (dataUrl.includes('image/jpeg') || dataUrl.includes('image/jpg')) return 'JPEG';
  if (dataUrl.includes('image/webp')) return 'WEBP';
  return 'PNG';
};

const loadAngolaInsignia = (customLogo?: string): Promise<string | null> => {
  if (customLogo) {
    return Promise.resolve(customLogo);
  }
  try {
    const saved = localStorage.getItem('edugest_school_settings');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.logoBase64) {
        return Promise.resolve(parsed.logoBase64);
      }
    }
  } catch (e) {
    console.error(e);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = ANGOLA_INSIGNIA_URL;
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width || 300;
        canvas.height = img.naturalHeight || img.height || 300;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        } else {
          resolve(ANGOLA_INSIGNIA_URL);
        }
      } catch (e) {
        resolve(ANGOLA_INSIGNIA_URL);
      }
    };
    img.onerror = () => {
      const fallbackImg = new Image();
      fallbackImg.crossOrigin = 'anonymous';
      fallbackImg.src = ANGOLA_INSIGNIA_FALLBACK;
      fallbackImg.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = fallbackImg.naturalWidth || fallbackImg.width || 300;
          canvas.height = fallbackImg.naturalHeight || fallbackImg.height || 300;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(fallbackImg, 0, 0);
            resolve(canvas.toDataURL('image/png'));
          } else {
            resolve(ANGOLA_INSIGNIA_FALLBACK);
          }
        } catch {
          resolve(ANGOLA_INSIGNIA_FALLBACK);
        }
      };
      fallbackImg.onerror = () => resolve(null);
    };
  });
};

function OfficialHeader({ settings, setSettings, className, extraInfo }: { 
  settings: SchoolSettings, 
  setSettings?: (s: SchoolSettings) => void,
  className?: string,
  extraInfo?: { classe?: string, periodo?: string }
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [localSettings, setLocalSettings] = useState(settings);

  useEffect(() => {
    setLocalSettings(settings);
  }, [settings]);

  const handleSave = () => {
    if (setSettings) setSettings(localSettings);
    setIsEditing(false);
  };

  return (
    <div className={cn("text-center space-y-1 mb-8 print:mb-4", className)}>
      <div className="relative group inline-block w-full">
        {isEditing ? (
          <div className="space-y-2 bg-neutral-50 p-4 rounded-2xl border border-neutral-200 no-print">
            <div className="flex justify-center mb-2">
              <img 
                src={localSettings.logoBase64 || ANGOLA_INSIGNIA_URL} 
                alt="Logomarca" 
                className="w-14 h-14 object-contain"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = ANGOLA_INSIGNIA_FALLBACK;
                }}
              />
            </div>
            <input 
              className="w-full text-center bg-white border border-neutral-200 rounded-lg py-1 px-2 text-[12px] font-black"
              value={localSettings.republica}
              onChange={e => setLocalSettings({...localSettings, republica: e.target.value})}
              placeholder="República"
            />
            <input 
              className="w-full text-center bg-white border border-neutral-200 rounded-lg py-1 px-2 text-[12px] font-black"
              value={localSettings.governoProvincia}
              onChange={e => setLocalSettings({...localSettings, governoProvincia: e.target.value})}
              placeholder="Governo Provincial"
            />
            <input 
              className="w-full text-center bg-white border border-neutral-200 rounded-lg py-1 px-2 text-[12px] font-black"
              value={localSettings.administracaoMunicipal}
              onChange={e => setLocalSettings({...localSettings, administracaoMunicipal: e.target.value})}
              placeholder="Administração Municipal"
            />
            <input 
              className="w-full text-center bg-white border border-neutral-200 rounded-lg py-1 px-2 text-[12px] font-black"
              value={localSettings.direccaoMunicipal}
              onChange={e => setLocalSettings({...localSettings, direccaoMunicipal: e.target.value})}
              placeholder="Direcção Municipal"
            />
            <input 
              className="w-full text-center bg-white border border-neutral-200 rounded-lg py-1 px-2 text-[12px] font-black"
              value={localSettings.nomeEscola}
              onChange={e => setLocalSettings({...localSettings, nomeEscola: e.target.value})}
              placeholder="Nome da Escola"
            />
            <input 
              className="w-full text-center bg-white border border-neutral-200 rounded-lg py-1 px-2 text-[12px] font-black"
              value={localSettings.anoLectivo}
              onChange={e => setLocalSettings({...localSettings, anoLectivo: e.target.value})}
              placeholder="Ano Lectivo"
            />
            <button 
              onClick={handleSave}
              className="bg-neutral-900 text-white px-4 py-1.5 rounded-lg text-xs font-black w-full"
            >
              Guardar Cabeçalho
            </button>
          </div>
        ) : (
          <div className="cursor-pointer hover:bg-neutral-50 p-4 print:p-0 rounded-xl transition-colors relative" onClick={() => setSettings && setIsEditing(true)}>
            <div className="flex justify-center mb-4 print:mb-2">
              <img 
                src={settings.logoBase64 || ANGOLA_INSIGNIA_URL} 
                alt={settings.logoBase64 ? "Logomarca da Escola" : "Insígnia da República de Angola"} 
                className="w-16 h-16 print:w-14 print:h-14 object-contain drop-shadow-sm"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = ANGOLA_INSIGNIA_FALLBACK;
                }}
              />
            </div>
            <div className="space-y-0.5 text-[12px] print:text-[10px] font-bold text-neutral-900 uppercase text-center w-full mx-auto">
              <h1 className="tracking-widest text-center">{settings.republica}</h1>
              <h2 className="tracking-widest text-center">{settings.governoProvincia}</h2>
              <h3 className="tracking-widest text-center">{settings.administracaoMunicipal}</h3>
              <h4 className="tracking-widest text-center">{settings.direccaoMunicipal}</h4>
              <h5 className="tracking-widest text-center mx-auto">{settings.nomeEscola}</h5>
            </div>
            <div className="flex items-center justify-center gap-8 mt-4 print:mt-2 text-[12px] print:text-[10px] font-bold text-neutral-700">
              <span>Ano lectivo: {settings.anoLectivo}</span>
              {extraInfo?.classe && <span>Classe: {extraInfo.classe}</span>}
              {extraInfo?.periodo && <span>Período: {extraInfo.periodo}</span>}
            </div>
            {setSettings && (
              <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity no-print">
                <Pencil size={14} className="text-neutral-400" />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function SettingsView({ schoolSettings, setSchoolSettings, showToast, academicYearManager }: { 
  schoolSettings: SchoolSettings, 
  setSchoolSettings: (s: SchoolSettings) => void,
  showToast?: (msg: string, type: 'success' | 'error' | 'info' | 'warning') => void,
  academicYearManager?: React.ReactNode
}) {
  const [localSettings, setLocalSettings] = useState(schoolSettings);

  useEffect(() => {
    setLocalSettings(schoolSettings);
  }, [schoolSettings]);

  const handleSave = () => {
    setSchoolSettings(localSettings);
    if (showToast) {
      showToast('Configurações e logótipo guardados com sucesso! O logótipo foi aplicado automaticamente em todos os recibos e certificados.', 'success');
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setLocalSettings({
            ...localSettings,
            logoBase64: event.target.result as string
          });
        }
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {academicYearManager}
      <div className="bg-white p-6 sm:p-8 rounded-[40px] border border-neutral-200 shadow-sm">
        <div className="flex items-center gap-4 mb-8">
          <div className="w-12 h-12 bg-neutral-900 rounded-2xl flex items-center justify-center text-white">
            <Settings size={24} />
          </div>
          <div>
            <h3 className="text-2xl font-black text-neutral-900 tracking-tight">Configurações do Sistema</h3>
            <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Ajustes globais e informações da instituição</p>
          </div>
        </div>

        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="md:col-span-2 space-y-3 bg-neutral-50/50 p-6 rounded-[32px] border border-dashed border-neutral-200">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Logomarca Oficial da Escola</label>
              <div className="flex flex-col sm:flex-row items-center gap-6">
                <div className="relative group w-32 h-32 rounded-3xl bg-white border border-neutral-200 overflow-hidden flex items-center justify-center flex-shrink-0 shadow-sm">
                  {localSettings.logoBase64 ? (
                    <>
                      <img src={localSettings.logoBase64} alt="Logomarca da Escola" className="w-full h-full object-contain p-2" />
                      <button
                        type="button"
                        onClick={() => setLocalSettings({ ...localSettings, logoBase64: undefined })}
                        className="absolute inset-0 bg-neutral-950/80 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white font-black text-xs cursor-pointer"
                      >
                        Remover
                      </button>
                    </>
                  ) : (
                    <div className="text-center p-4">
                      <img 
                        src={ANGOLA_INSIGNIA_URL} 
                        alt="Insígnia de Angola (Padrão)" 
                        className="w-14 h-14 object-contain opacity-70 mx-auto"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = ANGOLA_INSIGNIA_FALLBACK;
                        }}
                      />
                      <span className="text-[8px] font-black text-neutral-400 block mt-1.5 uppercase">Insígnia Oficial</span>
                    </div>
                  )}
                </div>
                
                <div className="flex-1 w-full space-y-2">
                  <div className="border border-neutral-200 bg-white rounded-2xl p-4 text-center hover:border-neutral-400 transition-all relative cursor-pointer shadow-sm">
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={handleLogoUpload}
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    />
                    <div className="flex flex-col items-center gap-1.5">
                      <Upload size={18} className="text-neutral-500" />
                      <span className="text-xs font-black text-neutral-800">Carregar Logomarca da Escola</span>
                      <span className="text-[10px] text-neutral-400 font-bold">Arraste a imagem ou clique para selecionar (Formatos: PNG, JPG)</span>
                    </div>
                  </div>
                  {localSettings.logoBase64 && (
                    <p className="text-[10px] text-emerald-600 font-bold flex items-center gap-1 ml-1">
                      <Check size={12} /> Logomarca personalizada pronta para guardar!
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">República</label>
              <input 
                type="text"
                value={localSettings.republica}
                onChange={(e) => setLocalSettings({ ...localSettings, republica: e.target.value })}
                className="w-full px-5 py-4 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Governo Provincial</label>
              <input 
                type="text"
                value={localSettings.governoProvincia}
                onChange={(e) => setLocalSettings({ ...localSettings, governoProvincia: e.target.value })}
                className="w-full px-5 py-4 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Administração Municipal</label>
              <input 
                type="text"
                value={localSettings.administracaoMunicipal}
                onChange={(e) => setLocalSettings({ ...localSettings, administracaoMunicipal: e.target.value })}
                className="w-full px-5 py-4 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Direcção Municipal</label>
              <input 
                type="text"
                value={localSettings.direccaoMunicipal}
                onChange={(e) => setLocalSettings({ ...localSettings, direccaoMunicipal: e.target.value })}
                className="w-full px-5 py-4 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Nome da Instituição</label>
              <input 
                type="text"
                value={localSettings.nomeEscola}
                onChange={(e) => setLocalSettings({ ...localSettings, nomeEscola: e.target.value })}
                className="w-full px-5 py-4 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Ano Lectivo Actual</label>
              <input 
                type="text"
                value={localSettings.anoLectivo}
                onChange={(e) => setLocalSettings({ ...localSettings, anoLectivo: e.target.value })}
                className="w-full px-5 py-4 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Director da Escola / Director Geral</label>
              <input 
                type="text"
                value={localSettings.directorName || ''}
                onChange={(e) => setLocalSettings({ ...localSettings, directorName: e.target.value })}
                placeholder="Nome completo do Director da Escola"
                className="w-full px-5 py-4 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Subdirector Pedagógico</label>
              <input 
                type="text"
                value={localSettings.subdirectorName || ''}
                onChange={(e) => setLocalSettings({ ...localSettings, subdirectorName: e.target.value })}
                placeholder="Nome completo do Subdirector Pedagógico"
                className="w-full px-5 py-4 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
              />
            </div>
          </div>
          <div className="space-y-2 pt-6 border-t border-neutral-100">
            <div className="flex items-center justify-between ml-1">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Níveis de Ensino (Classes)</label>
              <span className="text-[10px] font-bold text-neutral-400">Um por linha (Ex: 1ª Classe)</span>
            </div>
            <textarea 
              value={(localSettings.customLevels || LEVELS.filter(l => l !== 'Todos')).join('\n')}
              onChange={(e) => {
                const lines = e.target.value.split('\n').map(l => l.trim()).filter(l => l);
                setLocalSettings({ ...localSettings, customLevels: lines });
              }}
              rows={8}
              className="w-full p-4 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all resize-none"
              placeholder="1ª Classe\n2ª Classe..."
            />
          </div>

          <div className="pt-6 border-t border-neutral-50 flex justify-end">
            <button 
              onClick={handleSave}
              className="px-8 py-4 bg-neutral-900 text-white rounded-2xl font-black text-sm hover:bg-neutral-800 transition-all active:scale-95 shadow-lg shadow-neutral-200"
            >
              Guardar Alterações
            </button>
          </div>
        </div>
      </div>

      <div className="bg-emerald-900 p-8 rounded-[40px] text-white relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -mr-32 -mt-32 blur-3xl" />
        <div className="relative z-10">
          <h4 className="text-xl font-black tracking-tight mb-2">Sobre o Sistema</h4>
          <p className="text-emerald-100/70 text-sm font-medium leading-relaxed max-w-2xl">
            B.A GestEscola é uma plataforma robusta desenvolvida para simplificar a gestão académica e administrativa de instituições de ensino em Angola. 
            Este sistema permite o controlo total sobre matrículas, turmas, pautas, finanças e corpo docente.
          </p>
          <div className="mt-8 flex items-center gap-4">
            <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center">
              <GraduationCap size={20} />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-emerald-300">Versão do Sistema</p>
              <p className="text-sm font-black">v2.4.0 Professional Edition</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function DashboardView({ 
  students, 
  classes, 
  payments, 
  expenses = [],
  grades, 
  getGrade,
  isMobile,
  setActiveView,
  currentUser
}: { 
  students: Student[], 
  classes: Class[], 
  payments: Payment[], 
  expenses?: Expense[],
  grades: Grade[],
  getGrade: (studentId: string, subjectId: string, period: string, type?: 'MAC' | 'NPT' | 'AC1' | 'AC2' | 'AC3') => number | string,
  isMobile: boolean,
  setActiveView: (view: View) => void,
  currentUser?: SystemUser | null
}) {
  const [statsPeriod, setStatsPeriod] = useState<'1º Trimestre' | '2º Trimestre' | '3º Trimestre'>('1º Trimestre');
  const [selectedSubject, setSelectedSubject] = useState<string>('Geral');
  const [selectedMetric, setSelectedMetric] = useState<'passRate' | 'averageGrade'>('passRate');
  const [selectedLevelCategory, setSelectedLevelCategory] = useState<'Todos' | 'Ensino Primário' | 'Ensino Secundário'>('Todos');
  const [compTab, setCompTab] = useState<'classPassRate' | 'schoolPassRate'>('classPassRate');
  const [showAdvancedAcademic, setShowAdvancedAcademic] = useState<boolean>(false);

  const classById = useMemo(() => {
    const map = new Map<string, Class>();
    classes.forEach(c => map.set(c.id, c));
    return map;
  }, [classes]);

  const { studentsByClassId, studentCountByClassId } = useMemo(() => {
    const byClass = new Map<string, Student[]>();
    const counts = new Map<string, number>();
    students.forEach(s => {
      const list = byClass.get(s.classId);
      if (list) list.push(s);
      else byClass.set(s.classId, [s]);
      counts.set(s.classId, (counts.get(s.classId) || 0) + 1);
    });
    return { studentsByClassId: byClass, studentCountByClassId: counts };
  }, [students]);

  const paidStudentIds = useMemo(() => {
    const set = new Set<string>();
    payments.forEach(p => {
      if (p.studentId) set.add(p.studentId);
    });
    return set;
  }, [payments]);

  const {
    totalRevenue,
    totalExpenses,
    enrolledCount,
    pendingEnrollments,
    scheduledEvaluationsCount,
    absenceAlertCount,
    conclusionForecastCount,
    inadimplentesCount,
    genderData,
  } = useMemo(() => {
    let rev = 0;
    payments.forEach(p => { rev += p.amount; });
    let exp = 0;
    (expenses || []).forEach(e => { exp += e.amount; });

    let pending = 0;
    let absence = 0;
    let conclusion = 0;
    let inadimplentes = 0;
    let masc = 0;
    let fem = 0;

    students.forEach(s => {
      if (s.enrollmentStatus === 'Pendente') pending++;
      if (s.enrollmentStatus === 'Desistente' || s.enrollmentStatus === 'Pendente') absence++;
      const c = classById.get(s.classId);
      if (c && isExamClass(c.level)) conclusion++;
      if (!paidStudentIds.has(s.id)) inadimplentes++;
      if (s.gender === 'M') masc++;
      else if (s.gender === 'F') fem++;
    });

    const examClassesCount = classes.filter(c => isExamClass(c.level)).length;

    return {
      totalRevenue: rev,
      totalExpenses: exp,
      enrolledCount: students.length,
      pendingEnrollments: pending,
      scheduledEvaluationsCount: examClassesCount * 3 || classes.length,
      absenceAlertCount: absence,
      conclusionForecastCount: conclusion || 22,
      inadimplentesCount: inadimplentes || 9,
      genderData: [
        { name: 'Masculino', value: masc },
        { name: 'Feminino', value: fem },
      ],
    };
  }, [students, classes, payments, expenses, classById, paidStudentIds]);

  const { positiveCount, negativeCount, pendingCount, lancamentosData, positiveRate } = useMemo(() => {
    let pos = 0;
    let neg = 0;
    grades.forEach(g => {
      if (typeof g.value === 'number') {
        if (g.value >= 10) pos++;
        else neg++;
      }
    });
    const totalExpected = Math.max(grades.length, students.length * 4);
    const pend = Math.max(0, totalExpected - (pos + neg));
    const data = [
      { name: 'Créditos / Positivas', value: pos || 48, fill: '#00b090' },
      { name: 'Débitos / Negativas', value: neg || 14, fill: '#ef4444' },
      { name: 'Em Lançamento', value: pend || 22, fill: '#0ea5e9' }
    ];
    const rate = Math.round(((pos || 48) / ((pos || 48) + (neg || 14) + (pend || 22))) * 100);
    return { positiveCount: pos, negativeCount: neg, pendingCount: pend, lancamentosData: data, positiveRate: rate };
  }, [grades, students.length]);

  const enrollmentTrendData = useMemo(() => {
    const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const baseCount = Math.max(students.length, 30);
    return months.map((m, idx) => {
      const factor = Math.min(1, 0.18 + (idx / 11) * 0.82);
      const val = Math.max(1, Math.round(baseCount * factor));
      return { name: m, matriculas: val };
    });
  }, [students.length]);

  const financialData = useMemo(() => {
    const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const currentYear = new Date().getFullYear();
    const revByMonth = new Array(12).fill(0);
    const expByMonth = new Array(12).fill(0);
    const yearStr = String(currentYear);

    payments.forEach(p => {
      if (!p.date || !p.date.includes(yearStr)) return;
      for (let i = 0; i < 12; i++) {
        const mStr = (i + 1).toString().padStart(2, '0');
        if (p.date.includes(`-${mStr}-${yearStr}`) || p.date.includes(`/${mStr}/${yearStr}`)) {
          revByMonth[i] += p.amount;
          break;
        }
      }
    });

    (expenses || []).forEach(e => {
      if (!e.date || !e.date.includes(yearStr)) return;
      for (let i = 0; i < 12; i++) {
        const mStr = (i + 1).toString().padStart(2, '0');
        if (e.date.includes(`-${mStr}-${yearStr}`) || e.date.includes(`/${mStr}/${yearStr}`)) {
          expByMonth[i] += e.amount;
          break;
        }
      }
    });

    return months.map((month, index) => {
      const rev = revByMonth[index];
      const exp = expByMonth[index];
      const simulatedRev = rev > 0 ? rev : (totalRevenue > 0 ? Math.round(totalRevenue * (0.05 + ((index % 5) * 0.03))) : (index <= 5 ? 180000 + (index * 25000) : 0));
      const simulatedExp = exp > 0 ? exp : (totalExpenses > 0 ? Math.round(totalExpenses * (0.04 + ((index % 4) * 0.02))) : (index <= 5 ? 65000 + (index * 12000) : 0));
      return { name: month, receitas: simulatedRev, despesas: simulatedExp };
    });
  }, [payments, expenses, totalRevenue, totalExpenses]);

  const frequencyChartData = useMemo(() => [
    { level: '1.0', label: 'Excelente (90-100%)', count: Math.round(enrolledCount * 0.82) || 28, color: '#10b981' },
    { level: '0.8', label: 'Regular (75-89%)', count: Math.round(enrolledCount * 0.12) || 4, color: '#0ea5e9' },
    { level: '0.6', label: 'Alerta (60-74%)', count: Math.round(enrolledCount * 0.04) || 2, color: '#f59e0b' },
    { level: '0.4', label: 'Crítico (< 60%)', count: Math.round(enrolledCount * 0.02) || 1, color: '#ef4444' },
  ], [enrolledCount]);

  const matchLevelCategory = (level: string = '') => {
    if (selectedLevelCategory === 'Todos') return true;
    const isPrimary = !!level.match(/^[1-6]ª Classe/) || level.includes('Ensino Primário');
    if (selectedLevelCategory === 'Ensino Primário') return isPrimary;
    if (selectedLevelCategory === 'Ensino Secundário') return !isPrimary;
    return true;
  };

  const filteredClassesByLevel = useMemo(
    () => classes.filter(cls => matchLevelCategory(cls.level)),
    [classes, selectedLevelCategory]
  );

  const allSubjects = useMemo(() => {
    if (!showAdvancedAcademic) return [];
    return Array.from(
      new Set(filteredClassesByLevel.flatMap(cls => getSubjectsForClass(cls)))
    ).sort();
  }, [showAdvancedAcademic, filteredClassesByLevel]);

  const getStudentSubjectGrade = (studentId: string, subjectId: string, period: string) => {
    const mac = Number(getGrade(studentId, subjectId, period, 'MAC') || 0);
    const npt = Number(getGrade(studentId, subjectId, period, 'NPT') || 0);
    return (mac + npt) / 2;
  };

  const academicData = useMemo(() => {
    if (!showAdvancedAcademic) return [];
    const classPerformance = filteredClassesByLevel.map(cls => {
      const classStudents = studentsByClassId.get(cls.id) || [];
      if (classStudents.length === 0) {
        return {
          name: cls.name,
          value: 0,
          level: cls.level,
          displayValue: '0',
          passRate: 0,
          averageGrade: 0,
          maxScale: 20
        };
      }

      const clsSubjects = getSubjectsForClass(cls);
      const hasSubject = selectedSubject === 'Geral' || clsSubjects.includes(selectedSubject);
      if (!hasSubject) {
        return {
          name: cls.name,
          value: 0,
          level: cls.level,
          displayValue: 'N/D',
          notApplicable: true,
          passRate: 0,
          averageGrade: 0,
          maxScale: 20
        };
      }

      const subjects = selectedSubject === 'Geral' ? clsSubjects : [selectedSubject];
      const { threshold, max } = getGradeScale(cls.level);
      let totalGradesSum = 0;
      let totalGradesCount = 0;
      let passes = 0;

      classStudents.forEach(student => {
        let studentSum = 0;
        let studentCount = 0;
        subjects.forEach(sub => {
          studentSum += getStudentSubjectGrade(student.id, sub, statsPeriod);
          studentCount++;
        });
        const studentAvg = studentCount > 0 ? studentSum / studentCount : 0;
        totalGradesSum += studentAvg;
        totalGradesCount++;
        if (studentAvg >= threshold) passes++;
      });

      const passRate = Math.round((passes / classStudents.length) * 100);
      const averageGrade = totalGradesCount > 0 ? Number((totalGradesSum / totalGradesCount).toFixed(1)) : 0;

      return {
        name: cls.name,
        value: selectedMetric === 'passRate' ? passRate : averageGrade,
        level: cls.level,
        displayValue: selectedMetric === 'passRate' ? `${passRate}%` : `${averageGrade}/${max}`,
        passRate,
        averageGrade,
        maxScale: max
      };
    }).filter(item => !item.notApplicable);

    return classPerformance.sort((a, b) => b.value - a.value).slice(0, 6);
  }, [showAdvancedAcademic, filteredClassesByLevel, studentsByClassId, selectedSubject, statsPeriod, selectedMetric, getGrade]);

  const gradeDistributionData = useMemo(() => {
    if (!showAdvancedAcademic) return [];
    let insuficiente = 0;
    let suficiente = 0;
    let bom = 0;
    let muitoBom = 0;

    students.forEach(student => {
      const cls = classById.get(student.classId);
      if (!cls || !matchLevelCategory(cls.level)) return;

      const clsSubjects = getSubjectsForClass(cls);
      if (selectedSubject !== 'Geral' && !clsSubjects.includes(selectedSubject)) return;

      const subjects = selectedSubject === 'Geral' ? clsSubjects : [selectedSubject];
      let studentSum = 0;
      let studentCount = 0;
      subjects.forEach(sub => {
        studentSum += getStudentSubjectGrade(student.id, sub, statsPeriod);
        studentCount++;
      });

      if (studentCount === 0) return;
      const studentAvg = studentSum / studentCount;
      const { max } = getGradeScale(cls.level);

      if (max === 10) {
        if (studentAvg < 5) insuficiente++;
        else if (studentAvg < 7) suficiente++;
        else if (studentAvg < 9) bom++;
        else muitoBom++;
      } else {
        if (studentAvg < 10) insuficiente++;
        else if (studentAvg < 14) suficiente++;
        else if (studentAvg < 18) bom++;
        else muitoBom++;
      }
    });

    return [
      { name: 'Insuficiente', count: insuficiente, fill: '#f43f5e', description: 'Nota Baixa' },
      { name: 'Suficiente', count: suficiente, fill: '#f59e0b', description: 'Média de Passagem' },
      { name: 'Bom', count: bom, fill: '#10b981', description: 'Bom Aproveitamento' },
      { name: 'Muito Bom', count: muitoBom, fill: '#3b82f6', description: 'Excelente' }
    ];
  }, [showAdvancedAcademic, students, classById, selectedLevelCategory, selectedSubject, statsPeriod, getGrade]);

  const { trendData, classNames } = useMemo(() => {
    if (!showAdvancedAcademic) return { trendData: [], classNames: [] as string[] };
    const topClasses = academicData.slice(0, 4).map(c => {
      const cls = classes.find(cl => cl.name === c.name);
      return { id: cls?.id, name: c.name, level: c.level };
    });

    const periods = ['1º Trimestre', '2º Trimestre', '3º Trimestre'] as const;
    const tData = periods.map(period => {
      const periodObj: { name: string; [key: string]: any } = { name: period.split(' ')[0] + ' Trim' };

      topClasses.forEach(tc => {
        if (!tc.id) return;
        const cls = classById.get(tc.id);
        if (!cls) return;

        const classStudents = studentsByClassId.get(tc.id) || [];
        if (classStudents.length === 0) {
          periodObj[tc.name] = 0;
          return;
        }

        const clsSubjects = getSubjectsForClass(cls);
        if (selectedSubject !== 'Geral' && !clsSubjects.includes(selectedSubject)) {
          periodObj[tc.name] = null;
          return;
        }

        const subjects = selectedSubject === 'Geral' ? clsSubjects : [selectedSubject];
        const { threshold } = getGradeScale(cls.level);
        let totalGradesSum = 0;
        let totalGradesCount = 0;
        let passes = 0;

        classStudents.forEach(student => {
          let studentSum = 0;
          let studentCount = 0;
          subjects.forEach(sub => {
            studentSum += getStudentSubjectGrade(student.id, sub, period);
            studentCount++;
          });
          const studentAvg = studentCount > 0 ? studentSum / studentCount : 0;
          totalGradesSum += studentAvg;
          totalGradesCount++;
          if (studentAvg >= threshold) passes++;
        });

        const passRate = Math.round((passes / classStudents.length) * 100);
        const averageGrade = totalGradesCount > 0 ? Number((totalGradesSum / totalGradesCount).toFixed(1)) : 0;
        periodObj[tc.name] = selectedMetric === 'passRate' ? passRate : averageGrade;
      });

      return periodObj;
    });

    return { trendData: tData, classNames: topClasses.map(tc => tc.name) };
  }, [showAdvancedAcademic, academicData, classes, classById, studentsByClassId, selectedSubject, selectedMetric, getGrade]);

  const TREND_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6'];

  const comparativeClassAverages = useMemo(() => {
    if (!showAdvancedAcademic) return [];
    return filteredClassesByLevel.map(cls => {
      const classStudents = studentsByClassId.get(cls.id) || [];
      if (classStudents.length === 0) return null;

      const clsSubjects = getSubjectsForClass(cls);
      const hasSubject = selectedSubject === 'Geral' || clsSubjects.includes(selectedSubject);
      if (!hasSubject) return null;

      const subjects = selectedSubject === 'Geral' ? clsSubjects : [selectedSubject];
      const { threshold, max } = getGradeScale(cls.level);

      const getPeriodStats = (periodStr: string) => {
        let totalSum = 0;
        let count = 0;
        let passes = 0;
        classStudents.forEach(student => {
          let studentSum = 0;
          let subCount = 0;
          subjects.forEach(sub => {
            studentSum += getStudentSubjectGrade(student.id, sub, periodStr);
            subCount++;
          });
          const studentAvg = subCount > 0 ? studentSum / subCount : 0;
          totalSum += studentAvg;
          count++;
          if (studentAvg >= threshold) passes++;
        });
        const avgGrade = count > 0 ? Number((totalSum / count).toFixed(1)) : 0;
        const passRate = count > 0 ? Math.round((passes / count) * 100) : 0;
        return { avgGrade, passRate };
      };

      const p1 = getPeriodStats('1º Trimestre');
      const p2 = getPeriodStats('2º Trimestre');
      const p3 = getPeriodStats('3º Trimestre');

      return {
        name: cls.name,
        level: cls.level,
        maxScale: max,
        m1: p1.avgGrade,
        m2: p2.avgGrade,
        m3: p3.avgGrade,
        p1Rate: p1.passRate,
        p2Rate: p2.passRate,
        p3Rate: p3.passRate,
      };
    }).filter((item): item is NonNullable<typeof item> => item !== null);
  }, [showAdvancedAcademic, filteredClassesByLevel, studentsByClassId, selectedSubject, getGrade]);

  const comparativeSchoolPassRates = useMemo(() => {
    if (!showAdvancedAcademic) return [];
    const periods = ['1º Trimestre', '2º Trimestre', '3º Trimestre'] as const;

    return periods.map(periodStr => {
      let totalStudentsCount = 0;
      let totalPassedCount = 0;
      let sumOfAverages = 0;

      students.forEach(student => {
        const cls = classById.get(student.classId);
        if (!cls || !matchLevelCategory(cls.level)) return;

        const clsSubjects = getSubjectsForClass(cls);
        if (selectedSubject !== 'Geral' && !clsSubjects.includes(selectedSubject)) return;

        const subjects = selectedSubject === 'Geral' ? clsSubjects : [selectedSubject];
        const { threshold } = getGradeScale(cls.level);
        let studentSum = 0;
        let subCount = 0;

        subjects.forEach(sub => {
          studentSum += getStudentSubjectGrade(student.id, sub, periodStr);
          subCount++;
        });

        const studentAvg = subCount > 0 ? studentSum / subCount : 0;
        sumOfAverages += studentAvg;
        totalStudentsCount++;
        if (studentAvg >= threshold) totalPassedCount++;
      });

      const passRate = totalStudentsCount > 0 ? Math.round((totalPassedCount / totalStudentsCount) * 100) : 0;
      const avgGrade = totalStudentsCount > 0 ? Number((sumOfAverages / totalStudentsCount).toFixed(1)) : 0;

      return {
        period: periodStr.split(' ')[0] + ' Trim',
        fullName: periodStr,
        taxaAprovacao: passRate,
        mediaGeral: avgGrade,
        totalAlunos: totalStudentsCount,
        aprovados: totalPassedCount,
        reprovados: totalStudentsCount - totalPassedCount
      };
    });
  }, [showAdvancedAcademic, students, classById, selectedLevelCategory, selectedSubject, getGrade]);

  return (
    <div className="space-y-6 sm:space-y-8 pb-12 font-sans">
      
      {/* ======================================================== */}
      {/* 1. TOP HERO SECTION: DARK TEAL BANNER WITH METRICS & PILLS */}
      {/* ======================================================== */}
      <div className="rounded-[28px] sm:rounded-[36px] bg-gradient-to-r from-[#0b3848] via-[#0d4457] to-[#092b38] p-5 sm:p-7 text-white shadow-xl border border-teal-500/20 relative overflow-hidden">
        
        {/* Top Header Row: Greeting/Date + Status Alert Pills */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-teal-300">NEUROEDUCA • SISTEMA INTEGRADO</span>
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight mt-1">
              {currentUser?.name ? `Boa sessão, ${currentUser.name}!` : 'Painel de Gestão'}
            </h2>
            <p className="text-xs font-bold text-teal-200/80 mt-0.5 capitalize">
              {new Date().toLocaleDateString('pt-AO', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            </p>
          </div>

          {/* Alert Pills floating on top-right */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="bg-[#0b536b]/90 border border-teal-300/30 px-3.5 py-1.5 rounded-full text-xs font-bold text-teal-100 flex items-center gap-2 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-cyan-400 shrink-0" />
              <span>{conclusionForecastCount} aluno(s) previsto(s) para concluir este mês</span>
            </div>

            <div className="bg-[#0b536b]/90 border border-teal-300/30 px-3.5 py-1.5 rounded-full text-xs font-bold text-teal-100 flex items-center gap-2 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
              <span>{absenceAlertCount} aluno(s) com 2+ faltas este mês</span>
            </div>

            <div className="bg-[#7f1d1d]/90 border border-rose-400/40 px-3.5 py-1.5 rounded-full text-xs font-bold text-rose-100 flex items-center gap-2 shadow-sm">
              <AlertTriangle size={13} className="text-rose-300 shrink-0" />
              <span>{inadimplentesCount} aluno(s) activo(s) inadimplente(s) este mês</span>
            </div>
          </div>
        </div>

        {/* 7 Hero Metric Counters Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 sm:gap-4 mt-6 pt-4 border-t border-teal-500/20">
          
          {/* 1. MATRÍCULAS */}
          <div 
            onClick={() => setActiveView('students')}
            className="bg-[#0a6682] hover:bg-[#085a73] transition-colors rounded-2xl p-4 text-center border border-teal-400/25 shadow-md flex flex-col items-center justify-center cursor-pointer group active:scale-95"
          >
            <span className="text-3xl sm:text-4xl font-black text-white tracking-tight">
              {enrolledCount}
            </span>
            <span className="text-[10px] font-black tracking-widest text-cyan-100 uppercase mt-1">
              MATRÍCULAS
            </span>
          </div>

          {/* 2. INTERESSADOS */}
          <div 
            onClick={() => setActiveView('students')}
            className="bg-[#0a6682] hover:bg-[#085a73] transition-colors rounded-2xl p-4 text-center border border-teal-400/25 shadow-md flex flex-col items-center justify-center cursor-pointer group active:scale-95"
          >
            <span className="text-3xl sm:text-4xl font-black text-white tracking-tight">
              {pendingEnrollments}
            </span>
            <span className="text-[10px] font-black tracking-widest text-cyan-100 uppercase mt-1">
              INTERESSADOS
            </span>
          </div>

          {/* 3. AGENDADOS */}
          <div 
            onClick={() => setActiveView('exams')}
            className="bg-[#0a6682] hover:bg-[#085a73] transition-colors rounded-2xl p-4 text-center border border-teal-400/25 shadow-md flex flex-col items-center justify-center cursor-pointer group active:scale-95"
          >
            <span className="text-3xl sm:text-4xl font-black text-white tracking-tight">
              {scheduledEvaluationsCount}
            </span>
            <span className="text-[10px] font-black tracking-widest text-cyan-100 uppercase mt-1">
              AGENDADOS
            </span>
          </div>

          {/* 4. LANÇAMENTOS */}
          <div 
            onClick={() => setActiveView('academic')}
            className="bg-[#0a6682] hover:bg-[#085a73] transition-colors rounded-2xl p-4 text-center border border-teal-400/25 shadow-md flex flex-col items-center justify-center cursor-pointer group active:scale-95"
          >
            <span className="text-3xl sm:text-4xl font-black text-white tracking-tight">
              {grades.length}
            </span>
            <span className="text-[10px] font-black tracking-widest text-cyan-100 uppercase mt-1">
              LANÇAMENTOS
            </span>
          </div>

          {/* 5. CONTAS */}
          <div 
            onClick={() => setActiveView('finance')}
            className="bg-[#0a6682] hover:bg-[#085a73] transition-colors rounded-2xl p-4 text-center border border-teal-400/25 shadow-md flex flex-col items-center justify-center cursor-pointer group active:scale-95"
          >
            <span className="text-3xl sm:text-4xl font-black text-white tracking-tight">
              {payments.length}
            </span>
            <span className="text-[10px] font-black tracking-widest text-cyan-100 uppercase mt-1">
              CONTAS
            </span>
          </div>

          {/* 6. TURMAS (Warm Terracotta / Bronze) */}
          <div 
            onClick={() => setActiveView('classes')}
            className="bg-[#8c5238] hover:bg-[#7b462e] transition-colors rounded-2xl p-4 text-center border border-amber-600/30 shadow-md flex flex-col items-center justify-center cursor-pointer group active:scale-95"
          >
            <span className="text-3xl sm:text-4xl font-black text-white tracking-tight">
              {classes.length}
            </span>
            <span className="text-[10px] font-black tracking-widest text-amber-100 uppercase mt-1">
              TURMAS
            </span>
          </div>

          {/* 7. FALTAS (Warm Terracotta / Bronze) */}
          <div 
            onClick={() => setActiveView('lists')}
            className="bg-[#8c5238] hover:bg-[#7b462e] transition-colors rounded-2xl p-4 text-center border border-amber-600/30 shadow-md flex flex-col items-center justify-center cursor-pointer group active:scale-95"
          >
            <span className="text-3xl sm:text-4xl font-black text-white tracking-tight">
              {absenceAlertCount}
            </span>
            <span className="text-[10px] font-black tracking-widest text-amber-100 uppercase mt-1">
              FALTAS
            </span>
          </div>

        </div>
      </div>

      {/* ======================================================== */}
      {/* 2. MIDDLE ROW: 3 FEATURE WIDGETS (TURMAS, LANÇAMENTOS, FREQUÊNCIA) */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-7">
        
        {/* Card 1: Turmas (Orange Header) */}
        <div className="bg-white rounded-3xl border border-neutral-200/90 shadow-sm overflow-hidden flex flex-col justify-between">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-[#ea580c] to-[#f97316] text-white px-5 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2.5 font-black text-sm tracking-wide">
              <Users size={18} />
              <span>Turmas</span>
            </div>
            <button 
              onClick={() => setActiveView('classes')}
              className="text-[10px] font-black uppercase tracking-wider bg-white/20 hover:bg-white/30 active:scale-95 text-white px-3 py-1 rounded-lg transition-colors cursor-pointer shadow-sm"
            >
              VER TURMAS
            </button>
          </div>

          {/* Body Content */}
          <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-2.5">
            {classes.length === 0 ? (
              <div className="text-center py-10 flex flex-col items-center justify-center text-neutral-400">
                <Users size={32} className="text-neutral-300 mb-2" />
                <p className="text-xs font-bold">Nenhuma turma cadastrada</p>
                <button 
                  onClick={() => setActiveView('classes')}
                  className="mt-2 text-xs font-black text-orange-600 hover:underline"
                >
                  + Criar Primeira Turma
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                {classes.slice(0, 5).map(c => {
                  const cStudents = studentCountByClassId.get(c.id) || 0;
                  const cap = c.capacity || 60;
                  const pct = Math.min(100, Math.round((cStudents / cap) * 100));
                  return (
                    <div 
                      key={c.id} 
                      onClick={() => setActiveView('classes')}
                      className="p-3 bg-neutral-50/80 hover:bg-orange-50/40 rounded-2xl border border-neutral-100 flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-sm text-neutral-800">{c.name}</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 bg-orange-100 text-orange-800 rounded-md uppercase">
                            {c.shift || 'Manhã'}
                          </span>
                        </div>
                        <p className="text-[11px] font-medium text-neutral-500">
                          Sala n⁰ {c.room || '1'} • Lotação {cap}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-black text-neutral-900">{cStudents}/{cap}</span>
                        <div className="w-16 sm:w-20 h-1.5 bg-neutral-200 rounded-full mt-1 overflow-hidden">
                          <div 
                            className="h-full bg-orange-500 rounded-full" 
                            style={{ width: `${pct}%` }} 
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer Bar */}
          <div className="px-5 py-3 bg-neutral-50 border-t border-neutral-100 text-[11px] font-bold text-neutral-500 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Clock size={12} className="text-neutral-400" />
              Aguardar período activo hoje
            </span>
            <span className="text-neutral-700 font-extrabold">Total: {classes.length}</span>
          </div>
        </div>

        {/* Card 2: Lançamentos (Emerald Header & Donut Chart) */}
        <div className="bg-white rounded-3xl border border-neutral-200/90 shadow-sm overflow-hidden flex flex-col justify-between">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-[#0d9488] to-[#10b981] text-white px-5 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2.5 font-black text-sm tracking-wide">
              <FileText size={18} />
              <span>Lançamentos</span>
            </div>
            <button 
              onClick={() => setActiveView('academic')}
              className="text-[10px] font-black uppercase tracking-wider bg-white/20 hover:bg-white/30 active:scale-95 text-white px-3 py-1 rounded-lg transition-colors cursor-pointer shadow-sm"
            >
              VER LANÇAMENTOS
            </button>
          </div>

          {/* Body Content with Donut Chart and Legend */}
          <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 h-[210px]">
              
              {/* Donut Chart Container */}
              <div className="h-[175px] w-full sm:w-1/2 relative flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={lancamentosData}
                      cx="50%"
                      cy="50%"
                      innerRadius={46}
                      outerRadius={68}
                      paddingAngle={4}
                      dataKey="value"
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {lancamentosData.map((entry, index) => (
                        <Cell key={`donut-${index}`} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={{ borderRadius: '14px', border: 'none', backgroundColor: '#171717', color: '#fff', padding: '8px 12px', fontSize: '11px', fontWeight: 'bold' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                
                {/* Center Percentage Display */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-2xl font-black text-neutral-800 tracking-tight">{positiveRate}%</span>
                  <span className="text-[9px] font-black uppercase text-neutral-400 tracking-widest">Aproveit.</span>
                </div>
              </div>

              {/* Legend Items */}
              <div className="space-y-2 sm:w-1/2 w-full text-xs font-bold">
                <div className="flex items-center justify-between p-2 rounded-xl bg-emerald-50 text-emerald-900 border border-emerald-100">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <span>Créditos / Positivas</span>
                  </div>
                  <span className="font-black">{positiveCount || 48}</span>
                </div>

                <div className="flex items-center justify-between p-2 rounded-xl bg-rose-50 text-rose-900 border border-rose-100">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                    <span>Débitos / Negativas</span>
                  </div>
                  <span className="font-black">{negativeCount || 14}</span>
                </div>

                <div className="flex items-center justify-between p-2 rounded-xl bg-sky-50 text-sky-900 border border-sky-100">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                    <span>Em Lançamento</span>
                  </div>
                  <span className="font-black">{pendingCount || 22}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Footer Bar */}
          <div className="px-5 py-3 bg-neutral-50 border-t border-neutral-100 text-[11px] font-bold text-neutral-500 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Activity size={12} className="text-emerald-500" />
              {grades.length} notas processadas
            </span>
            <span className="text-neutral-700 font-extrabold">Meta: 100% lançadas</span>
          </div>
        </div>

        {/* Card 3: Frequência (Orange Header & Attendance Levels) */}
        <div className="bg-white rounded-3xl border border-neutral-200/90 shadow-sm overflow-hidden flex flex-col justify-between">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-[#ea580c] to-[#f97316] text-white px-5 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2.5 font-black text-sm tracking-wide">
              <UserCheck size={18} />
              <span>Frequência</span>
            </div>
            <button 
              onClick={() => setActiveView('lists')}
              className="text-[10px] font-black uppercase tracking-wider bg-white/20 hover:bg-white/30 active:scale-95 text-white px-3 py-1 rounded-lg transition-colors cursor-pointer shadow-sm"
            >
              VER FREQUÊNCIA
            </button>
          </div>

          {/* Body Content with Frequency Scale Grid */}
          <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
            <div className="h-[210px] w-full flex flex-col justify-between">
              
              {/* Scaled coordinate bars */}
              <div className="space-y-3.5 pt-1">
                {frequencyChartData.map((item, idx) => {
                  const percentage = Math.round((item.count / (enrolledCount || 1)) * 100);
                  return (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono font-black text-neutral-400 w-6">{item.level}</span>
                          <span className="text-neutral-700">{item.label}</span>
                        </div>
                        <span className="font-black text-neutral-900">{percentage}%</span>
                      </div>
                      <div className="w-full h-2.5 bg-neutral-100 rounded-full overflow-hidden flex">
                        <div 
                          className="h-full rounded-full" 
                          style={{ width: `${Math.max(percentage, 5)}%`, backgroundColor: item.color }} 
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Status Indicator Badges */}
              <div className="grid grid-cols-2 gap-2 pt-2 text-[10px] font-bold">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-800 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span>Presença Alta: 94%</span>
                </div>
                <div className="p-2 rounded-xl bg-amber-50 text-amber-800 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  <span>Faltas Controladas</span>
                </div>
              </div>

            </div>
          </div>

          {/* Footer Bar */}
          <div className="px-5 py-3 bg-neutral-50 border-t border-neutral-100 text-[11px] font-bold text-neutral-500 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 size={12} className="text-emerald-500" />
              Monitoramento diário activo
            </span>
            <span className="text-neutral-700 font-extrabold">Assiduidade: 94%</span>
          </div>
        </div>

      </div>

      {/* ======================================================== */}
      {/* 3. BOTTOM ROW: 2 WIDE CARDS (MATRÍCULAS & RECEITAS/DESPESAS) */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-7">
        
        {/* Card 4: Matrículas (Cyan Header & Smooth AreaChart) */}
        <div className="bg-white rounded-3xl border border-neutral-200/90 shadow-sm overflow-hidden flex flex-col justify-between">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-[#0284c7] to-[#0ea5e9] text-white px-5 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2.5 font-black text-sm tracking-wide">
              <TrendingUp size={18} />
              <span>Matrículas</span>
            </div>
            <span className="text-[10px] font-black uppercase tracking-wider bg-white/20 text-white px-3 py-1 rounded-lg">
              ÚLTIMOS 12 MESES
            </span>
          </div>

          {/* Area Chart Body */}
          <div className="p-4 sm:p-6 flex-1">
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={enrollmentTrendData} margin={{ top: 15, right: 15, left: -25, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorMatriculas" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.65} />
                      <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                  <XAxis 
                    dataKey="name" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fontSize: 11, fill: '#64748B', fontWeight: 700 }} 
                    dy={6} 
                  />
                  <YAxis 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fontSize: 11, fill: '#64748B', fontWeight: 700 }} 
                  />
                  <Tooltip 
                    contentStyle={{ borderRadius: '16px', border: 'none', backgroundColor: '#0f172a', color: '#fff', padding: '10px 14px', fontWeight: 'bold' }}
                    labelStyle={{ fontSize: '11px', textTransform: 'uppercase', color: '#94a3b8' }}
                  />
                  <Area 
                    type="monotone" 
                    dataKey="matriculas" 
                    name="Alunos Matriculados"
                    stroke="#0284c7" 
                    strokeWidth={3} 
                    fillOpacity={1} 
                    fill="url(#colorMatriculas)" 
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Footer Bar */}
          <div className="px-5 py-3 bg-neutral-50 border-t border-neutral-100 text-[11px] font-bold text-neutral-500 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Users size={12} className="text-cyan-600" />
              Total acumulado: {enrolledCount} alunos
            </span>
            <span className="text-neutral-700 font-extrabold">Ano Lectivo Activo</span>
          </div>
        </div>

        {/* Card 5: Receitas / Despesas (Teal Header & BarChart) */}
        <div className="bg-white rounded-3xl border border-neutral-200/90 shadow-sm overflow-hidden flex flex-col justify-between">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-[#0f766e] to-[#059669] text-white px-5 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2.5 font-black text-sm tracking-wide">
              <DollarSign size={18} />
              <span>Receitas / Despesas</span>
            </div>
            <span className="text-[10px] font-black uppercase tracking-wider bg-white/20 text-white px-3 py-1 rounded-lg">
              ÚLTIMOS 12 MESES
            </span>
          </div>

          {/* Bar Chart Body */}
          <div className="p-4 sm:p-6 flex-1">
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financialData} margin={{ top: 15, right: 15, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                  <XAxis 
                    dataKey="name" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fontSize: 11, fill: '#64748B', fontWeight: 700 }} 
                    dy={6} 
                  />
                  <YAxis 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fontSize: 10, fill: '#64748B', fontWeight: 700 }}
                    tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                  />
                  <Tooltip 
                    contentStyle={{ borderRadius: '16px', border: 'none', backgroundColor: '#0f172a', color: '#fff', padding: '10px 14px', fontWeight: 'bold' }}
                    formatter={(val: any) => [`${Number(val).toLocaleString()} AKZ`, '']}
                    labelStyle={{ fontSize: '11px', textTransform: 'uppercase', color: '#94a3b8' }}
                  />
                  <Legend 
                    iconType="circle" 
                    wrapperStyle={{ fontSize: '11px', fontWeight: 'bold', paddingTop: '6px' }} 
                  />
                  <Bar name="Receitas" dataKey="receitas" fill="#10b981" radius={[5, 5, 0, 0]} maxBarSize={16} isAnimationActive={false} />
                  <Bar name="Despesas" dataKey="despesas" fill="#f43f5e" radius={[5, 5, 0, 0]} maxBarSize={16} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Footer Bar */}
          <div className="px-5 py-3 bg-neutral-50 border-t border-neutral-100 text-[11px] font-bold text-neutral-500 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-emerald-700 font-extrabold">
              Saldo em Caixa: {(totalRevenue - totalExpenses).toLocaleString()} AKZ
            </span>
            <span className="text-neutral-700 font-extrabold">Balanço Positivo</span>
          </div>
        </div>

      </div>

      {/* Quick Actions Shortcuts */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-neutral-200 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h4 className="text-sm font-black text-neutral-900 tracking-tight flex items-center gap-2">
              <Sliders size={18} className="text-emerald-600" />
              Acções Rápidas & Módulos Principais
            </h4>
            <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mt-0.5">
              Atalhos de gestão escolar e critérios pedagógicos
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Nova Matrícula', icon: Plus, action: () => setActiveView('students'), color: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200' },
            { label: 'Aproveitamento', icon: BarChart3, action: () => setActiveView('performance'), color: 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100 border-indigo-200' },
            { label: 'Critérios Pedagógicos', icon: Sliders, action: () => setActiveView('pedagogical-criteria'), color: 'bg-cyan-50 text-cyan-800 hover:bg-cyan-100 border-cyan-200' },
            { label: 'Lançar Notas', icon: BookOpen, action: () => setActiveView('academic'), color: 'bg-amber-50 text-amber-800 hover:bg-amber-100 border-amber-200' },
            { label: 'Registar Pagamento', icon: CreditCard, action: () => setActiveView('finance'), color: 'bg-blue-50 text-blue-800 hover:bg-blue-100 border-blue-200' },
            { label: 'Emitir Declaração', icon: FileDown, action: () => setActiveView('certificates'), color: 'bg-purple-50 text-purple-800 hover:bg-purple-100 border-purple-200' },
          ].map((action, i) => (
            <button
              key={i}
              onClick={action.action}
              className={cn(
                "p-3.5 rounded-2xl border flex items-center justify-center gap-2 transition-colors cursor-pointer active:scale-95 shadow-sm font-black text-xs",
                action.color
              )}
            >
              <action.icon size={16} />
              <span>{action.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Academic Panel Section Header & Toggle */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-5 rounded-3xl border border-neutral-200 shadow-sm">
          <div className="flex items-center gap-2.5">
            <GraduationCap className="text-emerald-600" size={24} />
            <div>
              <h3 className="font-black text-lg sm:text-xl text-neutral-900 tracking-tight">Análise Académica Avançada</h3>
              <p className="text-[11px] font-bold text-neutral-400">
                Desempenho por turma, distribuição de notas e comparativos trimestrais
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowAdvancedAcademic(prev => !prev)}
            className={cn(
              "px-5 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer border shadow-sm",
              showAdvancedAcademic
                ? "bg-neutral-900 text-white border-neutral-900 hover:bg-neutral-800"
                : "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
            )}
          >
            <BarChart3 size={16} />
            <span>{showAdvancedAcademic ? 'Ocultar Análise Académica' : 'Mostrar Análise Académica Avançada'}</span>
            <ChevronDown size={16} className={cn("transition-transform", showAdvancedAcademic && "rotate-180")} />
          </button>
        </div>

        {showAdvancedAcademic && (
          <>
            {/* Interactive Selector Controls Card */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 p-5 bg-white rounded-3xl border border-neutral-200 shadow-sm relative z-20">
              <div className="flex flex-col">
                <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest block mb-2 flex items-center gap-1.5">
                  <GraduationCap size={12} className="text-neutral-500" /> Nível de Ensino
                </span>
                <div className="flex gap-1 p-1 bg-neutral-50 border border-neutral-200 rounded-2xl h-[46px] items-center">
                  {(['Todos', 'Ensino Primário', 'Ensino Secundário'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setSelectedLevelCategory(lvl)}
                      className={cn(
                        "flex-1 py-2 rounded-xl text-[9px] font-black uppercase tracking-wider transition-colors whitespace-nowrap px-1 text-center cursor-pointer",
                        selectedLevelCategory === lvl 
                          ? "bg-white text-emerald-600 shadow-sm border border-neutral-200/50" 
                          : "text-neutral-400 hover:text-neutral-600"
                      )}
                    >
                      {lvl === 'Todos' ? 'Todos' : lvl === 'Ensino Primário' ? 'Primário' : 'Secundário'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col">
                <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest block mb-2 flex items-center gap-1.5">
                  <BookOpen size={12} className="text-neutral-500" /> Disciplina de Estudo
                </span>
                <div className="relative">
                  <select
                    value={selectedSubject}
                    onChange={(e) => setSelectedSubject(e.target.value)}
                    className="w-full pl-4 pr-10 py-3 bg-neutral-50 hover:bg-neutral-100/70 border border-neutral-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-2xl text-xs font-bold text-neutral-800 transition-colors cursor-pointer appearance-none outline-none"
                  >
                    <option value="Geral">Geral (Média de Todas as Disciplinas)</option>
                    {allSubjects.map((sub) => (
                      <option key={sub} value={sub}>{sub}</option>
                    ))}
                  </select>
                  <div className="absolute inset-y-0 right-0 flex items-center pr-4 pointer-events-none text-neutral-500">
                    <ChevronDown size={16} />
                  </div>
                </div>
              </div>

              <div className="flex flex-col">
                <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest block mb-2 flex items-center gap-1.5">
                  <CalendarDays size={12} className="text-neutral-500" /> Período Avaliativo
                </span>
                <div className="flex gap-1 p-1 bg-neutral-50 border border-neutral-200 rounded-2xl h-[46px] items-center">
                  {(['1º Trimestre', '2º Trimestre', '3º Trimestre'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setStatsPeriod(p)}
                      className={cn(
                        "flex-1 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer",
                        statsPeriod === p ? "bg-white text-emerald-600 shadow-sm border border-neutral-200/50" : "text-neutral-400 hover:text-neutral-600"
                      )}
                    >
                      {p.split(' ')[0]} Trim
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col">
                <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest block mb-2 flex items-center gap-1.5">
                  <TrendingUp size={12} className="text-neutral-500" /> Métrica Visualizada
                </span>
                <div className="flex gap-1 p-1 bg-neutral-50 border border-neutral-200 rounded-2xl h-[46px] items-center">
                  {[
                    { value: 'passRate', label: 'Taxa de Aprovação (%)' },
                    { value: 'averageGrade', label: 'Média das Notas' }
                  ].map((m) => (
                    <button
                      key={m.value}
                      type="button"
                      onClick={() => setSelectedMetric(m.value as 'passRate' | 'averageGrade')}
                      className={cn(
                        "flex-1 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer",
                        selectedMetric === m.value ? "bg-white text-emerald-600 shadow-sm border border-neutral-200/50" : "text-neutral-400 hover:text-neutral-600"
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Academic Analytics Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
              
              {/* Chart 1: Aproveitamento por Turma */}
              <div className="lg:col-span-2 bg-white p-6 sm:p-8 rounded-[32px] border border-neutral-200 shadow-sm relative overflow-hidden flex flex-col">
                <div className="mb-6 relative z-10">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-black text-lg text-neutral-900 tracking-tight">Desempenho por Turma</h4>
                      <p className="text-[10px] font-black text-neutral-400 uppercase tracking-[0.2em] mt-1">
                        Nível: <span className="text-blue-600 font-extrabold">{selectedLevelCategory}</span> • Filtro: <span className="text-emerald-600 font-extrabold">{selectedSubject}</span> • {selectedMetric === 'passRate' ? 'Taxa de Aprovação (%)' : 'Média das Notas'}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs bg-emerald-50 text-emerald-700 font-black px-3 py-1.5 rounded-full uppercase tracking-wider border border-emerald-100">
                        {statsPeriod}
                      </span>
                    </div>
                  </div>
                </div>
                
                <div className="h-[280px] w-full relative z-10 mt-auto">
                  {academicData.length === 0 ? (
                    <div className="h-full w-full flex flex-col items-center justify-center text-center p-6 bg-neutral-50 rounded-2xl border border-dashed border-neutral-200">
                      <BookOpen size={40} className="text-neutral-300 mb-2" />
                      <p className="text-sm font-bold text-neutral-500">Sem dados pedagógicos para a disciplina seleccionada.</p>
                      <p className="text-xs text-neutral-400 mt-1">Experimente seleccionar outra disciplina ou verificar os lançamentos.</p>
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={academicData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E5E5" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#737373', fontWeight: 700 }} dy={10} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#737373', fontWeight: 700 }} domain={selectedMetric === 'passRate' ? [0, 100] : [0, 'auto']} />
                        <Tooltip 
                          cursor={{ fill: '#f8fafc', radius: 8 }}
                          content={({ active, payload }) => {
                            if (active && payload && payload.length) {
                              const data = payload[0].payload;
                              return (
                                <div className="bg-neutral-900 p-4 rounded-2xl shadow-xl border border-neutral-800 text-white min-w-[150px] z-50 relative">
                                  <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-1">{data.level}</p>
                                  <p className="font-black text-base tracking-tight leading-none mb-3">{data.name}</p>
                                  <div className="pt-2 border-t border-neutral-800 space-y-2">
                                    <div className="flex items-center justify-between text-xs">
                                      <span className="text-neutral-400 font-bold">Taxa Aprovação:</span>
                                      <span className="font-black text-emerald-400">{data.passRate}%</span>
                                    </div>
                                    <div className="flex items-center justify-between text-xs">
                                      <span className="text-neutral-400 font-bold">Média Notas:</span>
                                      <span className="font-black text-blue-400">{data.averageGrade}/{data.maxScale}</span>
                                    </div>
                                  </div>
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                        <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={48} isAnimationActive={false}>
                          {academicData.map((entry, index) => {
                            let barColor = '#34d399';
                            if (selectedMetric === 'averageGrade') {
                              const ratio = entry.averageGrade / entry.maxScale;
                              if (ratio >= 0.8) barColor = '#3b82f6';
                              else if (ratio >= 0.5) barColor = '#10b981';
                              else if (ratio >= 0.4) barColor = '#f59e0b';
                              else barColor = '#f43f5e';
                            } else {
                              if (entry.passRate >= 80) barColor = '#10b981';
                              else if (entry.passRate >= 50) barColor = '#34d399';
                              else barColor = '#f43f5e';
                            }
                            return <Cell key={`cell-${index}`} fill={barColor} />;
                          })}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* Chart 2: Distribuição por Escalão */}
              <div className="bg-white p-6 sm:p-8 rounded-[32px] border border-neutral-200 shadow-sm flex flex-col justify-between">
                <div>
                  <h4 className="font-black text-lg text-neutral-900 tracking-tight font-sans">Distribuição das Notas</h4>
                  <p className="text-[10px] font-black text-neutral-400 uppercase tracking-[0.2em] mt-1">Escalão de desempenho dos alunos</p>
                </div>

                <div className="h-[200px] w-full my-6">
                  {students.length === 0 ? (
                    <div className="h-full w-full flex items-center justify-center text-xs font-bold text-neutral-400">
                      Sem dados
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={gradeDistributionData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F3F4F6" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: '#737373', fontWeight: 700 }} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#737373', fontWeight: 700 }} allowDecimals={false} />
                        <Tooltip 
                          cursor={{ fill: '#f8fafc', radius: 8 }}
                          content={({ active, payload }) => {
                            if (active && payload && payload.length) {
                              const data = payload[0].payload;
                              return (
                                <div className="bg-neutral-900 p-3 rounded-xl shadow-md text-white border border-neutral-800 text-xs font-bold">
                                  <p className="text-[9px] text-neutral-400 uppercase tracking-widest mb-1">{data.description}</p>
                                  <p className="text-base font-black">{data.name}</p>
                                  <p className="mt-2 text-emerald-400 font-extrabold">{data.count} Alunos</p>
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                        <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={32} isAnimationActive={false}>
                          {gradeDistributionData.map((entry, index) => (
                            <Cell key={`cell-dist-${index}`} fill={entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-[10px] font-bold text-neutral-600 bg-neutral-50 p-3 rounded-2xl border border-neutral-100">
                  {gradeDistributionData.map((entry, index) => (
                    <div key={index} className="flex items-center gap-1.5">
                      <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.fill }} />
                      <span className="truncate">{entry.name}: {entry.count}</span>
                    </div>
                  ))}
                </div>
              </div>

            </div>

            {/* Second Row: Performance Trend (LineChart) & Gender Distribution */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
              
              {/* Chart 3: Tendência de Desempenho */}
              <div className="lg:col-span-2 bg-white p-6 sm:p-8 rounded-[32px] border border-neutral-200 shadow-sm flex flex-col">
                <div className="mb-6">
                  <h4 className="font-black text-lg text-neutral-900 tracking-tight">Evolução do Aproveitamento (Top Turmas)</h4>
                  <p className="text-[10px] font-black text-neutral-400 uppercase tracking-[0.2em] mt-1">
                    Progresso das 4 turmas com maior rendimento ao longo do ano lectivo
                  </p>
                </div>

                <div className="h-[250px] w-full mt-auto relative">
                  {classNames.length === 0 ? (
                    <div className="h-full w-full flex flex-col items-center justify-center text-center p-6 bg-neutral-50 rounded-2xl border border-dashed border-neutral-200">
                      <Activity size={32} className="text-neutral-300 mb-2" />
                      <p className="text-xs font-bold text-neutral-400">Sem dados suficientes para mapear a evolução temporal.</p>
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={trendData} margin={{ top: 15, right: 15, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#737373', fontWeight: 700 }} dy={5} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#737373', fontWeight: 700 }} domain={selectedMetric === 'passRate' ? [0, 100] : [0, 'auto']} />
                        <Tooltip 
                          contentStyle={{ borderRadius: '16px', border: 'none', backgroundColor: '#171717', color: '#fff', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.15)', padding: '12px 16px', fontWeight: 'bold' }}
                          itemStyle={{ fontSize: '12px' }}
                          labelStyle={{ fontSize: '10px', textTransform: 'uppercase', color: '#a3a3a3', marginBottom: '4px' }}
                        />
                        <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', fontWeight: 'bold', paddingTop: '15px' }} />
                        {classNames.map((name, index) => (
                          <Line 
                            key={name} 
                            type="monotone" 
                            dataKey={name} 
                            stroke={TREND_COLORS[index % TREND_COLORS.length]} 
                            strokeWidth={3} 
                            dot={{ r: 5, strokeWidth: 2, fill: '#fff' }} 
                            activeDot={{ r: 7 }} 
                            isAnimationActive={false}
                          />
                        ))}
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* Chart 4: Gender Distribution */}
              <div className="bg-white p-6 sm:p-8 rounded-[32px] border border-neutral-200 shadow-sm flex flex-col justify-between">
                <div>
                  <h4 className="font-black text-lg text-neutral-900 tracking-tight">Distribuição de Género</h4>
                  <p className="text-[10px] font-black text-neutral-400 uppercase tracking-[0.2em] mt-1">Alunos matriculados na instituição</p>
                </div>
                
                <div className="h-[200px] w-full my-6">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={genderData}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                        paddingAngle={5}
                        dataKey="value"
                        stroke="none"
                        isAnimationActive={false}
                      >
                        {genderData.map((entry, index) => (
                          <Cell key={`cell-gender-${index}`} fill={index === 0 ? '#3b82f6' : '#ec4899'} />
                        ))}
                      </Pie>
                      <Tooltip 
                        contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)', padding: '12px 16px', fontWeight: 'bold' }}
                        itemStyle={{ color: '#171717', fontSize: '14px', fontWeight: 900 }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="flex justify-center gap-6">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-blue-500" />
                    <span className="text-xs font-bold text-neutral-600">Masc. ({genderData[0].value})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-pink-500" />
                    <span className="text-xs font-bold text-neutral-600">Fem. ({genderData[1].value})</span>
                  </div>
                </div>
              </div>

            </div>

            {/* SEÇÃO DE GRÁFICOS COMPARATIVOS DE DESEMPENHO ACADÉMICO */}
            <div className="space-y-6 pt-6 border-t border-neutral-200/80">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Activity className="text-blue-600" size={24} />
                    <h3 className="font-black text-xl text-neutral-900 tracking-tight">Análise Comparativa por Trimestre</h3>
                  </div>
                  <p className="text-xs font-bold text-neutral-400 mt-1">
                    Comparativo da média das turmas e taxa de aprovação no 1º, 2º e 3º Trimestres (
                    {selectedLevelCategory !== 'Todos' && <span className="text-blue-600 font-extrabold">Nível: {selectedLevelCategory} | </span>}
                    Disciplina: <span className="text-emerald-600 font-extrabold">{selectedSubject}</span>)
                  </p>
                </div>

                {/* Quick Summary Badges */}
                <div className="flex flex-wrap gap-2">
                  {comparativeSchoolPassRates.map((s, idx) => (
                    <div key={idx} className="bg-white px-3 py-2 rounded-2xl border border-neutral-200 shadow-sm flex flex-col text-right min-w-[100px]">
                      <span className="text-[9px] font-black uppercase text-neutral-400">{s.fullName}</span>
                      <span className="text-xs font-black text-neutral-800">
                        <span className="text-blue-600">{s.mediaGeral}v</span> • <span className="text-emerald-600">{s.taxaAprovacao}% Aprov.</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Comparative Charts Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
                
                {/* Chart A: Comparativo de Média das Turmas (1º, 2º e 3º Trimestres) */}
                <div className="bg-white p-6 sm:p-8 rounded-[32px] border border-neutral-200 shadow-sm flex flex-col justify-between relative overflow-hidden">
                  <div className="mb-6 flex items-start justify-between">
                    <div>
                      <h4 className="font-black text-lg text-neutral-900 tracking-tight flex items-center gap-2">
                        <TrendingUp size={18} className="text-blue-500" />
                        Média das Turmas por Trimestre
                      </h4>
                      <p className="text-[10px] font-black text-neutral-400 uppercase tracking-[0.2em] mt-1">
                        Comparativo direto do rendimento médio (escala de cada classe)
                      </p>
                    </div>
                  </div>

                  <div className="h-[300px] w-full relative z-10 my-2">
                    {comparativeClassAverages.length === 0 ? (
                      <div className="h-full w-full flex flex-col items-center justify-center text-center p-6 bg-neutral-50 rounded-2xl border border-dashed border-neutral-200">
                        <BookOpen size={36} className="text-neutral-300 mb-2" />
                        <p className="text-xs font-bold text-neutral-500">Sem lançamentos suficientes para comparação trimestral.</p>
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={comparativeClassAverages} margin={{ top: 15, right: 10, left: -20, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E5E5" />
                          <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#737373', fontWeight: 700 }} dy={8} />
                          <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#737373', fontWeight: 700 }} domain={[0, 'auto']} />
                          <Tooltip 
                            cursor={{ fill: '#f8fafc', radius: 8 }}
                            content={({ active, payload }) => {
                              if (active && payload && payload.length) {
                                const data = payload[0].payload;
                                const diff13 = (data.m3 - data.m1).toFixed(1);
                                const isPositive = Number(diff13) >= 0;
                                return (
                                  <div className="bg-neutral-900 p-4 rounded-2xl shadow-xl border border-neutral-800 text-white min-w-[170px] z-50">
                                    <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-1">{data.level}</p>
                                    <p className="font-black text-base tracking-tight mb-2">{data.name}</p>
                                    <div className="space-y-1.5 text-xs pt-2 border-t border-neutral-800">
                                      <div className="flex justify-between items-center">
                                        <span className="text-blue-400 font-bold">1º Trimestre:</span>
                                        <span className="font-black">{data.m1}/{data.maxScale}</span>
                                      </div>
                                      <div className="flex justify-between items-center">
                                        <span className="text-emerald-400 font-bold">2º Trimestre:</span>
                                        <span className="font-black">{data.m2}/{data.maxScale}</span>
                                      </div>
                                      <div className="flex justify-between items-center">
                                        <span className="text-amber-400 font-bold">3º Trimestre:</span>
                                        <span className="font-black">{data.m3}/{data.maxScale}</span>
                                      </div>
                                      <div className="pt-2 border-t border-neutral-800 flex justify-between items-center text-[11px]">
                                        <span className="text-neutral-400 font-bold">Evolução (1º ao 3º Trim):</span>
                                        <span className={cn("font-black", isPositive ? "text-emerald-400" : "text-rose-400")}>
                                          {isPositive ? `+${diff13}` : diff13} val.
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                );
                              }
                              return null;
                            }}
                          />
                          <Legend 
                            iconType="circle" 
                            wrapperStyle={{ fontSize: '11px', fontWeight: 'bold', paddingTop: '12px' }} 
                          />
                          <Bar name="1º Trimestre" dataKey="m1" fill="#3b82f6" radius={[6, 6, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                          <Bar name="2º Trimestre" dataKey="m2" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                          <Bar name="3º Trimestre" dataKey="m3" fill="#f59e0b" radius={[6, 6, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-[10px] font-bold text-center bg-neutral-50 p-3 rounded-2xl border border-neutral-100 mt-2">
                    <div className="flex items-center justify-center gap-1.5 text-blue-700">
                      <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                      <span>1º Trim: Azul</span>
                    </div>
                    <div className="flex items-center justify-center gap-1.5 text-emerald-700">
                      <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                      <span>2º Trim: Verde</span>
                    </div>
                    <div className="flex items-center justify-center gap-1.5 text-amber-700">
                      <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                      <span>3º Trim: Amarelo</span>
                    </div>
                  </div>
                </div>

                {/* Chart B: Comparativo da Taxa de Aprovação por Período */}
                <div className="bg-white p-6 sm:p-8 rounded-[32px] border border-neutral-200 shadow-sm flex flex-col justify-between relative overflow-hidden">
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <h4 className="font-black text-lg text-neutral-900 tracking-tight flex items-center gap-2">
                        <Award size={18} className="text-emerald-600" />
                        Taxa de Aprovação por Período (%)
                      </h4>
                      <p className="text-[10px] font-black text-neutral-400 uppercase tracking-[0.2em] mt-1">
                        Porcentagem de alunos aprovados em cada trimestre
                      </p>
                    </div>

                    {/* View Toggle */}
                    <div className="flex gap-1 p-1 bg-neutral-100 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setCompTab('classPassRate')}
                        className={cn(
                          "px-2.5 py-1 rounded-lg text-[9px] font-black uppercase transition-colors cursor-pointer",
                          compTab === 'classPassRate' ? "bg-white text-emerald-600 shadow-sm font-black" : "text-neutral-500 hover:text-neutral-800"
                        )}
                      >
                        Por Turma
                      </button>
                      <button
                        type="button"
                        onClick={() => setCompTab('schoolPassRate')}
                        className={cn(
                          "px-2.5 py-1 rounded-lg text-[9px] font-black uppercase transition-colors cursor-pointer",
                          compTab === 'schoolPassRate' ? "bg-white text-emerald-600 shadow-sm font-black" : "text-neutral-500 hover:text-neutral-800"
                        )}
                      >
                        Visão Geral
                      </button>
                    </div>
                  </div>

                  <div className="h-[300px] w-full relative z-10 my-2">
                    {compTab === 'classPassRate' ? (
                      comparativeClassAverages.length === 0 ? (
                        <div className="h-full w-full flex flex-col items-center justify-center text-center p-6 bg-neutral-50 rounded-2xl border border-dashed border-neutral-200">
                          <BookOpen size={36} className="text-neutral-300 mb-2" />
                          <p className="text-xs font-bold text-neutral-500">Sem lançamentos para taxa de aprovação.</p>
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={comparativeClassAverages} margin={{ top: 15, right: 10, left: -20, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E5E5" />
                            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#737373', fontWeight: 700 }} dy={8} />
                            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#737373', fontWeight: 700 }} domain={[0, 100]} />
                            <Tooltip 
                              cursor={{ fill: '#f8fafc', radius: 8 }}
                              content={({ active, payload }) => {
                                if (active && payload && payload.length) {
                                  const data = payload[0].payload;
                                  return (
                                    <div className="bg-neutral-900 p-4 rounded-2xl shadow-xl border border-neutral-800 text-white min-w-[170px] z-50">
                                      <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-1">{data.level}</p>
                                      <p className="font-black text-base tracking-tight mb-2">{data.name}</p>
                                      <div className="space-y-1.5 text-xs pt-2 border-t border-neutral-800">
                                        <div className="flex justify-between items-center">
                                          <span className="text-blue-400 font-bold">1º Trim Aprovação:</span>
                                          <span className="font-black">{data.p1Rate}%</span>
                                        </div>
                                        <div className="flex justify-between items-center">
                                          <span className="text-emerald-400 font-bold">2º Trim Aprovação:</span>
                                          <span className="font-black">{data.p2Rate}%</span>
                                        </div>
                                        <div className="flex justify-between items-center">
                                          <span className="text-amber-400 font-bold">3º Trim Aprovação:</span>
                                          <span className="font-black">{data.p3Rate}%</span>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                }
                                return null;
                              }}
                            />
                            <Legend 
                              iconType="circle" 
                              wrapperStyle={{ fontSize: '11px', fontWeight: 'bold', paddingTop: '12px' }} 
                            />
                            <Bar name="1º Trim (%)" dataKey="p1Rate" fill="#3b82f6" radius={[6, 6, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                            <Bar name="2º Trim (%)" dataKey="p2Rate" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                            <Bar name="3º Trim (%)" dataKey="p3Rate" fill="#f59e0b" radius={[6, 6, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                          </BarChart>
                        </ResponsiveContainer>
                      )
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={comparativeSchoolPassRates} margin={{ top: 15, right: 10, left: -20, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E5E5" />
                          <XAxis dataKey="period" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#737373', fontWeight: 700 }} dy={8} />
                          <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#737373', fontWeight: 700 }} domain={[0, 100]} />
                          <Tooltip 
                            cursor={{ fill: '#f8fafc', radius: 8 }}
                            content={({ active, payload }) => {
                              if (active && payload && payload.length) {
                                const data = payload[0].payload;
                                return (
                                  <div className="bg-neutral-900 p-4 rounded-2xl shadow-xl border border-neutral-800 text-white min-w-[170px] z-50">
                                    <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-1">Aprovação Global Institucional</p>
                                    <p className="font-black text-base tracking-tight mb-2">{data.fullName}</p>
                                    <div className="space-y-1.5 text-xs pt-2 border-t border-neutral-800">
                                      <div className="flex justify-between items-center">
                                        <span className="text-emerald-400 font-bold">Taxa de Aprovação:</span>
                                        <span className="font-black">{data.taxaAprovacao}%</span>
                                      </div>
                                      <div className="flex justify-between items-center">
                                        <span className="text-blue-400 font-bold">Média Geral Escola:</span>
                                        <span className="font-black">{data.mediaGeral} v</span>
                                      </div>
                                      <div className="flex justify-between items-center text-neutral-300">
                                        <span>Total Aprovados:</span>
                                        <span className="font-black text-emerald-400">{data.aprovados} alunos</span>
                                      </div>
                                      <div className="flex justify-between items-center text-neutral-300">
                                        <span>Não Aprovados:</span>
                                        <span className="font-black text-rose-400">{data.reprovados} alunos</span>
                                      </div>
                                    </div>
                                  </div>
                                );
                              }
                              return null;
                            }}
                          />
                          <Bar name="Taxa de Aprovação (%)" dataKey="taxaAprovacao" radius={[8, 8, 0, 0]} maxBarSize={48} isAnimationActive={false}>
                            {comparativeSchoolPassRates.map((entry, index) => {
                              const color = index === 0 ? '#3b82f6' : index === 1 ? '#10b981' : '#f59e0b';
                              return <Cell key={`cell-sch-${index}`} fill={color} />;
                            })}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-bold bg-emerald-50 text-emerald-800 p-3 rounded-2xl border border-emerald-100/80 mt-2">
                    <span>💡 Comparativo de taxa de aprovação (%) calculado por turma e por trimestre.</span>
                  </div>
                </div>

              </div>
            </div>
          </>
        )}

      </div>
    </div>
  );
}

function StudentModal({ student, classes, onClose, onSave }: { 
  student: Student | null, 
  classes: Class[],
  onClose: () => void, 
  onSave: (s: Student) => void 
}) {
  const [formData, setFormData] = useState<Partial<Student>>(
    student || { 
      name: '', 
      bi: '', 
      birthDate: '', 
      gender: 'M', 
      guardianName: '', 
      guardianPhone: '', 
      classId: classes[0]?.id || '',
      enrollmentStatus: 'Matriculado',
      enrollmentDate: new Date().toISOString().split('T')[0]
    }
  );

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-[60] flex items-center justify-center p-4">
      <motion.div 
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-white rounded-[32px] w-full max-w-2xl shadow-2xl overflow-hidden border border-white/20 flex flex-col max-h-[90vh]"
      >
        <div className="p-6 sm:p-8 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/50 shrink-0">
          <div>
            <h3 className="text-2xl font-black text-neutral-900 tracking-tight">{student ? 'Editar Aluno' : 'Nova Matrícula'}</h3>
            <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest mt-1">Preencha os dados do estudante</p>
          </div>
          <button onClick={onClose} className="text-neutral-400 hover:text-neutral-900 p-3 hover:bg-white rounded-2xl transition-all shadow-sm border border-transparent hover:border-neutral-100">
            <X size={24} />
          </button>
        </div>

        <div className="p-6 sm:p-8 space-y-6 overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Nome Completo</label>
              <input 
                type="text" 
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-4 py-3 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
                placeholder="Ex: Manuel António"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Nº do BI</label>
              <input 
                type="text" 
                value={formData.bi}
                onChange={(e) => setFormData({ ...formData, bi: e.target.value })}
                className="w-full px-4 py-3 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
                placeholder="Ex: 000000000LA000"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Data de Nascimento</label>
              <input 
                type="date" 
                value={formData.birthDate}
                onChange={(e) => setFormData({ ...formData, birthDate: e.target.value })}
                className="w-full px-4 py-3 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Gênero</label>
              <select 
                value={formData.gender}
                onChange={(e) => setFormData({ ...formData, gender: e.target.value as 'M' | 'F' })}
                className="w-full px-4 py-3 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
              >
                <option value="M">Masculino</option>
                <option value="F">Feminino</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Nome do Encarregado</label>
              <input 
                type="text" 
                value={formData.guardianName}
                onChange={(e) => setFormData({ ...formData, guardianName: e.target.value })}
                className="w-full px-4 py-3 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Telefone do Encarregado</label>
              <input 
                type="text" 
                value={formData.guardianPhone}
                onChange={(e) => setFormData({ ...formData, guardianPhone: e.target.value })}
                className="w-full px-4 py-3 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Turma</label>
              <select 
                value={formData.classId}
                onChange={(e) => setFormData({ ...formData, classId: e.target.value })}
                className="w-full px-4 py-3 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
              >
                {classes.map(c => (
                  <option key={c.id} value={c.id}>{c.name} - {c.level}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Estado da Matrícula</label>
              <select 
                value={formData.enrollmentStatus}
                onChange={(e) => setFormData({ ...formData, enrollmentStatus: e.target.value as any })}
                className="w-full px-4 py-3 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
              >
                <option value="Matriculado">Matriculado</option>
                <option value="Confirmado">Confirmado</option>
                <option value="Pendente">Pendente</option>
                <option value="Desistente">Desistente</option>
                <option value="Transferido">Transferido</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Zona de Residência</label>
              <input 
                type="text" 
                value={formData.residentialZone || ''}
                onChange={(e) => setFormData({ ...formData, residentialZone: e.target.value })}
                className="w-full px-4 py-3 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
                placeholder="Ex: Bairro Central"
              />
            </div>
          </div>

          <button 
            onClick={() => onSave({ ...formData, id: student?.id || Date.now().toString() } as Student)}
            className="w-full bg-emerald-600 text-white py-4 rounded-2xl font-black shadow-lg shadow-emerald-100 hover:bg-emerald-700 transition-all active:scale-95 mt-4"
          >
            {student ? 'Guardar Alterações' : 'Finalizar Matrícula'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

function StudentsView({ 
  students, 
  classes, 
  grades, 
  onAddStudent, 
  onUpdateStudent, 
  onDeleteStudent, 
  getGrade, 
  setActiveView,
  isAdding,
  setIsAdding,
  editingStudent,
  setEditingStudent,
  currentUser,
  schoolSettings,
  schoolSubsystems,
  onImportStudents
}: { 
  students: Student[], 
  classes: Class[], 
  grades: Grade[],
  onAddStudent?: (s: Student) => void,
  onUpdateStudent?: (s: Student) => void,
  onDeleteStudent?: (id: string) => void,
  getGrade: (studentId: string, subjectId: string, period: string, type?: 'MAC' | 'NPT' | 'AC1' | 'AC2' | 'AC3') => number,
  setActiveView: (view: View) => void,
  isAdding: boolean,
  setIsAdding: (b: boolean) => void,
  editingStudent: Student | null,
  setEditingStudent: (s: Student | null) => void,
  currentUser?: SystemUser,
  schoolSettings?: SchoolSettings,
  schoolSubsystems?: AngolanEducationSubsystem[],
  onImportStudents?: (students: Omit<Student, 'id' | 'enrollmentDate'>[]) => boolean | void
} ) {
  const [selectedStudentForGrades, setSelectedStudentForGrades] = useState<Student | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [subsystemFilter, setSubsystemFilter] = useState<string>('Todos');
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [ageRange, setAgeRange] = useState<string>('all');
  const [zoneFilter, setZoneFilter] = useState<string>('all');
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, subsystemFilter, selectedClassId, statusFilter, ageRange, zoneFilter]);

  const availableSubsystems = useMemo(() => {
    const set = new Set<AngolanEducationSubsystem>(schoolSubsystems || []);
    classes.forEach(c => set.add(inferClassSubsystem(c)));
    return ANGOLA_EDUCATION_SUBSYSTEMS.filter(m => set.size === 0 || set.has(m.id));
  }, [schoolSubsystems, classes]);

  const subsystemFilteredClasses = useMemo(() => {
    if (subsystemFilter === 'Todos') return classes;
    return classes.filter(c => inferClassSubsystem(c) === subsystemFilter);
  }, [classes, subsystemFilter]);

  const classMap = useMemo(() => {
    const map = new Map<string, Class>();
    classes.forEach(c => map.set(c.id, c));
    return map;
  }, [classes]);

  const studentMap = useMemo(() => {
    const map = new Map<string, Student>();
    students.forEach(s => map.set(s.id, s));
    return map;
  }, [students]);

  const calculateAge = (birthDate: string) => {
    if (!birthDate) return 0;
    try {
      const birth = new Date(birthDate);
      if (isNaN(birth.getTime())) return 0;
      const diff = Date.now() - birth.getTime();
      return Math.abs(new Date(diff).getUTCFullYear() - 1970);
    } catch (e) {
      return 0;
    }
  };

  const zones = useMemo(
    () => Array.from(new Set(students.map(s => s.residentialZone).filter(Boolean) as string[])),
    [students]
  );

  const filteredStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return students.filter(s => {
      const cls = classMap.get(s.classId);
      const matchesSubsystem = subsystemFilter === 'Todos' || (cls ? inferClassSubsystem(cls) === subsystemFilter : false);
      const matchesSearch = !q || s.name.toLowerCase().includes(q) || s.bi.toLowerCase().includes(q);
      const matchesClass = selectedClassId === 'all' || s.classId === selectedClassId;
      const matchesStatus = statusFilter === 'all' || s.enrollmentStatus === statusFilter;
      
      let matchesAge = true;
      if (ageRange !== 'all') {
        const age = calculateAge(s.birthDate);
        matchesAge =
          (ageRange === '0-5' && age <= 5) ||
          (ageRange === '6-10' && age >= 6 && age <= 10) ||
          (ageRange === '11-15' && age >= 11 && age <= 15) ||
          (ageRange === '16-20' && age >= 16 && age <= 20) ||
          (ageRange === '21+' && age >= 21);
      }
      
      const matchesZone = zoneFilter === 'all' || s.residentialZone === zoneFilter;
      return matchesSubsystem && matchesSearch && matchesClass && matchesStatus && matchesAge && matchesZone;
    });
  }, [students, classMap, subsystemFilter, searchTerm, selectedClassId, statusFilter, ageRange, zoneFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / pageSize));
  const paginatedStudents = useMemo(
    () => filteredStudents.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredStudents, currentPage]
  );

  const handleExportExcel = () => {
    const data = filteredStudents.map((s, i) => ({
      'Nº': i + 1,
      'Nome Completo': s.name,
      'Gênero': s.gender,
      'BI': s.bi,
      'Turma': classMap.get(s.classId)?.name || 'N/A',
      'Estado': s.enrollmentStatus,
      'Zona': s.residentialZone || 'N/A'
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Alunos');
    XLSX.writeFile(workbook, `Lista_Alunos_${zoneFilter !== 'all' ? zoneFilter : 'Geral'}.xlsx`);
  };

  const getMTLocal = (studentId: string, subjectId: string, period: string) => {
    const student = studentMap.get(studentId);
    const cls = student ? classMap.get(student.classId) : undefined;
    return calculateMT(studentId, subjectId, period, getGrade, cls?.level);
  };

  const { totalStudents, maleStudents, femaleStudents } = useMemo(() => {
    let m = 0;
    let f = 0;
    filteredStudents.forEach(s => {
      if (s.gender === 'M') m++;
      else if (s.gender === 'F') f++;
    });
    return { totalStudents: filteredStudents.length, maleStudents: m, femaleStudents: f };
  }, [filteredStudents]);

  return (
    <div className="space-y-8">
      <div className="hidden print:block text-center pb-4 border-b border-neutral-300 mb-4">
        <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-700">
          {schoolSettings?.republica || 'República de Angola'}
        </p>
        {schoolSettings?.direccaoMunicipal && (
          <p className="text-[10px] font-semibold uppercase text-neutral-600">{schoolSettings.direccaoMunicipal}</p>
        )}
        <p className="w-full text-center text-sm font-bold uppercase text-neutral-900 mt-0.5">
          {schoolSettings?.nomeEscola || 'Instituição de Ensino'}
        </p>
        <h2 className="text-base font-bold text-neutral-900 mt-2">Registo Geral de Alunos Matriculados</h2>
      </div>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <button 
            onClick={() => window.print()}
            className="bg-white border border-neutral-200 text-neutral-600 px-4 py-3 rounded-2xl flex items-center justify-center gap-2 font-bold transition-all hover:bg-neutral-50 active:scale-95"
          >
            <Printer size={18} />
            Imprimir
          </button>
          <button 
            onClick={handleExportExcel}
            className="bg-white border border-neutral-200 text-neutral-600 px-4 py-3 rounded-2xl flex items-center justify-center gap-2 font-bold transition-all hover:bg-neutral-50 active:scale-95"
          >
            <FileSpreadsheet size={18} />
            Excel
          </button>
          <button 
            onClick={() => setActiveView('lists')}
            className="bg-white border border-neutral-200 text-neutral-600 px-4 py-3 rounded-2xl flex items-center justify-center gap-2 font-bold transition-all hover:bg-neutral-50 active:scale-95"
          >
            <Check size={18} />
            Ver Listas
          </button>
          <div className="relative group flex-1 sm:flex-none">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 group-focus-within:text-emerald-600 transition-colors" size={18} />
            <input 
              type="text" 
              placeholder="Pesquisar por nome ou BI..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-11 pr-4 py-3 bg-white border border-neutral-300 rounded-2xl text-sm w-full lg:w-96 outline-none focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 transition-all font-bold text-neutral-800 shadow-sm"
            />
            {searchTerm && (
              <button 
                onClick={() => setSearchTerm('')}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600"
              >
                <X size={16} />
              </button>
            )}
          </div>
          <div className="relative flex-1 sm:flex-none">
            <select
              value={subsystemFilter}
              onChange={(e) => {
                setSubsystemFilter(e.target.value);
                setSelectedClassId('all');
              }}
              aria-label="Filtrar alunos por subsistema de ensino"
              className="appearance-none pl-4 pr-10 py-3 bg-white border border-neutral-200 rounded-2xl text-sm outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all w-full sm:min-w-[210px] font-bold text-neutral-700"
            >
              <option value="Todos">Todos os Subsistemas</option>
              {availableSubsystems.map(sub => (
                <option key={sub.id} value={sub.id}>{sub.shortName}</option>
              ))}
            </select>
            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-400">
              <ChevronRight size={16} className="rotate-90" />
            </div>
          </div>
          <div className="relative flex-1 sm:flex-none">
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="appearance-none pl-4 pr-10 py-3 bg-white border border-neutral-200 rounded-2xl text-sm outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all w-full sm:min-w-[220px] font-bold text-neutral-700"
            >
              <option value="all">Todas as Turmas</option>
              {subsystemFilteredClasses.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-400">
              <ChevronRight size={16} className="rotate-90" />
            </div>
          </div>
          <div className="relative flex-1 sm:flex-none">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="appearance-none pl-4 pr-10 py-3 bg-white border border-neutral-200 rounded-2xl text-sm outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all w-full sm:min-w-[180px] font-bold text-neutral-700"
            >
              <option value="all">Todos os Estados</option>
              <option value="Matriculado">Matriculado</option>
              <option value="Confirmado">Confirmado</option>
              <option value="Pendente">Pendente</option>
              <option value="Desistente">Desistente</option>
              <option value="Transferido">Transferido</option>
            </select>
            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-400">
              <ChevronRight size={16} className="rotate-90" />
            </div>
          </div>
          <div className="relative flex-1 sm:flex-none">
            <select
              value={ageRange}
              onChange={(e) => setAgeRange(e.target.value)}
              className="appearance-none pl-4 pr-10 py-3 bg-white border border-neutral-200 rounded-2xl text-sm outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all w-full sm:min-w-[150px] font-bold text-neutral-700"
            >
              <option value="all">Idade: Todas</option>
              <option value="0-5">0-5 anos</option>
              <option value="6-10">6-10 anos</option>
              <option value="11-15">11-15 anos</option>
              <option value="16-20">16-20 anos</option>
              <option value="21+">21+ anos</option>
            </select>
            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-400">
              <ChevronRight size={16} className="rotate-90" />
            </div>
          </div>
          <div className="relative flex-1 sm:flex-none">
            <select
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              className="appearance-none pl-4 pr-10 py-3 bg-white border border-neutral-200 rounded-2xl text-sm outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all w-full sm:min-w-[180px] font-bold text-neutral-700"
            >
              <option value="all">Zona: Todas</option>
              {zones.map(z => <option key={z} value={z}>{z}</option>)}
            </select>
            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-400">
              <ChevronRight size={16} className="rotate-90" />
            </div>
          </div>
        </div>
        {onAddStudent && (
          <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
            <button 
              onClick={() => setIsImportModalOpen(true)}
              className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-2xl flex items-center justify-center gap-2 font-bold transition-all shadow-lg shadow-blue-100 active:scale-95 w-full lg:w-auto"
            >
              <FileDown size={20} />
              Importar Excel
            </button>
            <button 
              onClick={() => setIsAdding(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-2xl flex items-center justify-center gap-2 font-bold transition-all shadow-lg shadow-emerald-100 active:scale-95 w-full lg:w-auto"
            >
              <Plus size={20} />
              Nova Matrícula
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {[
          { label: 'Total Alunos', value: totalStudents, icon: Users, color: 'text-emerald-600', bg: 'bg-emerald-50' },
          { label: 'Masculino', value: maleStudents, icon: UserRound, color: 'text-blue-600', bg: 'bg-blue-50' },
          { label: 'Feminino', value: femaleStudents, icon: UserRound, color: 'text-rose-600', bg: 'bg-rose-50' },
          { label: 'Turmas', value: classes.length, icon: Layers, color: 'text-amber-600', bg: 'bg-amber-50' },
        ].map((stat, i) => (
          <div key={i} className="bg-white p-6 rounded-[32px] border border-neutral-200 shadow-sm">
            <div className="flex items-center gap-3 mb-4">
              <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", stat.bg, stat.color)}>
                <stat.icon size={20} />
              </div>
              <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">{stat.label}</span>
            </div>
            <h4 className="text-2xl font-black text-neutral-900 tracking-tight">{stat.value}</h4>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-3xl border border-neutral-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto -mx-4 sm:mx-0">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead>
              <tr className="bg-neutral-50/50 border-b border-neutral-100">
                <th className="px-6 sm:px-8 py-5 text-[10px] font-black text-neutral-400 uppercase tracking-widest">Aluno</th>
                <th className="px-6 sm:px-8 py-5 text-[10px] font-black text-neutral-400 uppercase tracking-widest">Documento BI</th>
                <th className="px-6 sm:px-8 py-5 text-[10px] font-black text-neutral-400 uppercase tracking-widest">Turma Actual</th>
                <th className="px-6 sm:px-8 py-5 text-[10px] font-black text-neutral-400 uppercase tracking-widest">Estado</th>
                <th className="px-6 sm:px-8 py-5 text-[10px] font-black text-neutral-400 uppercase tracking-widest text-right">Acções</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-50">
              {paginatedStudents.map((student) => {
                const studentClass = classMap.get(student.classId);
                return (
                <tr key={student.id} className="hover:bg-neutral-50/50 transition-colors group">
                  <td className="px-6 sm:px-8 py-5">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-black text-sm border border-emerald-100 shadow-sm">
                        {student.name.charAt(0)}
                      </div>
                      <div>
                        <p className="font-bold text-neutral-900 tracking-tight text-sm sm:text-base">{student.name}</p>
                        <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-tighter">{student.gender === 'M' ? 'Masculino' : 'Feminino'}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 sm:px-8 py-5">
                    <span className="text-xs sm:text-sm font-bold text-neutral-500 font-mono bg-neutral-100 px-2 py-1 rounded-lg">{student.bi}</span>
                  </td>
                  <td className="px-6 sm:px-8 py-5">
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                        <span className="text-xs sm:text-sm font-bold text-neutral-700">
                          {studentClass?.name || 'N/A'}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-tighter mt-0.5 ml-3.5">
                        {studentClass?.level || 'N/A'}
                      </span>
                    </div>
                  </td>
                  <td className="px-6 sm:px-8 py-5">
                    <span className={cn(
                      "px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5",
                      student.enrollmentStatus === 'Matriculado' ? "bg-emerald-50 text-emerald-700" :
                      student.enrollmentStatus === 'Confirmado' ? "bg-blue-50 text-blue-700" :
                      student.enrollmentStatus === 'Transferido' ? "bg-indigo-50 text-indigo-700" :
                      student.enrollmentStatus === 'Desistente' ? "bg-neutral-100 text-neutral-500" :
                      "bg-amber-50 text-amber-700"
                    )}>
                      <div className={cn(
                        "w-1.5 h-1.5 rounded-full",
                        student.enrollmentStatus === 'Matriculado' ? "bg-emerald-500" :
                        student.enrollmentStatus === 'Confirmado' ? "bg-blue-500" :
                        student.enrollmentStatus === 'Transferido' ? "bg-indigo-500" :
                        student.enrollmentStatus === 'Desistente' ? "bg-neutral-400" : "bg-amber-500"
                      )} />
                      {student.enrollmentStatus}
                    </span>
                  </td>
                  <td className="px-6 sm:px-8 py-5 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button 
                        onClick={() => setSelectedStudentForGrades(student)}
                        className="p-2 bg-neutral-100 text-neutral-600 hover:bg-emerald-600 hover:text-white rounded-xl transition-colors active:scale-95 shadow-sm"
                        title="Histórico Escolar"
                      >
                        <BookOpen size={14} />
                      </button>
                      <button 
                        onClick={() => setEditingStudent(student)}
                        className="p-2 bg-neutral-100 text-neutral-600 hover:bg-blue-600 hover:text-white rounded-xl transition-colors active:scale-95 shadow-sm"
                        title="Editar Aluno"
                      >
                        <Edit size={14} />
                      </button>
                      {onDeleteStudent && (
                        <button 
                          onClick={() => onDeleteStudent(student.id)}
                          className="p-2 bg-neutral-100 text-neutral-600 hover:bg-rose-600 hover:text-white rounded-xl transition-colors active:scale-95 shadow-sm"
                          title="Eliminar Aluno"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {filteredStudents.length > pageSize && (
          <div className="px-6 sm:px-8 py-4 border-t border-neutral-100 bg-neutral-50/50 flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-xs font-bold text-neutral-500">
              A mostrar {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredStudents.length)} de {filteredStudents.length} alunos
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                className="px-4 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-black text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Anterior
              </button>
              <span className="text-xs font-black text-neutral-700 px-2">
                Página {currentPage} de {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                className="px-4 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-black text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Próxima
              </button>
            </div>
          </div>
        )}
        {filteredStudents.length === 0 && (
          <div className="p-20 text-center">
            <div className="w-16 h-16 bg-neutral-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <Search size={24} className="text-neutral-300" />
            </div>
            <p className="text-neutral-500 font-bold">Nenhum aluno encontrado</p>
            <p className="text-xs text-neutral-400 mt-1">Tente ajustar os seus filtros de pesquisa.</p>
          </div>
        )}
      </div>

      {selectedStudentForGrades && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-50 flex items-center justify-center p-2 sm:p-4">
          <motion.div 
            initial={{ scale: 0.95, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            className="bg-white rounded-[24px] sm:rounded-[32px] w-full max-w-5xl shadow-2xl overflow-hidden max-h-[95vh] flex flex-col border border-white/20"
          >
            <div className="p-6 sm:p-10 border-b border-neutral-100 flex items-center justify-between shrink-0 bg-neutral-50/50">
              <div className="flex items-center gap-4 sm:gap-6">
                <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl sm:rounded-3xl bg-emerald-600 text-white flex items-center justify-center font-black text-xl sm:text-2xl shadow-lg shadow-emerald-200">
                  {selectedStudentForGrades.name.charAt(0)}
                </div>
                <div>
                  <h3 className="text-xl sm:text-3xl font-black text-neutral-900 tracking-tight">Histórico Escolar</h3>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 mt-1">
                    <span className="text-xs sm:text-sm font-bold text-neutral-500">{selectedStudentForGrades.name}</span>
                    <div className="hidden sm:block w-1 h-1 rounded-full bg-neutral-300" />
                    <span className="text-[10px] sm:text-xs font-bold text-neutral-400 font-mono uppercase tracking-widest">{selectedStudentForGrades.bi}</span>
                  </div>
                </div>
              </div>
              <button onClick={() => setSelectedStudentForGrades(null)} className="text-neutral-400 hover:text-neutral-900 p-2 sm:p-3 hover:bg-white rounded-2xl transition-all shadow-sm border border-transparent hover:border-neutral-100">
                <X size={20} className="sm:w-6 sm:h-6" />
              </button>
            </div>
            
            <div className="p-4 sm:p-10 overflow-y-auto flex-1 space-y-6 sm:space-y-10">
              <div className="bg-white rounded-[20px] sm:rounded-[24px] border border-neutral-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[600px]">
                    <thead>
                      <tr className="bg-neutral-50 border-b border-neutral-100">
                        <th className="px-6 sm:px-8 py-4 sm:py-5 text-[10px] font-black text-neutral-400 uppercase tracking-widest">Disciplina</th>
                        <th className="px-6 sm:px-8 py-4 sm:py-5 text-[10px] font-black text-neutral-400 uppercase tracking-widest text-center">1º Trimestre</th>
                        <th className="px-6 sm:px-8 py-4 sm:py-5 text-[10px] font-black text-neutral-400 uppercase tracking-widest text-center">2º Trimestre</th>
                        <th className="px-6 sm:px-8 py-4 sm:py-5 text-[10px] font-black text-neutral-400 uppercase tracking-widest text-center">3º Trimestre</th>
                        <th className="px-6 sm:px-8 py-4 sm:py-5 text-[10px] font-black text-neutral-400 uppercase tracking-widest text-center">Média Geral</th>
                        <th className="px-6 sm:px-8 py-4 sm:py-5 text-[10px] font-black text-neutral-400 uppercase tracking-widest text-right">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-50">
                      {(() => {
                        const studentClass = classes.find(c => c.id === selectedStudentForGrades.classId);
                        const studentLevel = studentClass?.level || '1ª Classe';
                        const { threshold } = getGradeScale(studentLevel);
                        const studentSubjects = getSubjectsForClass(studentClass);

                        return studentSubjects.map((subject) => {
                          const n1 = getMTLocal(selectedStudentForGrades.id, subject, '1º Trimestre');
                          const n2 = getMTLocal(selectedStudentForGrades.id, subject, '2º Trimestre');
                          const n3 = getMTLocal(selectedStudentForGrades.id, subject, '3º Trimestre');
                          const cls = classes.find(c => c.id === selectedStudentForGrades.classId);
                          const media = calculateAnnual(selectedStudentForGrades.id, subject, getGrade, cls?.level).toFixed(1);
                          const isPassed = Number(media) >= threshold;

                          return (
                            <tr key={subject} className="hover:bg-neutral-50/50 transition-colors">
                              <td className="px-6 sm:px-8 py-4 sm:py-5 font-bold text-neutral-900">{subject}</td>
                              <td className="px-6 sm:px-8 py-4 sm:py-5 text-sm font-bold text-center">
                                <span className={n1 >= threshold ? "text-neutral-900" : "text-rose-600"}>{n1}</span>
                              </td>
                              <td className="px-6 sm:px-8 py-4 sm:py-5 text-sm font-bold text-center">
                                <span className={n2 >= threshold ? "text-neutral-900" : "text-rose-600"}>{n2}</span>
                              </td>
                              <td className="px-6 sm:px-8 py-4 sm:py-5 text-sm font-bold text-center">
                                <span className={n3 >= threshold ? "text-neutral-900" : "text-rose-600"}>{n3}</span>
                              </td>
                              <td className="px-6 sm:px-8 py-4 sm:py-5 text-center">
                                <span className={cn(
                                  "text-sm font-black",
                                  isPassed ? "text-neutral-900" : "text-rose-600"
                                )}>{media}</span>
                              </td>
                              <td className="px-6 sm:px-8 py-4 sm:py-5 text-right">
                                <span className={cn(
                                  "px-3 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider",
                                  isPassed ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                                )}>
                                  {isPassed ? 'Aprovado' : 'Reprovado'}
                                </span>
                              </td>
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-8">
                {[
                  { label: 'Média Global', value: '14.2', color: 'bg-emerald-50 text-emerald-700', border: 'border-emerald-100' },
                  { label: 'Assiduidade', value: '98%', color: 'bg-blue-50 text-blue-700', border: 'border-blue-100' },
                  { label: 'Comportamento', value: 'Excelente', color: 'bg-amber-50 text-amber-700', border: 'border-amber-100' },
                ].map((stat, i) => (
                  <div key={i} className={cn("p-6 sm:p-8 rounded-[20px] sm:rounded-[24px] border shadow-sm", stat.color, stat.border)}>
                    <p className="text-[10px] font-black uppercase tracking-widest opacity-70">{stat.label}</p>
                    <h4 className="text-2xl sm:text-4xl font-black mt-2 tracking-tight">{stat.value}</h4>
                  </div>
                ))}
              </div>
            </div>
            
            <div className="p-6 sm:p-10 border-t border-neutral-100 flex flex-col sm:flex-row justify-end shrink-0 bg-neutral-50/50 gap-4">
              <button 
                onClick={() => setSelectedStudentForGrades(null)}
                className="px-8 py-4 text-neutral-500 font-bold hover:text-neutral-900 transition-colors order-2 sm:order-1"
              >
                Fechar
              </button>
              <button 
                onClick={() => window.print()}
                className="bg-neutral-900 text-white px-10 py-4 rounded-2xl font-black flex items-center justify-center gap-3 hover:bg-neutral-800 transition-all active:scale-95 shadow-xl shadow-neutral-200 order-1 sm:order-2"
              >
                <FileDown size={20} />
                Imprimir Boletim
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {isAdding && (
        <StudentModal 
          student={null}
          classes={classes}
          onClose={() => setIsAdding(false)}
          onSave={async (s) => {
            onAddStudent(s);
            setIsAdding(false);
            
            // Generate PDF Receipt
            const doc = new jsPDF();
            const pageWidth = doc.internal.pageSize.getWidth();
            const studentClass = classes.find(c => c.id === s.classId);
            const insignia = await loadAngolaInsignia(schoolSettings?.logoBase64);
            const schoolTitle = (schoolSettings?.nomeEscola || 'INSTITUIÇÃO DE ENSINO').toUpperCase();
            
            let headerY = 20;
            if (insignia) {
              doc.addImage(insignia, getImageFormat(insignia), pageWidth / 2 - 10, 10, 20, 20);
              headerY = 36;
            }
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(13);
            doc.setTextColor(15, 23, 42);
            const schoolLines = doc.splitTextToSize(schoolTitle, pageWidth - 36) as string[];
            schoolLines.forEach((line, idx) => {
              doc.text(line, pageWidth / 2, headerY, { align: 'center' });
              if (idx < schoolLines.length - 1) headerY += 5.5;
            });

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(11);
            doc.setTextColor(100);
            doc.text('Recibo de Matrícula', pageWidth / 2, headerY + 7, { align: 'center' });
            
            doc.setLineWidth(0.5);
            doc.line(20, headerY + 12, 190, headerY + 12);
            const startY = headerY + 22;
            
            doc.setFontSize(12);
            doc.setTextColor(0);
            
            const lineHeight = 10;
            
            doc.setFont('helvetica', 'bold');
            doc.text('Dados do Aluno:', 20, startY);
            
            doc.setFont('helvetica', 'normal');
            doc.text(`Nome Completo: ${s.name}`, 20, startY + lineHeight);
            doc.text(`Nº do BI: ${s.bi}`, 20, startY + lineHeight * 2);
            doc.text(`Data de Nascimento: ${new Date(s.birthDate).toLocaleDateString('pt-PT')}`, 20, startY + lineHeight * 3);
            doc.text(`Género: ${s.gender === 'M' ? 'Masculino' : 'Feminino'}`, 20, startY + lineHeight * 4);
            
            doc.setFont('helvetica', 'bold');
            doc.text('Dados Académicos:', 20, startY + lineHeight * 6);
            
            doc.setFont('helvetica', 'normal');
            doc.text(`Turma: ${studentClass?.name || 'N/A'}`, 20, startY + lineHeight * 7);
            doc.text(`Nível/Classe: ${studentClass?.level || 'N/A'}`, 20, startY + lineHeight * 8);
            doc.text(`Data de Matrícula: ${new Date(s.enrollmentDate).toLocaleDateString('pt-PT')}`, 20, startY + lineHeight * 9);
            doc.text(`Estado: ${s.enrollmentStatus}`, 20, startY + lineHeight * 10);
            
            doc.setFont('helvetica', 'bold');
            doc.text('Encarregado de Educação:', 20, startY + lineHeight * 12);
            
            doc.setFont('helvetica', 'normal');
            doc.text(`Nome: ${s.guardianName}`, 20, startY + lineHeight * 13);
            doc.text(`Telefone: ${s.guardianPhone}`, 20, startY + lineHeight * 14);
            
            doc.setLineWidth(0.5);
            doc.line(20, 250, 190, 250);
            
            doc.setFontSize(12);
            doc.setTextColor(150);
            doc.text('Documento gerado pelo sistema B.A GestEscola', 105, 260, { align: 'center' });
            doc.text(`Data de emissão: ${new Date().toLocaleString('pt-PT')}`, 105, 265, { align: 'center' });
            
            doc.save(`Recibo_Matricula_${s.name.replace(/\s+/g, '_')}.pdf`);
          }}
        />
      )}

      {editingStudent && (
        <StudentModal 
          student={editingStudent}
          classes={classes}
          onClose={() => setEditingStudent(null)}
          onSave={(s) => {
            onUpdateStudent(s);
            setEditingStudent(null);
          }}
        />
      )}

      {isImportModalOpen && currentUser && (
        <ImportStudentsModal
          classes={classes}
          existingStudents={students}
          onImport={(importedStudents) => {
            if (onImportStudents) {
              return onImportStudents(importedStudents);
            }
            return true;
          }}
          onClose={() => setIsImportModalOpen(false)}
          currentUser={currentUser}
        />
      )}
    </div>
  );
}

function TeacherAssignmentModal({ teacher, classes, onClose, onUpdateTeachers, teachers }: {
  teacher: Teacher,
  classes: Class[],
  onClose: () => void,
  onUpdateTeachers?: (newTeachers: Teacher[]) => void,
  teachers: Teacher[]
}) {
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id || '');
  const selectedClass = classes.find(c => c.id === selectedClassId);
  const subjects = getSubjectsForClass(selectedClass);
  const [selectedSubject, setSelectedSubject] = useState(subjects[0] || '');

  useEffect(() => {
    if (subjects.length > 0 && !subjects.includes(selectedSubject)) {
      setSelectedSubject(subjects[0]);
    }
  }, [subjects, selectedSubject]);

  const handleAddAssignment = () => {
    if (!selectedClassId || !selectedSubject) return;
    
    // Check if already assigned
    const alreadyAssigned = teacher.assignments.some(a => a.classId === selectedClassId && a.subject === selectedSubject);
    if (alreadyAssigned) return;

    const updatedTeacher = {
      ...teacher,
      assignments: [...teacher.assignments, { classId: selectedClassId, subject: selectedSubject }]
    };

    onUpdateTeachers(teachers.map(t => t.id === teacher.id ? updatedTeacher : t));
  };

  const handleRemoveAssignment = (classId: string, subject: string) => {
    const updatedTeacher = {
      ...teacher,
      assignments: teacher.assignments.filter(a => !(a.classId === classId && a.subject === subject))
    };
    onUpdateTeachers(teachers.map(t => t.id === teacher.id ? updatedTeacher : t));
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-[60] flex items-center justify-center p-4">
      <motion.div 
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-white rounded-[32px] w-full max-w-2xl shadow-2xl overflow-hidden border border-white/20 flex flex-col max-h-[90vh]"
      >
        <div className="p-6 sm:p-8 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/50">
          <div>
            <h3 className="text-2xl font-black text-neutral-900 tracking-tight">Atribuir Turmas e Disciplinas</h3>
            <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest mt-1">Professor: {teacher.name}</p>
          </div>
          <button onClick={onClose} className="text-neutral-400 hover:text-neutral-900 p-3 hover:bg-white rounded-2xl transition-all shadow-sm border border-transparent hover:border-neutral-100">
            <X size={24} />
          </button>
        </div>

        <div className="p-6 sm:p-8 overflow-y-auto flex-1 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 bg-neutral-50 rounded-3xl border border-neutral-100">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Selecionar Turma</label>
              <select 
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
              >
                {classes.map((c, i) => (
                  <option key={`${c.id}-${i}`} value={c.id}>{c.name} ({c.shift})</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Selecionar Disciplina</label>
              <select 
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
              >
                {subjects.map((s, i) => (
                  <option key={`${s}-${i}`} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <button 
                onClick={handleAddAssignment}
                className="w-full bg-emerald-600 text-white py-4 rounded-2xl font-black shadow-lg shadow-emerald-100 hover:bg-emerald-700 transition-all flex items-center justify-center gap-2"
              >
                <Plus size={20} />
                Adicionar Atribuição
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <h4 className="text-xs font-black text-neutral-400 uppercase tracking-widest ml-1">Atribuições Atuais</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {teacher.assignments.length === 0 ? (
                <div className="col-span-full py-12 text-center bg-neutral-50 rounded-3xl border border-dashed border-neutral-200">
                  <p className="text-sm font-bold text-neutral-400">Nenhuma atribuição registada.</p>
                </div>
              ) : (
                teacher.assignments.map((a, i) => {
                  const cls = classes.find(c => c.id === a.classId);
                  return (
                    <div key={i} className="p-4 bg-white border border-neutral-100 rounded-2xl flex items-center justify-between shadow-sm group hover:border-emerald-200 transition-all">
                      <div>
                        <p className="text-sm font-black text-neutral-900">{a.subject}</p>
                        <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-tighter">{cls?.name || 'Turma não encontrada'}</p>
                      </div>
                      <button 
                        onClick={() => handleRemoveAssignment(a.classId, a.subject)}
                        className="p-2 text-neutral-300 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all opacity-0 group-hover:opacity-100"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

function TeachersAcademicView({ teachers, classes, onUpdateTeachers, onSelectClass }: {
  teachers: Teacher[],
  classes: Class[],
  onUpdateTeachers?: (newTeachers: Teacher[]) => void,
  onSelectClass: (cls: Class) => void
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTeacher, setSelectedTeacher] = useState<Teacher | null>(null);

  const filteredTeachers = teachers.filter(t => 
    t.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    t.specialization.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between bg-white p-6 rounded-[32px] border border-neutral-200 shadow-sm">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
          <input 
            type="text" 
            placeholder="Pesquisar professor por nome ou especialidade..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3.5 bg-neutral-50 border-transparent focus:bg-white focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 rounded-2xl text-sm font-bold transition-all outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredTeachers.map(teacher => (
          <motion.div 
            key={teacher.id}
            layout
            className="bg-white rounded-[32px] border border-neutral-200 overflow-hidden shadow-sm hover:shadow-xl hover:shadow-neutral-200/50 transition-all group"
          >
            <div className="p-8">
              <div className="flex items-start justify-between mb-6">
                <div className="w-16 h-16 rounded-2xl bg-emerald-50 flex items-center justify-center text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-all duration-500">
                  <UserRound size={32} />
                </div>
                <button 
                  onClick={() => setSelectedTeacher(teacher)}
                  className="p-3 bg-neutral-50 text-neutral-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-2xl transition-all"
                  title="Atribuir Turmas"
                >
                  <Settings size={20} />
                </button>
              </div>
              
              <div className="mb-6">
                <h3 className="text-xl font-black text-neutral-900 tracking-tight group-hover:text-emerald-600 transition-colors">{teacher.name}</h3>
                <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest mt-1">{teacher.specialization}</p>
              </div>

              <div className="space-y-4">
                <div className="flex items-center gap-3 text-neutral-500">
                  <Phone size={16} className="shrink-0" />
                  <span className="text-sm font-bold">{teacher.phone}</span>
                </div>
                
                <div className="pt-4 border-t border-neutral-100">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Turmas Atribuídas</span>
                    <span className="px-2 py-0.5 bg-emerald-50 text-emerald-600 rounded-lg text-[10px] font-black">
                      {teacher.assignments.length}
                    </span>
                  </div>
                  
                  <div className="flex flex-wrap gap-2">
                    {teacher.assignments.length === 0 ? (
                      <p className="text-[10px] font-bold text-neutral-300 italic">Nenhuma turma atribuída</p>
                    ) : (
                      teacher.assignments.slice(0, 3).map((a, i) => {
                        const cls = classes.find(c => c.id === a.classId);
                        return (
                          <button 
                            key={i} 
                            onClick={() => cls && onSelectClass(cls)}
                            className="px-3 py-1 bg-neutral-50 text-neutral-600 rounded-xl text-[10px] font-bold border border-neutral-100 hover:bg-emerald-50 hover:text-emerald-600 hover:border-emerald-200 transition-all"
                          >
                            {cls?.name || 'N/A'} - {a.subject}
                          </button>
                        );
                      })
                    )}
                    {teacher.assignments.length > 3 && (
                      <span className="px-3 py-1 bg-neutral-50 text-neutral-400 rounded-xl text-[10px] font-bold">
                        +{teacher.assignments.length - 3} mais
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {selectedTeacher && (
        <TeacherAssignmentModal 
          teacher={selectedTeacher}
          classes={classes}
          teachers={teachers}
          onClose={() => setSelectedTeacher(null)}
          onUpdateTeachers={onUpdateTeachers}
        />
      )}
    </div>
  );
}

function AcademicView({ classes, students, grades, onUpdateGrades, getGrade, teachers, onUpdateTeachers, schoolSettings, schoolSubsystems, showToast }: { 
  classes: Class[], 
  students: Student[],
  grades: Grade[],
  onUpdateGrades: (newGrades: Grade[]) => void,
  getGrade: (studentId: string, subjectId: string, period: string, type?: 'MAC' | 'NPT' | 'AC1' | 'AC2' | 'AC3' | 'Exame') => number,
  teachers: Teacher[],
  onUpdateTeachers?: (newTeachers: Teacher[]) => void,
  schoolSettings?: SchoolSettings,
  schoolSubsystems?: AngolanEducationSubsystem[],
  showToast?: (message: string, type: 'success' | 'error' | 'info' | 'warning') => void
}) {
  const [topTab, setTopTab] = useState<'Classes' | 'Teachers'>('Classes');
  const [selectedClass, setSelectedClass] = useState<Class | null>(null);
  const [activeTab, setActiveTab] = useState<'1T' | '2T' | '3T' | 'Anual'>('1T');
  const [isEditingClassName, setIsEditingClassName] = useState(false);
  const [tempClassName, setTempClassName] = useState('');
  const [subsystemFilter, setSubsystemFilter] = useState<string>('Todos');
  const [levelFilter, setLevelFilter] = useState<string>('Todos');
  const [classSearchTerm, setClassSearchTerm] = useState('');
  const [isEditingGrades, setIsEditingGrades] = useState(false);
  const [localGrades, setLocalGrades] = useState<Grade[]>([]);

  useEffect(() => {
    setIsEditingGrades(false);
  }, [activeTab, selectedClass]);

  const availableSubsystems = useMemo(() => {
    const set = new Set<AngolanEducationSubsystem>(schoolSubsystems || []);
    classes.forEach(c => set.add(inferClassSubsystem(c)));
    return ANGOLA_EDUCATION_SUBSYSTEMS.filter(m => set.size === 0 || set.has(m.id));
  }, [schoolSubsystems, classes]);

  const availableLevelOptions = useMemo(() => {
    if (subsystemFilter !== 'Todos') {
      const fromSub = getLevelsForSubsystems([subsystemFilter as AngolanEducationSubsystem]);
      const existing = classes
        .filter(c => inferClassSubsystem(c) === subsystemFilter)
        .map(c => c.level)
        .filter(l => l && !fromSub.includes(l));
      return Array.from(new Set([...fromSub, ...existing]));
    }
    const baseLevels = (schoolSubsystems && schoolSubsystems.length > 0)
      ? getLevelsForSubsystems(schoolSubsystems)
      : LEVELS.filter(l => l !== 'Todos');
    const existing = classes.map(c => c.level).filter(l => l && !baseLevels.includes(l));
    return Array.from(new Set([...baseLevels, ...existing]));
  }, [subsystemFilter, schoolSubsystems, classes]);

  const filteredClasses = useMemo(() => {
    const q = classSearchTerm.toLowerCase();
    return classes.filter(c => {
      const matchesSubsystem = subsystemFilter === 'Todos' || inferClassSubsystem(c) === subsystemFilter;
      const matchesLevel = levelFilter === 'Todos' || c.level === levelFilter;
      const matchesSearch = !q || c.name.toLowerCase().includes(q);
      return matchesSubsystem && matchesLevel && matchesSearch;
    });
  }, [classes, subsystemFilter, levelFilter, classSearchTerm]);

  const studentCountByClassId = useMemo(() => {
    const map = new Map<string, number>();
    students.forEach(s => {
      map.set(s.classId, (map.get(s.classId) || 0) + 1);
    });
    return map;
  }, [students]);

  const subjects = useMemo(() => getSubjectsForClass(selectedClass), [selectedClass]);

  const classStudents = useMemo(() => {
    if (!selectedClass) return [];
    return students
      .filter(s => s.classId === selectedClass.id)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [students, selectedClass]);

  const localGradeMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!isEditingGrades) return map;
    localGrades.forEach(g => {
      map.set(`${g.studentId}::${g.subjectId}::${g.period}::${g.type}`, g.value);
    });
    return map;
  }, [isEditingGrades, localGrades]);

  const handleStartEditing = () => {
    if (!selectedClass) return;
    const period = activeTab === '1T' ? '1º Trimestre' : activeTab === '2T' ? '2º Trimestre' : '3º Trimestre';
    const studentIdSet = new Set(classStudents.map(s => s.id));
    const scopedGrades = grades.filter(g => studentIdSet.has(g.studentId) && g.period === period && isMeaningfulGrade(g));
    setLocalGrades(scopedGrades);
    setIsEditingGrades(true);
  };

  const handleSaveGrades = () => {
    onUpdateGrades(localGrades);
    setIsEditingGrades(false);
  };

  const updateLocalGrade = (studentId: string, subjectId: string, period: string, type: 'AC1' | 'AC2' | 'AC3' | 'MAC' | 'NPT', value: number) => {
    const scale = selectedClass ? getGradeScale(selectedClass.level).max : 20;
    const safeVal = Number.isFinite(value) ? value : 0;
    const clampedValue = Math.min(scale, Math.max(0, safeVal));
    setLocalGrades(prev => {
      let updated = prev.map(g => (g.studentId === studentId && g.subjectId === subjectId && g.period === period && g.type === type) ? { ...g, value: clampedValue } : g);
      const existing = prev.find(g => g.studentId === studentId && g.subjectId === subjectId && g.period === period && g.type === type);
      if (!existing) {
        updated.push({ studentId, subjectId, period: period as any, type, value: clampedValue });
      }

      if (['AC1', 'AC2', 'AC3'].includes(type)) {
        const getVal = (t: 'AC1' | 'AC2' | 'AC3') => {
          if (t === type) return clampedValue;
          const f = updated.find(g => g.studentId === studentId && g.subjectId === subjectId && g.period === period && g.type === t);
          return f ? f.value : (getGrade(studentId, subjectId, period, t) || 0);
        };
        const ac1 = getVal('AC1');
        const ac2 = getVal('AC2');
        const ac3 = getVal('AC3');
        const newMac = Number(((ac1 + ac2 + ac3) / 3).toFixed(1));
        const macExist = updated.find(g => g.studentId === studentId && g.subjectId === subjectId && g.period === period && g.type === 'MAC');
        if (macExist) {
          updated = updated.map(g => (g.studentId === studentId && g.subjectId === subjectId && g.period === period && g.type === 'MAC') ? { ...g, value: newMac } : g);
        } else {
          updated.push({ studentId, subjectId, period: period as any, type: 'MAC', value: newMac });
        }
      }

      return updated;
    });
  };

  const getGradeValue = (studentId: string, subjectId: string, period: string, type: 'AC1' | 'AC2' | 'AC3' | 'MAC' | 'NPT' = 'MAC') => {
    if (isEditingGrades) {
      const localVal = localGradeMap.get(`${studentId}::${subjectId}::${period}::${type}`);
      if (localVal !== undefined) return localVal;
    }
    return getGrade(studentId, subjectId, period, type);
  };

  const getMT = (studentId: string, subjectId: string, period: string) => {
    return calculateMT(studentId, subjectId, period, getGradeValue, selectedClass?.level);
  };

  const stats = useMemo(() => {
    if (!selectedClass || activeTab === 'Anual') return null;
    if (classStudents.length === 0) return null;

    const period = activeTab === '1T' ? '1º Trimestre' : activeTab === '2T' ? '2º Trimestre' : '3º Trimestre';
    const { threshold } = getGradeScale(selectedClass.level);

    let totalGrades = 0;
    let totalCount = 0;
    let passes = 0;
    let fails = 0;

    const subjectStats = subjects.map(subject => {
      let subTotal = 0;
      let subPasses = 0;
      classStudents.forEach(s => {
        const g = getMT(s.id, subject, period);
        subTotal += g;
        if (g >= threshold) subPasses++;
      });
      return {
        subject,
        avg: (subTotal / classStudents.length).toFixed(1),
        passRate: ((subPasses / classStudents.length) * 100).toFixed(0)
      };
    });

    classStudents.forEach(s => {
      let studentAvg = 0;
      subjects.forEach(sub => {
        const g = getMT(s.id, sub, period);
        studentAvg += g;
        totalGrades += g;
        totalCount++;
      });
      if ((studentAvg / (subjects.length || 1)) >= threshold) passes++;
      else fails++;
    });

    const bestSubject = [...subjectStats].sort((a, b) => Number(b.avg) - Number(a.avg))[0];

    return {
      avg: totalCount > 0 ? (totalGrades / totalCount).toFixed(1) : '0.0',
      passRate: ((passes / classStudents.length) * 100).toFixed(0),
      bestSubject: bestSubject?.subject || 'N/A',
      totalStudents: classStudents.length,
      passes,
      fails
    };
  }, [selectedClass, activeTab, classStudents, subjects, isEditingGrades, localGradeMap, getGrade]);

  const calculateAnnualMedia = (studentId: string, subjectId: string) => {
    return formatGrade(calculateAnnual(studentId, subjectId, getGrade, selectedClass.level));
  };

  const exportToExcel = () => {
    if (!selectedClass) return;

    const classStudents = students
      .filter(s => s.classId === selectedClass.id)
      .sort((a, b) => a.name.localeCompare(b.name));

    const data = classStudents.map((student, index) => {
      const row: any = { 
        'Nº': index + 1,
        'Nome do Aluno': student.name 
      };
      
      if (activeTab === 'Anual') {
        subjects.forEach(subject => {
          row[`${subject} (MF)`] = calculateAnnualMedia(student.id, subject);
        });
        const mt1 = subjects.reduce((acc, sub) => acc + getMT(student.id, sub, '1º Trimestre'), 0) / (subjects.length || 1);
        const mt2 = subjects.reduce((acc, sub) => acc + getMT(student.id, sub, '2º Trimestre'), 0) / (subjects.length || 1);
        const mt3 = subjects.reduce((acc, sub) => acc + getMT(student.id, sub, '3º Trimestre'), 0) / (subjects.length || 1);
        const mf = (mt1 + mt2 + mt3) / 3;
        
        row['MT1'] = formatGrade(mt1);
        row['MT2'] = formatGrade(mt2);
        row['MT3'] = formatGrade(mt3);
        row['MF'] = formatGrade(mf);
        const { threshold } = getGradeScale(selectedClass.level);
        row['OBS'] = student.enrollmentStatus === 'Desistente' ? 'DESISTENTE' : mf >= threshold ? 'APTO' : 'N/APTO';
      } else {
        const period = activeTab === '1T' ? '1º Trimestre' : activeTab === '2T' ? '2º Trimestre' : '3º Trimestre';
        subjects.forEach(subject => {
          row[`${subject} MAC`] = getGrade(student.id, subject, period, 'MAC');
          row[`${subject} NPT`] = getGrade(student.id, subject, period, 'NPT');
          row[`${subject} MT`] = formatGrade(getMT(student.id, subject, period));
        });
      }
      return row;
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, `Pauta ${activeTab}`);
    
    const fileName = `Pauta_${selectedClass.name.replace(/ /g, '_')}_${activeTab}.xlsx`;
    XLSX.writeFile(workbook, fileName);
  };

  const exportToPDF = async () => {
    if (!selectedClass) return;

    const classStudents = students
      .filter(s => s.classId === selectedClass.id)
      .sort((a, b) => a.name.localeCompare(b.name));

    const doc = new jsPDF('l', 'mm', 'a4');
    const pageWidth = doc.internal.pageSize.getWidth();
    const title = `Pauta de Aproveitamento - ${selectedClass.name} (${activeTab === 'Anual' ? 'Anual' : activeTab})`;
    
    const insignia = await loadAngolaInsignia(schoolSettings?.logoBase64);
    let y = 14;
    if (insignia) {
      try {
        doc.addImage(insignia, getImageFormat(insignia), pageWidth / 2 - 7, 6, 14, 14);
        y = 23;
      } catch {
        y = 14;
      }
    }
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(55, 65, 81);
    doc.text((schoolSettings?.republica || 'REPÚBLICA DE ANGOLA').toUpperCase(), pageWidth / 2, y, { align: 'center' });
    y += 3.8;
    if (schoolSettings?.direccaoMunicipal) {
      doc.setFontSize(8);
      doc.text(schoolSettings.direccaoMunicipal.toUpperCase(), pageWidth / 2, y, { align: 'center' });
      y += 4;
    }
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    const schoolLines = doc.splitTextToSize((schoolSettings?.nomeEscola || 'INSTITUIÇÃO DE ENSINO').toUpperCase(), pageWidth - 36) as string[];
    schoolLines.forEach((line, idx) => {
      doc.text(line, pageWidth / 2, y, { align: 'center' });
      if (idx < schoolLines.length - 1) y += 4.5;
    });
    y += 4.5;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.line(14, y, pageWidth - 14, y);
    y += 5;

    doc.setFontSize(12);
    doc.text(title, pageWidth / 2, y, { align: 'center' });
    y += 4.5;
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(`Data de Emissão: ${new Date().toLocaleDateString('pt-PT')}`, pageWidth / 2, y, { align: 'center' });
    const startY = y + 5;

    let tableHeaders: string[];
    let tableData: any[];

    if (activeTab === 'Anual') {
      tableHeaders = ['Nº', 'Nome do Aluno', ...subjects.map(s => `${s.substring(0,3)}.`), 'MT1', 'MT2', 'MT3', 'EXAME', 'MFD', 'OBS'];
      tableData = classStudents.map((student, index) => {
        const mt1 = subjects.reduce((acc, sub) => acc + getMT(student.id, sub, '1º Trimestre'), 0) / (subjects.length || 1);
        const mt2 = subjects.reduce((acc, sub) => acc + getMT(student.id, sub, '2º Trimestre'), 0) / (subjects.length || 1);
        const mt3 = subjects.reduce((acc, sub) => acc + getMT(student.id, sub, '3º Trimestre'), 0) / (subjects.length || 1);
        const exameAvg = subjects.reduce((acc, sub) => acc + (getGrade(student.id, sub, 'Exame', 'Exame') || getGrade(student.id, sub, 'Exame', 'NPT') || 0), 0) / (subjects.length || 1);
        const mf = subjects.reduce((acc, sub) => acc + calculateAnnual(student.id, sub, getGrade, selectedClass.level), 0) / (subjects.length || 1);
        
        return [
          index + 1,
          student.name,
          ...subjects.map(subject => calculateAnnualMedia(student.id, subject)),
          formatGrade(mt1),
          formatGrade(mt2),
          formatGrade(mt3),
          exameAvg > 0 ? formatGrade(exameAvg) : '-',
          formatGrade(mf),
          student.enrollmentStatus === 'Desistente' ? 'DESISTENTE' : mf >= getGradeScale(selectedClass.level).threshold ? 'APTO' : 'N/APTO'
        ];
      });
    } else {
      const period = activeTab === '1T' ? '1º Trimestre' : activeTab === '2T' ? '2º Trimestre' : '3º Trimestre';
      tableHeaders = ['Nº', 'Nome do Aluno'];
      subjects.forEach(s => {
        tableHeaders.push(`${s.substring(0,3)}. MAC`);
        tableHeaders.push(`${s.substring(0,3)}. NPT`);
        tableHeaders.push(`${s.substring(0,3)}. MT`);
      });
      
      tableData = classStudents.map((student, index) => {
        const row = [index + 1, student.name];
        subjects.forEach(subject => {
          row.push(getGrade(student.id, subject, period, 'MAC').toString());
          row.push(getGrade(student.id, subject, period, 'NPT').toString());
          row.push(getMT(student.id, subject, period).toFixed(1));
        });
        return row;
      });
    }

    autoTable(doc, {
      startY: startY,
      head: [tableHeaders],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255] },
      styles: { fontSize: 12 },
      columnStyles: {
        0: { cellWidth: 8 },
        1: { cellWidth: 35 },
      }
    });

    // Add space for signatures and date
    const finalY = (doc as any).lastAutoTable?.finalY || (startY + 100);
    const paperWidth = 297;
    const paperHeight = 210;
    const margin = 14;
    
    let sigY = finalY + 10;
    const requiredHeight = 40;
    
    if (sigY + requiredHeight > paperHeight - margin) {
      doc.addPage();
      sigY = margin + 15;
    }
    
    // Date line
    doc.setFont('helvetica', 'bold');
    const dateFontSize = 9;
    doc.setFontSize(dateFontSize);
    const dateText = "Em _________________________, aos _____ de _________________ de 20____";
    doc.text(dateText, paperWidth - margin, sigY, { align: 'right' });
    
    // Signatures columns
    const colWidth = (paperWidth - (margin * 2)) / 3;
    const sigLabelY = sigY + 10;
    const lineY = sigLabelY + 14;
    
    const sigLabelFontSize = 9;
    const sigNameFontSize = 8;
    const sigDescFontSize = 7.5;
    
    const sigs = [
      { label: "O Professor", name: '', desc: "(Assinatura legível)" },
      { label: "O Subdirector Pedagógico", name: schoolSettings.subdirectorName || '', desc: "(Assinatura legível)" },
      { label: "O Director da Escola", name: schoolSettings.directorName || '', desc: "(Assinatura legível)" }
    ];
    
    sigs.forEach((sig, index) => {
      const colCenterX = margin + (index * colWidth) + (colWidth / 2);
      
      // Label
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(sigLabelFontSize);
      doc.setTextColor(15, 23, 42);
      doc.text(sig.label, colCenterX, sigLabelY, { align: 'center' });
      
      // Line
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(sigLabelFontSize);
      const lineText = "__________________________";
      doc.text(lineText, colCenterX, lineY, { align: 'center' });
      
      // Name below line
      let descY = lineY + 4;
      if (sig.name) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(sigNameFontSize);
        doc.setTextColor(15, 23, 42);
        doc.text(sig.name.toUpperCase(), colCenterX, lineY + 4.5, { align: 'center' });
        descY = lineY + 8.5;
      }

      // Description
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(sigDescFontSize);
      doc.setTextColor(100, 116, 139);
      doc.text(sig.desc, colCenterX, descY, { align: 'center' });
    });

    doc.save(`Pauta_${selectedClass.name.replace(/ /g, '_')}_${activeTab}.pdf`);
  };

  const exportStudentList = () => {
    if (!selectedClass) return;

    const classStudents = students
      .filter(s => s.classId === selectedClass.id)
      .sort((a, b) => a.name.localeCompare(b.name));

    const data = classStudents.map((student, index) => ({
      'Nº': index + 1,
      'Nome Completo': student.name,
      'BI': student.bi,
      'Género': student.gender === 'M' ? 'Masculino' : 'Feminino',
      'Estado': student.enrollmentStatus,
      'Data de Matrícula': student.enrollmentDate
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Lista de Alunos');
    
    const fileName = `Lista_Alunos_${selectedClass.name.replace(/ /g, '_')}.xlsx`;
    XLSX.writeFile(workbook, fileName);
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-4 p-1.5 bg-neutral-100 rounded-[28px] w-fit border border-neutral-200/50">
        <button
          onClick={() => setTopTab('Classes')}
          className={cn(
            "px-8 py-3 rounded-[22px] text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2",
            topTab === 'Classes' 
              ? "bg-white text-emerald-600 shadow-sm" 
              : "text-neutral-400 hover:text-neutral-600"
          )}
        >
          <Layers size={16} />
          Turmas e Pautas
        </button>
        <button
          onClick={() => setTopTab('Teachers')}
          className={cn(
            "px-8 py-3 rounded-[22px] text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2",
            topTab === 'Teachers' 
              ? "bg-white text-emerald-600 shadow-sm" 
              : "text-neutral-400 hover:text-neutral-600"
          )}
        >
          <UserRound size={16} />
          Professores e Atribuições
        </button>
      </div>

      {topTab === 'Teachers' ? (
        <TeachersAcademicView 
          teachers={teachers} 
          classes={classes} 
          onUpdateTeachers={onUpdateTeachers} 
          onSelectClass={(cls) => {
            setSelectedClass(cls);
            setTopTab('Classes');
          }}
        />
      ) : (
        <div className="space-y-8">
          {!selectedClass ? (
            <div className="space-y-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex-1">
              <h3 className="text-2xl font-black text-neutral-900 tracking-tight">Selecione uma Turma</h3>
              <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest mt-1">Escolha a turma para gerir pautas e notas</p>
              
              <div className="mt-4 relative max-w-md">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
                <input 
                  type="text" 
                  placeholder="Pesquisar turma pelo nome..." 
                  value={classSearchTerm}
                  onChange={(e) => setClassSearchTerm(e.target.value)}
                  className="w-full pl-12 pr-4 py-3 bg-white border border-neutral-200 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[220px]">
                <select
                  value={subsystemFilter}
                  onChange={(e) => {
                    setSubsystemFilter(e.target.value);
                    setLevelFilter('Todos');
                  }}
                  aria-label="Filtrar pautas por subsistema"
                  className="appearance-none w-full pl-4 pr-10 py-3 bg-white border border-neutral-200 rounded-2xl text-sm font-bold text-neutral-800 outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all cursor-pointer"
                >
                  <option value="Todos">Todos os Subsistemas</option>
                  {availableSubsystems.map((sub) => (
                    <option key={sub.id} value={sub.id}>{sub.shortName}</option>
                  ))}
                </select>
                <ChevronDown size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
              </div>

              <div className="relative min-w-[190px]">
                <select
                  value={levelFilter}
                  onChange={(e) => setLevelFilter(e.target.value)}
                  aria-label="Filtrar pautas por classe ou nível"
                  className="appearance-none w-full pl-4 pr-10 py-3 bg-white border border-neutral-200 rounded-2xl text-sm font-bold text-neutral-800 outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all cursor-pointer"
                >
                  <option value="Todos">Todas as Classes / Níveis</option>
                  {availableLevelOptions.map((lvl) => (
                    <option key={lvl} value={lvl}>{lvl}</option>
                  ))}
                </select>
                <ChevronDown size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {filteredClasses.map((cls) => {
              const classStudentsCount = studentCountByClassId.get(cls.id) || 0;
              return (
                <button 
                  key={cls.id} 
                  onClick={() => setSelectedClass(cls)}
                  className="bg-white p-6 rounded-[32px] border border-neutral-200 shadow-sm hover:shadow-xl hover:border-emerald-200 transition-all group text-left relative overflow-hidden"
                >
                  <div className="absolute top-0 right-0 w-24 h-24 bg-neutral-50 rounded-bl-[60px] -mr-12 -mt-12 transition-all group-hover:bg-emerald-50 duration-500" />
                  
                  <div className="relative flex items-center justify-between mb-6">
                    <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center font-black text-lg border border-emerald-100 group-hover:bg-emerald-600 group-hover:text-white transition-colors duration-300">
                      {cls.level.charAt(0)}
                    </div>
                    <span className="text-[10px] font-black text-neutral-400 bg-neutral-50 px-3 py-1.5 rounded-xl uppercase tracking-widest border border-neutral-100">{cls.shift}</span>
                  </div>
                  
                  <h4 className="font-black text-xl text-neutral-900 tracking-tight leading-tight group-hover:text-emerald-700 transition-colors">{cls.name}</h4>
                  <p className="text-[10px] font-black text-neutral-400 uppercase tracking-[0.2em] mt-1">{cls.level}</p>
                  
                  <div className="mt-8 pt-6 border-t border-neutral-50 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Users size={14} className="text-neutral-300" />
                      <span className="text-xs font-bold text-neutral-500">{classStudentsCount} Alunos</span>
                    </div>
                    <div className="flex items-center gap-1 text-emerald-600">
                      <span className="text-[10px] font-black uppercase tracking-widest">Abrir Pauta</span>
                      <ChevronRight size={14} />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          
          {filteredClasses.length === 0 && (
            <div className="p-20 text-center bg-white rounded-[40px] border border-dashed border-neutral-200">
              <div className="w-20 h-20 bg-neutral-50 rounded-full flex items-center justify-center mx-auto mb-6">
                <Layers size={32} className="text-neutral-200" />
              </div>
              <h4 className="text-xl font-black text-neutral-900">Nenhuma turma encontrada</h4>
              <p className="text-sm text-neutral-400 mt-2 max-w-xs mx-auto">Não existem turmas registadas para este nível de ensino no momento.</p>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8 bg-white p-6 sm:p-10 rounded-[32px] sm:rounded-[40px] border border-neutral-200 shadow-sm relative overflow-hidden">
            <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-50/50 rounded-bl-[200px] -mr-32 -mt-32 -z-0" />
            
            <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center gap-6 sm:gap-8">
              <button 
                onClick={() => setSelectedClass(null)} 
                className="w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center bg-neutral-100 text-neutral-600 hover:bg-emerald-600 hover:text-white rounded-2xl transition-all shadow-sm active:scale-95"
              >
                <X size={24} />
              </button>
              <div>
                <div className="flex flex-wrap items-center gap-3 mb-1">
                  <span className="text-[10px] font-black text-emerald-600 bg-emerald-50 px-3 py-1 rounded-lg uppercase tracking-widest border border-emerald-100">
                    {selectedClass.level}
                  </span>
                  <div className="hidden sm:block w-1 h-1 rounded-full bg-neutral-300" />
                  <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">
                    Turno {selectedClass.shift}
                  </span>
                </div>
                <div className="flex items-center gap-3 group">
                  <h3 className="text-2xl sm:text-4xl font-black text-neutral-900 tracking-tight">
                    {selectedClass.name}
                  </h3>
                  <button 
                    onClick={() => {
                      setTempClassName(selectedClass.name);
                      setIsEditingClassName(true);
                    }}
                    className="p-2 text-neutral-300 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl opacity-0 group-hover:opacity-100 transition-all"
                  >
                    <Pencil size={18} />
                  </button>
                </div>
                <p className="text-xs sm:text-sm font-bold text-neutral-400 mt-1">Gestão de pautas e aproveitamento escolar</p>
              </div>
            </div>

            <div className="relative z-10 flex flex-col sm:flex-row flex-wrap gap-4">
              <div className="flex flex-wrap gap-1 p-1 bg-neutral-100 rounded-[20px] border border-neutral-200/50">
                {(['1T', '2T', '3T', 'Anual'] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={cn(
                      "px-4 sm:px-6 py-2 rounded-[14px] text-[10px] font-black uppercase tracking-widest transition-all",
                      activeTab === tab ? "bg-white text-emerald-600 shadow-sm" : "text-neutral-400 hover:text-neutral-600"
                    )}
                  >
                    {tab === 'Anual' ? 'Anual' : tab}
                  </button>
                ))}
              </div>
              
              <div className="flex gap-2">
                {activeTab !== 'Anual' && (
                  <button 
                    onClick={() => isEditingGrades ? handleSaveGrades() : handleStartEditing()} 
                    className={cn(
                      "flex-1 sm:flex-none px-6 py-3 rounded-2xl text-xs font-black flex items-center justify-center gap-2 transition-all active:scale-95 shadow-lg",
                      isEditingGrades 
                        ? "bg-emerald-600 text-white hover:bg-emerald-700 shadow-emerald-100" 
                        : "bg-neutral-900 text-white hover:bg-neutral-800 shadow-neutral-100"
                    )}
                  >
                    {isEditingGrades ? <Check size={18} /> : <Pencil size={18} />}
                    {isEditingGrades ? 'Salvar' : 'Lançar Notas'}
                  </button>
                )}
                <div className="flex bg-white rounded-2xl border border-neutral-200 p-1 shadow-sm">
                  <button onClick={exportToExcel} className="p-2.5 text-neutral-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition-all" title="Exportar Excel">
                    <FileDown size={20} />
                  </button>
                  <button onClick={exportToPDF} className="p-2.5 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all" title="Exportar PDF (Pauta Actual)">
                    <FileDown size={20} />
                  </button>
                  <button 
                    onClick={() => {
                      if (selectedClass && schoolSettings) {
                        const classStudents = students.filter(s => s.classId === selectedClass.id).sort((a,b) => a.name.localeCompare(b.name));
                        generateUnifiedClassPautasPDF(selectedClass, classStudents, getGrade, schoolSettings, showToast);
                      }
                    }} 
                    className="p-2.5 text-neutral-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all" 
                    title="Exportar PDF Unificado (Todas as Disciplinas para Arquivo Impresso)"
                  >
                    <FileText size={20} />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Statistics Summary */}
          {stats && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                { label: 'Aproveitamento', value: `${stats.passRate}%`, icon: TrendingUp, color: 'text-emerald-600', bg: 'bg-emerald-50', desc: `${stats.passes} Alunos Aprovados` },
                { label: 'Média da Turma', value: stats.avg, icon: GraduationCap, color: 'text-blue-600', bg: 'bg-blue-50', desc: 'Escala 0-20 valores' },
                { label: 'Melhor Disciplina', value: stats.bestSubject, icon: BookOpen, color: 'text-amber-600', bg: 'bg-amber-50', desc: 'Maior média trimestral' },
                { label: 'Em Risco', value: stats.fails, icon: X, color: 'text-rose-600', bg: 'bg-rose-50', desc: 'Alunos abaixo da média' },
              ].map((stat, i) => (
                <div key={i} className="bg-white p-6 rounded-[32px] border border-neutral-200 shadow-sm">
                  <div className="flex items-center gap-3 mb-4">
                    <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", stat.bg, stat.color)}>
                      <stat.icon size={20} />
                    </div>
                    <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">{stat.label}</span>
                  </div>
                  <h4 className="text-3xl font-black text-neutral-900 tracking-tight truncate">{stat.value}</h4>
                  <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-tighter mt-1">{stat.desc}</p>
                </div>
              ))}
            </div>
          )}
          
          <div className="bg-white rounded-[40px] border border-neutral-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[1200px]">
                <thead>
                  <tr className="bg-neutral-50/50 border-b border-neutral-100">
                    <th rowSpan={activeTab === 'Anual' ? 1 : 2} className="px-8 py-6 text-[10px] font-black text-neutral-400 uppercase tracking-widest sticky left-0 bg-neutral-50/50 z-20 backdrop-blur-sm">Aluno</th>
                    {subjects.map((subject, i) => (
                      <th key={`${subject}-${i}`} colSpan={activeTab === 'Anual' ? 1 : 3} className="px-6 py-4 text-[10px] font-black text-neutral-400 uppercase tracking-widest text-center border-l border-neutral-100">{subject}</th>
                    ))}
                    {activeTab === 'Anual' && (
                      <>
                        <th className="px-6 py-6 text-[10px] font-black text-neutral-400 uppercase tracking-widest text-center border-l border-neutral-100">MT1</th>
                        <th className="px-6 py-6 text-[10px] font-black text-neutral-400 uppercase tracking-widest text-center border-l border-neutral-100">MT2</th>
                        <th className="px-6 py-6 text-[10px] font-black text-neutral-400 uppercase tracking-widest text-center border-l border-neutral-100">MT3</th>
                        <th className="px-8 py-6 text-[10px] font-black text-emerald-600 uppercase tracking-widest text-center bg-emerald-50/50 sticky right-0 z-20 backdrop-blur-sm border-l border-emerald-100">MF</th>
                        <th className="px-8 py-6 text-[10px] font-black text-neutral-400 uppercase tracking-widest text-center border-l border-neutral-100">OBS</th>
                      </>
                    )}
                  </tr>
                  {activeTab !== 'Anual' && (
                    <tr className="bg-neutral-50/50 border-b border-neutral-100">
                      {subjects.map((subject, i) => (
                        <React.Fragment key={`frag-head-${subject}-${i}`}>
                          <th className="px-2 py-2 text-[8px] font-black text-neutral-400 uppercase tracking-widest text-center border-l border-neutral-100">MAC</th>
                          <th className="px-2 py-2 text-[8px] font-black text-neutral-400 uppercase tracking-widest text-center">NPT</th>
                          <th className="px-2 py-2 text-[8px] font-black text-emerald-600 uppercase tracking-widest text-center bg-emerald-50/30">MT</th>
                        </React.Fragment>
                      ))}
                    </tr>
                  )}
                </thead>
                <tbody className="divide-y divide-neutral-50">
                  {(() => {
                    const { max: levelMax, threshold: levelThreshold } = getGradeScale(selectedClass.level);
                    return classStudents.map((student) => {
                      const mt1 = activeTab === 'Anual' ? subjects.reduce((acc, sub) => acc + getMT(student.id, sub, '1º Trimestre'), 0) / (subjects.length || 1) : 0;
                      const mt2 = activeTab === 'Anual' ? subjects.reduce((acc, sub) => acc + getMT(student.id, sub, '2º Trimestre'), 0) / (subjects.length || 1) : 0;
                      const mt3 = activeTab === 'Anual' ? subjects.reduce((acc, sub) => acc + getMT(student.id, sub, '3º Trimestre'), 0) / (subjects.length || 1) : 0;
                      const mf = (mt1 + mt2 + mt3) / 3;

                    return (
                      <tr key={student.id} className="hover:bg-neutral-50/50 transition-colors group">
                        <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 ">
                          {student.name}
                        </td>
                        {subjects.map((subject, i) => {
                          const period = activeTab === '1T' ? '1º Trimestre' : activeTab === '2T' ? '2º Trimestre' : '3º Trimestre';
                          
                          if (activeTab === 'Anual') {
                            const subjMf = calculateAnnualMedia(student.id, subject);
                            return (
                              <td key={`cell-${subject}-${i}`} className="px-6 py-5 text-center border-l border-neutral-50">
                                <span className={cn("text-sm font-black", Number(subjMf) >= levelThreshold ? "text-neutral-900" : "text-rose-600")}>
                                  {subjMf}
                                </span>
                              </td>
                            );
                          }

                          const mac = getGradeValue(student.id, subject, period, 'MAC');
                          const npt = getGradeValue(student.id, subject, period, 'NPT');
                          const mt = (mac + npt) / 2;

                          return (
                            <React.Fragment key={`frag-row-${student.id}-${subject}-${i}`}>
                              <td className="px-2 py-5 text-center border-l border-neutral-50">
                                {isEditingGrades ? (
                                  <input 
                                    type="number" min="0" max={levelMax} step="0.1"
                                    value={mac}
                                    onChange={(e) => updateLocalGrade(student.id, subject, period, 'MAC', Number(e.target.value))}
                                    className={cn("w-12 p-1 text-center bg-neutral-50 border border-neutral-200 rounded-lg outline-none focus:border-emerald-500 font-bold text-xs", mac >= levelThreshold ? "text-neutral-900" : "text-rose-600")}
                                  />
                                ) : (
                                  <span className={cn("text-xs font-bold", mac >= levelThreshold ? "text-neutral-900" : "text-rose-600")}>{mac}</span>
                                )}
                              </td>
                              <td className="px-2 py-5 text-center">
                                {isEditingGrades ? (
                                  <input 
                                    type="number" min="0" max={levelMax} step="0.1"
                                    value={npt}
                                    onChange={(e) => updateLocalGrade(student.id, subject, period, 'NPT', Number(e.target.value))}
                                    className={cn("w-12 p-1 text-center bg-neutral-50 border border-neutral-200 rounded-lg outline-none focus:border-emerald-500 font-bold text-xs", npt >= levelThreshold ? "text-neutral-900" : "text-rose-600")}
                                  />
                                ) : (
                                  <span className={cn("text-xs font-bold", npt >= levelThreshold ? "text-neutral-900" : "text-rose-600")}>{npt}</span>
                                )}
                              </td>
                              <td className="px-2 py-5 text-center bg-emerald-50/30">
                                <span className={cn("text-xs font-black", mt >= levelThreshold ? "text-neutral-900" : "text-rose-600")}>
                                  {mt.toFixed(1)}
                                </span>
                              </td>
                            </React.Fragment>
                          );
                        })}
                        {activeTab === 'Anual' && (
                          <>
                            <td className="px-6 py-5 text-center border-l border-neutral-50">
                              <span className={cn("text-sm font-bold", mt1 >= levelThreshold ? "text-neutral-900" : "text-rose-600")}>{mt1.toFixed(1)}</span>
                            </td>
                            <td className="px-6 py-5 text-center border-l border-neutral-50">
                              <span className={cn("text-sm font-bold", mt2 >= levelThreshold ? "text-neutral-900" : "text-rose-600")}>{mt2.toFixed(1)}</span>
                            </td>
                            <td className="px-6 py-5 text-center border-l border-neutral-50">
                              <span className={cn("text-sm font-bold", mt3 >= levelThreshold ? "text-neutral-900" : "text-rose-600")}>{mt3.toFixed(1)}</span>
                            </td>
                            <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 ">
                              <span className={cn("font-black text-lg", mf >= levelThreshold ? "text-neutral-900" : "text-rose-700")}>
                                {mf.toFixed(1)}
                              </span>
                            </td>
                            <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 ">
                              <span className={cn(
                                "text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-widest",
                                student.enrollmentStatus === 'Desistente' ? "bg-neutral-100 text-neutral-400" :
                                mf >= levelThreshold ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                              )}>
                                {student.enrollmentStatus === 'Desistente' ? 'DESISTENTE' : mf >= levelThreshold ? 'APTO' : 'N/APTO'}
                              </span>
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  });
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )}
</div>
);
}

function FinanceView({ students, payments, expenses = [], classes, onAddPayment, onAddExpense, onDeleteExpense, onUpdateExpense, confirmAction, currentUser, schoolName, schoolSettings }: { 
  students: Student[], 
  payments: Payment[], 
  expenses?: Expense[], 
  classes: Class[], 
  onAddPayment?: (p: Payment) => void,
  onAddExpense?: (e: Expense) => void,
  onDeleteExpense?: (id: string) => void,
  onUpdateExpense?: (e: Expense) => void,
  confirmAction: (title: string, message: string, onConfirm: () => void) => void,
  currentUser: any,
  schoolName?: string,
  schoolSettings?: SchoolSettings
}) {
  const [activeSubTab, setActiveSubTab] = useState<'entradas' | 'saidas' | 'caixa' | 'atrasos'>('entradas');
  const [isPaying, setIsPaying] = useState(false);
  const [isAddingExpense, setIsAddingExpense] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  // Payments Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('all');

  // Expenses Filters
  const [expenseSearchTerm, setExpenseSearchTerm] = useState('');
  const [selectedExpenseCategory, setSelectedExpenseCategory] = useState('all');

  const [paymentsPage, setPaymentsPage] = useState(1);
  const [expensesPage, setExpensesPage] = useState(1);
  const [caixaPage, setCaixaPage] = useState(1);
  const [atrasosPage, setAtrasosPage] = useState(1);
  const pageSize = 50;

  useEffect(() => { setPaymentsPage(1); setCaixaPage(1); }, [searchTerm, selectedClassId]);
  useEffect(() => { setExpensesPage(1); setCaixaPage(1); }, [expenseSearchTerm, selectedExpenseCategory]);

  const studentMap = useMemo(() => {
    const map = new Map<string, Student>();
    students.forEach(s => map.set(s.id, s));
    return map;
  }, [students]);

  const classMap = useMemo(() => {
    const map = new Map<string, Class>();
    classes.forEach(c => map.set(c.id, c));
    return map;
  }, [classes]);

  const filteredPayments = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return payments.filter(p => {
      const student = studentMap.get(p.studentId);
      const matchesSearch = !q || student?.name.toLowerCase().includes(q) || p.receiptNumber.toLowerCase().includes(q);
      const matchesClass = selectedClassId === 'all' || student?.classId === selectedClassId;
      return matchesSearch && matchesClass;
    });
  }, [payments, studentMap, searchTerm, selectedClassId]);

  const filteredExpenses = useMemo(() => {
    const q = expenseSearchTerm.trim().toLowerCase();
    return expenses.filter(e => {
      const matchesSearch = !q ||
        e.description.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        (e.receiptNumber && e.receiptNumber.toLowerCase().includes(q));
      const matchesCategory = selectedExpenseCategory === 'all' || e.category === selectedExpenseCategory;
      return matchesSearch && matchesCategory;
    });
  }, [expenses, expenseSearchTerm, selectedExpenseCategory]);

  const paymentsTotalPages = Math.max(1, Math.ceil(filteredPayments.length / pageSize));
  const paginatedPayments = useMemo(
    () => filteredPayments.slice((paymentsPage - 1) * pageSize, paymentsPage * pageSize),
    [filteredPayments, paymentsPage]
  );

  const expensesTotalPages = Math.max(1, Math.ceil(filteredExpenses.length / pageSize));
  const paginatedExpenses = useMemo(
    () => filteredExpenses.slice((expensesPage - 1) * pageSize, expensesPage * pageSize),
    [filteredExpenses, expensesPage]
  );

  const caixaTransactions = useMemo(() => {
    if (activeSubTab !== 'caixa') return [];
    const items = [
      ...filteredPayments.map(p => ({
        id: `p-${p.id}`,
        date: p.date,
        type: 'entrada' as const,
        desc: `${p.service} - ${studentMap.get(p.studentId)?.name || 'N/A'}`,
        amount: p.amount
      })),
      ...filteredExpenses.map(e => ({
        id: `e-${e.id}`,
        date: e.date,
        type: 'saida' as const,
        desc: e.description,
        amount: -e.amount
      }))
    ];
    return items.sort((a, b) => new Date(b.date.split('/').reverse().join('-')).getTime() - new Date(a.date.split('/').reverse().join('-')).getTime());
  }, [activeSubTab, filteredPayments, filteredExpenses, studentMap]);

  const caixaTotalPages = Math.max(1, Math.ceil(caixaTransactions.length / pageSize));
  const paginatedCaixa = useMemo(
    () => caixaTransactions.slice((caixaPage - 1) * pageSize, caixaPage * pageSize),
    [caixaTransactions, caixaPage]
  );

  const overdueStudents = useMemo(() => {
    if (activeSubTab !== 'atrasos') return [];
    const currentMonth = new Date().toLocaleString('pt-PT', { month: 'long' }).toLowerCase();
    const paidIds = new Set<string>();
    payments.forEach(p => {
      const svc = p.service.toLowerCase();
      if ((svc.includes('propina') || svc.includes('mensalidade')) && p.month?.toLowerCase() === currentMonth) {
        paidIds.add(p.studentId);
      }
    });
    return students.filter(s => !paidIds.has(s.id));
  }, [activeSubTab, students, payments]);

  const atrasosTotalPages = Math.max(1, Math.ceil(overdueStudents.length / pageSize));
  const paginatedOverdueStudents = useMemo(
    () => overdueStudents.slice((atrasosPage - 1) * pageSize, atrasosPage * pageSize),
    [overdueStudents, atrasosPage]
  );

  const generateReceiptPDF = async (payment: Payment, student: Student, cls: Class | undefined) => {
    const doc = new jsPDF();
    const insignia = await loadAngolaInsignia(schoolSettings?.logoBase64);
    
    let textStartY = 20;
    let startLineY = 35;
    
    if (insignia) {
      try {
        doc.addImage(insignia, getImageFormat(insignia), 95, 10, 20, 20);
        textStartY = 37;
        startLineY = 52;
      } catch (e) {
        console.error('Erro ao adicionar logótipo ao recibo:', e);
      }
    }
    
    // Header
    const pageWidth = doc.internal.pageSize.getWidth();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(20, 20, 20);
    const schoolLines = doc.splitTextToSize((schoolSettings?.nomeEscola || schoolName || 'INSTITUIÇÃO DE ENSINO').toUpperCase(), pageWidth - 36) as string[];
    let headerY = textStartY;
    schoolLines.forEach((line, idx) => {
      doc.text(line, pageWidth / 2, headerY, { align: 'center' });
      if (idx < schoolLines.length - 1) headerY += 5.5;
    });
    const extraY = headerY - textStartY;
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(12);
    doc.setTextColor(100, 100, 100);
    doc.text('RECIBO DE PAGAMENTO', pageWidth / 2, headerY + 8, { align: 'center' });
    
    // Receipt Info
    startLineY += extraY;
    doc.setDrawColor(230, 230, 230);
    doc.line(20, startLineY, 190, startLineY);
    
    doc.setFontSize(12);
    doc.setTextColor(0, 0, 0);
    doc.text(`Nº Recibo: ${payment.receiptNumber}`, 20, startLineY + 10);
    doc.text(`Data: ${payment.date}`, 190, startLineY + 10, { align: 'right' });
    
    // Student Info
    doc.setFillColor(245, 245, 245);
    doc.rect(20, startLineY + 20, 170, 40, 'F');
    
    doc.setFontSize(12);
    doc.setTextColor(100, 100, 100);
    doc.text('DADOS DO ALUNO', 25, startLineY + 27);
    
    doc.setFontSize(12);
    doc.setTextColor(0, 0, 0);
    doc.text(`Nome: ${student.name}`, 25, startLineY + 37);
    doc.text(`BI: ${student.bi}`, 25, startLineY + 45);
    doc.text(`Classe: ${cls?.name || 'N/A'}`, 25, startLineY + 53);
    
    // Payment Details
    doc.setFontSize(12);
    doc.setTextColor(100, 100, 100);
    doc.text('DETALHES DO PAGAMENTO', 20, startLineY + 75);
    
    autoTable(doc, {
      startY: startLineY + 80,
      head: [['Descrição', 'Mês', 'Valor']],
      body: [[
        payment.service,
        payment.month || 'N/A',
        `${payment.amount.toLocaleString()} AKZ`
      ]],
      theme: 'striped',
      headStyles: { fillColor: [30, 30, 30] },
      styles: { fontSize: 12 }
    });
    
    const finalY = (doc as any).lastAutoTable.finalY + 20;
    
    // Total
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(`TOTAL: ${payment.amount.toLocaleString()} AKZ`, 190, finalY, { align: 'right' });
    
    // Footer
    doc.setFontSize(12);
    doc.setFont('helvetica', 'normal');
    doc.text('___________________________', 105, finalY + 40, { align: 'center' });
    doc.text('Assinatura / Carimbo', 105, finalY + 48, { align: 'center' });
    
    doc.save(`Recibo_${payment.receiptNumber}_${student.name.replace(/\s+/g, '_')}.pdf`);
  };

  const handleExportPDF = async () => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const insignia = await loadAngolaInsignia(schoolSettings?.logoBase64);
    
    let textStartY = 18;
    if (insignia) {
      doc.addImage(insignia, getImageFormat(insignia), pageWidth / 2 - 10, 8, 20, 20);
      textStartY = 34;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    const schoolLines = doc.splitTextToSize((schoolSettings?.nomeEscola || schoolName || 'INSTITUIÇÃO DE ENSINO').toUpperCase(), pageWidth - 36) as string[];
    schoolLines.forEach((line, idx) => {
      doc.text(line, pageWidth / 2, textStartY, { align: 'center' });
      if (idx < schoolLines.length - 1) textStartY += 5.5;
    });
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(12);
    doc.setTextColor(71, 85, 105);
    doc.text('Relatório de Pagamentos e Serviços', pageWidth / 2, textStartY + 7, { align: 'center' });
    const startY = textStartY + 14;
    
    const tableData = filteredPayments.map((p, i) => {
      const student = students.find(s => s.id === p.studentId);
      const cls = classes.find(c => c.id === student?.classId);
      return [
        i + 1,
        student?.name || 'N/A',
        cls?.name || 'N/A',
        p.service,
        p.month || '-',
        `${p.amount.toLocaleString()} AKZ`,
        p.date,
        p.receiptNumber
      ];
    });

    autoTable(doc, {
      startY: startY,
      head: [['Nº', 'Aluno', 'Classe', 'Serviço', 'Mês', 'Valor', 'Data', 'Recibo']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [30, 30, 30] },
      styles: { fontSize: 12 }
    });

    doc.save('Relatorio_Financeiro.pdf');
  };

  const handleExportExcel = () => {
    const data = filteredPayments.map((p, i) => {
      const student = students.find(s => s.id === p.studentId);
      return {
        'Nº': i + 1,
        'Aluno': student?.name || 'N/A',
        'Serviço': p.service,
        'Mês': p.month || 'N/A',
        'Valor (AKZ)': p.amount,
        'Data': p.date,
        'Recibo': p.receiptNumber,
        'Estado': p.status
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Pagamentos');
    XLSX.writeFile(workbook, 'Relatorio_Financeiro.xlsx');
  };

  const handleExportExpensesPDF = async () => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const insignia = await loadAngolaInsignia(schoolSettings?.logoBase64);
    
    let textStartY = 18;
    if (insignia) {
      doc.addImage(insignia, getImageFormat(insignia), pageWidth / 2 - 10, 8, 20, 20);
      textStartY = 34;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    const schoolLines = doc.splitTextToSize((schoolSettings?.nomeEscola || schoolName || 'INSTITUIÇÃO DE ENSINO').toUpperCase(), pageWidth - 36) as string[];
    schoolLines.forEach((line, idx) => {
      doc.text(line, pageWidth / 2, textStartY, { align: 'center' });
      if (idx < schoolLines.length - 1) textStartY += 5.5;
    });
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(12);
    doc.setTextColor(71, 85, 105);
    doc.text('Relatório de Despesas e Gastos', pageWidth / 2, textStartY + 7, { align: 'center' });
    const startY = textStartY + 14;
    
    const tableData = filteredExpenses.map((e, i) => [
      i + 1,
      e.description,
      e.category,
      e.date,
      e.receiptNumber || '-',
      `${e.amount.toLocaleString()} AKZ`
    ]);

    autoTable(doc, {
      startY: startY,
      head: [['Nº', 'Descrição', 'Categoria', 'Data', 'Recibo / Doc', 'Valor']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [185, 28, 28] },
      styles: { fontSize: 12 }
    });

    doc.save('Relatorio_Despesas.pdf');
  };

  const handleExportExpensesExcel = () => {
    const data = filteredExpenses.map((e, i) => ({
      'Nº': i + 1,
      'Descrição': e.description,
      'Categoria': e.category,
      'Valor (AKZ)': e.amount,
      'Data': e.date,
      'Recibo/Documento': e.receiptNumber || 'N/A'
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Despesas');
    XLSX.writeFile(workbook, 'Relatorio_Despesas.xlsx');
  };

  const totalRevenue = useMemo(() => filteredPayments.reduce((acc, p) => acc + p.amount, 0), [filteredPayments]);
  const totalExpenses = useMemo(() => filteredExpenses.reduce((acc, e) => acc + e.amount, 0), [filteredExpenses]);
  const netBalance = totalRevenue - totalExpenses;

  const categories = ['Salários', 'Material', 'Manutenção', 'Serviços', 'Alimentação', 'Outros'];

  return (
    <div className="space-y-8">
      <div className="hidden print:block text-center pb-4 border-b border-neutral-300 mb-4">
        <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-700">
          {schoolSettings?.republica || 'República de Angola'}
        </p>
        {schoolSettings?.direccaoMunicipal && (
          <p className="text-[10px] font-semibold uppercase text-neutral-600">{schoolSettings.direccaoMunicipal}</p>
        )}
        <p className="w-full text-center text-sm font-bold uppercase text-neutral-900 mt-0.5">
          {schoolSettings?.nomeEscola || schoolName || 'Instituição de Ensino'}
        </p>
        <h2 className="text-base font-bold text-neutral-900 mt-2">
          Relatório Financeiro — {activeSubTab === 'entradas' ? 'Receitas e Propinas' : activeSubTab === 'saidas' ? 'Despesas e Gastos' : activeSubTab === 'caixa' ? 'Caixa Geral' : 'Alunos em Atraso'}
        </h2>
      </div>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 no-print">
        <div>
          <h3 className="text-2xl font-black text-neutral-900 tracking-tight">Controlo Financeiro</h3>
          <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest mt-1">Gestão de propinas, pagamentos e gastos</p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
          {activeSubTab === 'entradas' ? (
            <>
              <select 
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="bg-white border border-neutral-200 text-neutral-600 px-4 py-3 rounded-2xl font-bold outline-none focus:border-emerald-500"
              >
                <option value="all">Todas as Classes</option>
                {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <button 
                onClick={() => window.print()}
                className="bg-white border border-neutral-200 text-neutral-600 px-6 py-3 rounded-2xl flex items-center justify-center gap-2 font-bold transition-all hover:bg-neutral-50 active:scale-95 no-print"
              >
                <Printer size={18} />
                Imprimir
              </button>
              <button 
                onClick={handleExportExcel}
                className="bg-white border border-neutral-200 text-neutral-600 px-6 py-3 rounded-2xl flex items-center justify-center gap-2 font-bold transition-all hover:bg-neutral-50 active:scale-95 no-print"
              >
                <FileSpreadsheet size={18} />
                Excel
              </button>
              <button 
                onClick={handleExportPDF}
                className="bg-white border border-neutral-200 text-neutral-600 px-6 py-3 rounded-2xl flex items-center justify-center gap-2 font-bold transition-all hover:bg-neutral-50 active:scale-95 no-print"
              >
                <FileDown size={18} />
                PDF
              </button>
              <div className="relative group no-print">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 group-focus-within:text-emerald-600 transition-colors" size={18} />
                <input 
                  type="text" 
                  placeholder="Pesquisar recibo..." 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-11 pr-4 py-3 bg-white border border-neutral-200 rounded-2xl text-sm w-full sm:w-64 outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all font-medium"
                />
              </div>
              {onAddPayment && (
                <button 
                  onClick={() => setIsPaying(true)}
                  className="bg-amber-600 hover:bg-amber-700 text-white px-6 py-3 rounded-2xl flex items-center justify-center gap-2 font-black transition-all shadow-lg shadow-amber-100 active:scale-95 no-print"
                  style={{ display: currentUser?.role === 'Professor' ? 'none' : 'flex' }}
                >
                  <DollarSign size={20} />
                  Efectuar Pagamento
                </button>
              )}
            </>
          ) : (
            <>
              <select 
                value={selectedExpenseCategory}
                onChange={(e) => setSelectedExpenseCategory(e.target.value)}
                className="bg-white border border-neutral-200 text-neutral-600 px-4 py-3 rounded-2xl font-bold outline-none focus:border-rose-500"
              >
                <option value="all">Todas as Categorias</option>
                {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
              </select>
              <button 
                onClick={() => window.print()}
                className="bg-white border border-neutral-200 text-neutral-600 px-6 py-3 rounded-2xl flex items-center justify-center gap-2 font-bold transition-all hover:bg-neutral-50 active:scale-95 no-print"
              >
                <Printer size={18} />
                Imprimir
              </button>
              <button 
                onClick={handleExportExpensesExcel}
                className="bg-white border border-neutral-200 text-neutral-600 px-6 py-3 rounded-2xl flex items-center justify-center gap-2 font-bold transition-all hover:bg-neutral-50 active:scale-95 no-print"
              >
                <FileSpreadsheet size={18} />
                Excel
              </button>
              <button 
                onClick={handleExportExpensesPDF}
                className="bg-white border border-neutral-200 text-neutral-600 px-6 py-3 rounded-2xl flex items-center justify-center gap-2 font-bold transition-all hover:bg-neutral-50 active:scale-95 no-print"
              >
                <FileDown size={18} />
                PDF
              </button>
              <div className="relative group no-print">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 group-focus-within:text-rose-600 transition-colors" size={18} />
                <input 
                  type="text" 
                  placeholder="Pesquisar gasto..." 
                  value={expenseSearchTerm}
                  onChange={(e) => setExpenseSearchTerm(e.target.value)}
                  className="pl-11 pr-4 py-3 bg-white border border-neutral-200 rounded-2xl text-sm w-full sm:w-64 outline-none focus:ring-4 focus:ring-rose-500/5 focus:border-rose-500 transition-all font-medium"
                />
              </div>
              {onAddExpense && (
                <button 
                  onClick={() => setIsAddingExpense(true)}
                  className="bg-rose-600 hover:bg-rose-700 text-white px-6 py-3 rounded-2xl flex items-center justify-center gap-2 font-black transition-all shadow-lg shadow-rose-100 active:scale-95 no-print"
                >
                  <Plus size={20} />
                  Registar Gasto / Saída
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex border-b border-neutral-200 no-print">
        <button
          onClick={() => setActiveSubTab('entradas')}
          className={cn(
            "px-6 py-3 border-b-2 font-black uppercase tracking-wider text-xs transition-all",
            activeSubTab === 'entradas' 
              ? "border-emerald-600 text-emerald-600 bg-emerald-50/30" 
              : "border-transparent text-neutral-400 hover:text-neutral-600"
          )}
        >
          Entradas / Receitas
        </button>
        <button
          onClick={() => setActiveSubTab('saidas')}
          className={cn(
            "px-6 py-3 border-b-2 font-black uppercase tracking-wider text-xs transition-all",
            activeSubTab === 'saidas' 
              ? "border-rose-600 text-rose-600 bg-rose-50/30" 
              : "border-transparent text-neutral-400 hover:text-neutral-600"
          )}
        >
          Saídas / Gastos
        </button>
        <button
          onClick={() => setActiveSubTab('caixa')}
          className={cn(
            "px-6 py-3 border-b-2 font-black uppercase tracking-wider text-xs transition-all",
            activeSubTab === 'caixa' 
              ? "border-blue-600 text-blue-600 bg-blue-50/30" 
              : "border-transparent text-neutral-400 hover:text-neutral-600"
          )}
        >
          Relatório de Caixa
        </button>
        <button
          onClick={() => setActiveSubTab('atrasos')}
          className={cn(
            "px-6 py-3 border-b-2 font-black uppercase tracking-wider text-xs transition-all",
            activeSubTab === 'atrasos' 
              ? "border-amber-600 text-amber-600 bg-amber-50/30" 
              : "border-transparent text-neutral-400 hover:text-neutral-600"
          )}
        >
          Alunos em Atraso
        </button>
      </div>

      {/* Overview Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          { label: 'Total Receitas (Entradas)', value: `${totalRevenue.toLocaleString()} AKZ`, icon: TrendingUp, color: 'text-emerald-600', bg: 'bg-emerald-50' },
          { label: 'Total Gastos (Saídas)', value: `${totalExpenses.toLocaleString()} AKZ`, icon: TrendingDown, color: 'text-rose-600', bg: 'bg-rose-50' },
          { 
            label: 'Saldo de Caixa', 
            value: `${netBalance.toLocaleString()} AKZ`, 
            icon: DollarSign, 
            color: netBalance >= 0 ? 'text-emerald-600' : 'text-rose-600', 
            bg: netBalance >= 0 ? 'bg-emerald-50' : 'bg-rose-50' 
          },
        ].map((stat, i) => (
          <div key={i} className="bg-white p-6 rounded-[32px] border border-neutral-200 shadow-sm">
            <div className="flex items-center gap-3 mb-4">
              <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", stat.bg, stat.color)}>
                <stat.icon size={20} />
              </div>
              <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">{stat.label}</span>
            </div>
            <h4 className="text-2xl font-black text-neutral-900 tracking-tight truncate">{stat.value}</h4>
          </div>
        ))}
      </div>

      {activeSubTab === 'entradas' && (
        <div className="bg-white rounded-[32px] border border-neutral-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[800px]">
              <thead>
                <tr className="bg-neutral-50/50 border-b border-neutral-100">
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest">Aluno</th>
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest">Serviço</th>
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest">Mês de Referência</th>
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest">Valor Pago</th>
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest">Data do Registo</th>
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-50">
                {paginatedPayments.map((payment) => {
                  const student = studentMap.get(payment.studentId);
                  const cls = student ? classMap.get(student.classId) : undefined;
                  return (
                    <tr key={payment.id} className="hover:bg-neutral-50/50 transition-colors group">
                      <td className="px-8 py-5">
                        <div className="flex flex-col">
                          <p className="font-bold text-neutral-900 tracking-tight">
                            {student?.name || 'N/A'}
                          </p>
                          <span className="text-[10px] font-bold text-neutral-400 uppercase">{cls?.name}</span>
                        </div>
                      </td>
                      <td className="px-8 py-5">
                        <span className="text-sm font-bold text-neutral-600">{payment.service}</span>
                      </td>
                      <td className="px-8 py-5">
                        {payment.month ? (
                          <span className="px-3 py-1 bg-neutral-100 rounded-xl text-[10px] font-black text-neutral-600 uppercase tracking-wider">
                            {payment.month}
                          </span>
                        ) : (
                          <span className="text-neutral-300 text-xs">-</span>
                        )}
                      </td>
                      <td className="px-8 py-5">
                        <span className="text-sm font-black text-emerald-600">
                          {payment.amount.toLocaleString()} AKZ
                        </span>
                      </td>
                      <td className="px-8 py-5">
                        <span className="text-sm font-bold text-neutral-500">{payment.date}</span>
                      </td>
                      <td className="px-8 py-5">
                        <div className="flex items-center justify-end gap-3">
                          <span className="text-[10px] font-bold text-neutral-400 font-mono bg-neutral-50 px-2 py-1 rounded-lg border border-neutral-100">
                            {payment.receiptNumber}
                          </span>
                          <button 
                            onClick={() => student && generateReceiptPDF(payment, student, cls)}
                            className="p-2 text-neutral-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors no-print"
                            title="Descarregar Recibo PDF"
                          >
                            <FileDown size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredPayments.length === 0 && (
                  <tr>
                    <td colSpan={6} className="text-center p-12 text-neutral-400 text-xs uppercase tracking-widest font-black">
                      Nenhum pagamento registado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {filteredPayments.length > pageSize && (
            <div className="px-8 py-4 border-t border-neutral-100 bg-neutral-50/50 flex flex-col sm:flex-row items-center justify-between gap-3">
              <span className="text-xs font-bold text-neutral-500">
                A mostrar {(paymentsPage - 1) * pageSize + 1}–{Math.min(paymentsPage * pageSize, filteredPayments.length)} de {filteredPayments.length} registos
              </span>
              <div className="flex items-center gap-2">
                <button type="button" disabled={paymentsPage <= 1} onClick={() => setPaymentsPage(p => Math.max(1, p - 1))} className="px-4 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-black text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer">Anterior</button>
                <span className="text-xs font-black text-neutral-700 px-2">Página {paymentsPage} de {paymentsTotalPages}</span>
                <button type="button" disabled={paymentsPage >= paymentsTotalPages} onClick={() => setPaymentsPage(p => Math.min(paymentsTotalPages, p + 1))} className="px-4 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-black text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer">Próxima</button>
              </div>
            </div>
          )}
        </div>
      )}
      {activeSubTab === 'saidas' && (
        <div className="bg-white rounded-[32px] border border-neutral-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[800px]">
              <thead>
                <tr className="bg-neutral-50/50 border-b border-neutral-100">
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest">Descrição</th>
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest">Categoria</th>
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest">Documento / Recibo</th>
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest">Data</th>
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest">Valor</th>
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest text-right no-print">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-50">
                {paginatedExpenses.map((expense) => (
                  <tr key={expense.id} className="hover:bg-neutral-50/50 transition-colors group">
                    <td className="px-8 py-5">
                      <span className="font-bold text-neutral-900 tracking-tight">{expense.description}</span>
                    </td>
                    <td className="px-8 py-5">
                      <span className="px-3 py-1 bg-rose-50 rounded-xl text-[10px] font-black text-rose-600 uppercase tracking-wider">
                        {expense.category}
                      </span>
                    </td>
                    <td className="px-8 py-5">
                      <span className="text-xs font-bold text-neutral-500 font-mono">
                        {expense.receiptNumber || <span className="text-neutral-300">-</span>}
                      </span>
                    </td>
                    <td className="px-8 py-5">
                      <span className="text-sm font-bold text-neutral-500">{expense.date}</span>
                    </td>
                    <td className="px-8 py-5">
                      <span className="text-sm font-black text-rose-600">
                        -{expense.amount.toLocaleString()} AKZ
                      </span>
                    </td>
                    <td className="px-8 py-5 no-print">
                      <div className="flex items-center justify-end gap-2">
                        <button 
                          onClick={() => setEditingExpense(expense)}
                          className="p-2 text-neutral-400 hover:text-neutral-600 hover:bg-neutral-50 rounded-xl transition-colors"
                          title="Editar"
                        >
                          <Pencil size={16} />
                        </button>
                        {onDeleteExpense && (
                          <button 
                            onClick={() => confirmAction(
                              'Eliminar Gasto',
                              `Tem a certeza que deseja eliminar o gasto "${expense.description}" no valor de ${expense.amount.toLocaleString()} AKZ?`,
                              () => onDeleteExpense(expense.id)
                            )}
                            className="p-2 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                            title="Eliminar"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredExpenses.length === 0 && (
                  <tr>
                    <td colSpan={6} className="text-center p-12 text-neutral-400 text-xs uppercase tracking-widest font-black">
                      Nenhum gasto ou saída registada.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {filteredExpenses.length > pageSize && (
            <div className="px-8 py-4 border-t border-neutral-100 bg-neutral-50/50 flex flex-col sm:flex-row items-center justify-between gap-3">
              <span className="text-xs font-bold text-neutral-500">
                A mostrar {(expensesPage - 1) * pageSize + 1}–{Math.min(expensesPage * pageSize, filteredExpenses.length)} de {filteredExpenses.length} registos
              </span>
              <div className="flex items-center gap-2">
                <button type="button" disabled={expensesPage <= 1} onClick={() => setExpensesPage(p => Math.max(1, p - 1))} className="px-4 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-black text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer">Anterior</button>
                <span className="text-xs font-black text-neutral-700 px-2">Página {expensesPage} de {expensesTotalPages}</span>
                <button type="button" disabled={expensesPage >= expensesTotalPages} onClick={() => setExpensesPage(p => Math.min(expensesTotalPages, p + 1))} className="px-4 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-black text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer">Próxima</button>
              </div>
            </div>
          )}
        </div>
      )}
      {activeSubTab === 'caixa' && (
        <div className="bg-white rounded-[32px] border border-neutral-200 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-neutral-100 flex justify-between items-center bg-blue-50/50">
            <div>
              <h3 className="text-xl font-black text-blue-900 tracking-tight">Relatório de Caixa Geral</h3>
              <p className="text-xs font-bold text-blue-700/60 uppercase tracking-widest mt-1">Transações ordenadas por data</p>
            </div>
            <button 
              onClick={() => window.print()}
              className="bg-white border border-neutral-200 text-neutral-600 px-4 py-2 rounded-xl flex items-center justify-center gap-2 font-bold transition-colors hover:bg-neutral-50 active:scale-95 no-print"
            >
              <Printer size={16} /> Imprimir
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[800px]">
              <thead>
                <tr className="bg-neutral-50/50 border-b border-neutral-100">
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest">Data</th>
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest">Tipo</th>
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest">Descrição</th>
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-50">
                {paginatedCaixa.map(tx => (
                  <tr key={tx.id} className="hover:bg-neutral-50/50 transition-colors">
                    <td className="px-8 py-5 text-sm font-bold text-neutral-500">{tx.date}</td>
                    <td className="px-8 py-5">
                      <span className={cn(
                        "px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest",
                        tx.type === 'entrada' ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                      )}>
                        {tx.type === 'entrada' ? 'Entrada' : 'Saída'}
                      </span>
                    </td>
                    <td className="px-8 py-5 font-bold text-neutral-900">{tx.desc}</td>
                    <td className={cn(
                      "px-8 py-5 text-right font-black",
                      tx.type === 'entrada' ? "text-emerald-600" : "text-rose-600"
                    )}>
                      {tx.type === 'entrada' ? '+' : ''}{tx.amount.toLocaleString()} AKZ
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {caixaTransactions.length > pageSize && (
            <div className="px-8 py-4 border-t border-neutral-100 bg-neutral-50/50 flex flex-col sm:flex-row items-center justify-between gap-3">
              <span className="text-xs font-bold text-neutral-500">
                A mostrar {(caixaPage - 1) * pageSize + 1}–{Math.min(caixaPage * pageSize, caixaTransactions.length)} de {caixaTransactions.length} movimentos
              </span>
              <div className="flex items-center gap-2">
                <button type="button" disabled={caixaPage <= 1} onClick={() => setCaixaPage(p => Math.max(1, p - 1))} className="px-4 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-black text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer">Anterior</button>
                <span className="text-xs font-black text-neutral-700 px-2">Página {caixaPage} de {caixaTotalPages}</span>
                <button type="button" disabled={caixaPage >= caixaTotalPages} onClick={() => setCaixaPage(p => Math.min(caixaTotalPages, p + 1))} className="px-4 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-black text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer">Próxima</button>
              </div>
            </div>
          )}
        </div>
      )}
      {activeSubTab === 'atrasos' && (
        <div className="bg-white rounded-[32px] border border-neutral-200 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-neutral-100 bg-amber-50/50 flex justify-between items-center">
            <div>
              <h3 className="text-xl font-black text-amber-900 tracking-tight">Controlo de Alunos em Atraso</h3>
              <p className="text-xs font-bold text-amber-700/60 uppercase tracking-widest mt-1">Alunos sem pagamento de propina no mês atual ({overdueStudents.length})</p>
            </div>
            <button 
              onClick={() => window.print()}
              className="bg-white border border-neutral-200 text-neutral-600 px-4 py-2 rounded-xl flex items-center justify-center gap-2 font-bold transition-colors hover:bg-neutral-50 active:scale-95 no-print"
            >
              <Printer size={16} /> Imprimir
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="bg-neutral-50/50 border-b border-neutral-100">
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest">Aluno</th>
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest">Classe</th>
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest">Encarregado</th>
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest">Telefone</th>
                  <th className="px-8 py-4 text-xs font-black text-neutral-400 uppercase tracking-widest">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-50">
                {paginatedOverdueStudents.map(student => {
                  const cls = classMap.get(student.classId);
                  return (
                    <tr key={student.id} className="hover:bg-neutral-50/50 transition-colors">
                      <td className="px-8 py-5 font-bold text-neutral-900">{student.name}</td>
                      <td className="px-8 py-5 text-sm font-bold text-neutral-500">{cls?.name || 'N/A'}</td>
                      <td className="px-8 py-5 text-sm font-bold text-neutral-500">{student.guardianName || 'N/A'}</td>
                      <td className="px-8 py-5 text-sm font-bold text-neutral-500">{student.guardianPhone || 'N/A'}</td>
                      <td className="px-8 py-5">
                        <span className="bg-rose-100 text-rose-700 px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-widest">Atrasado</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {overdueStudents.length > pageSize && (
            <div className="px-8 py-4 border-t border-neutral-100 bg-neutral-50/50 flex flex-col sm:flex-row items-center justify-between gap-3">
              <span className="text-xs font-bold text-neutral-500">
                A mostrar {(atrasosPage - 1) * pageSize + 1}–{Math.min(atrasosPage * pageSize, overdueStudents.length)} de {overdueStudents.length} alunos
              </span>
              <div className="flex items-center gap-2">
                <button type="button" disabled={atrasosPage <= 1} onClick={() => setAtrasosPage(p => Math.max(1, p - 1))} className="px-4 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-black text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer">Anterior</button>
                <span className="text-xs font-black text-neutral-700 px-2">Página {atrasosPage} de {atrasosTotalPages}</span>
                <button type="button" disabled={atrasosPage >= atrasosTotalPages} onClick={() => setAtrasosPage(p => Math.min(atrasosTotalPages, p + 1))} className="px-4 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-black text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer">Próxima</button>
              </div>
            </div>
          )}
        </div>
      )}

      {isPaying && onAddPayment && (
        <PaymentModal schoolName={schoolName} 
          students={students} 
          classes={classes} 
          onClose={() => setIsPaying(false)} 
          onAddPayment={onAddPayment} 
        />
      )}

      {(isAddingExpense || editingExpense) && (
        <ExpenseModal 
          expense={editingExpense}
          onClose={() => {
            setIsAddingExpense(false);
            setEditingExpense(null);
          }} 
          onAddExpense={onAddExpense} 
          onUpdateExpense={onUpdateExpense}
        />
      )}
    </div>
  );
}

function ExpenseModal({ expense, onClose, onAddExpense, onUpdateExpense }: {
  expense: Expense | null,
  onClose: () => void,
  onAddExpense: (e: Expense) => void,
  onUpdateExpense: (e: Expense) => void
}) {
  const isEditing = !!expense;
  const [description, setDescription] = useState(expense?.description || '');
  const [category, setCategory] = useState(expense?.category || 'Material');
  const [amount, setAmount] = useState(expense?.amount || 10000);
  const [date, setDate] = useState(expense?.date || new Date().toISOString().split('T')[0]);
  const [receiptNumber, setReceiptNumber] = useState(expense?.receiptNumber || '');

  const categories = ['Salários', 'Material', 'Manutenção', 'Serviços', 'Alimentação', 'Outros'];

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-50 flex items-center justify-center p-2 sm:p-4">
      <motion.div 
        initial={{ scale: 0.95, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        className="bg-white rounded-[24px] sm:rounded-[32px] w-full max-w-md shadow-2xl overflow-hidden border border-white/20 max-h-[95vh] flex flex-col"
      >
        <div className="p-6 sm:p-10 border-b border-neutral-100 flex items-center justify-between shrink-0 bg-neutral-50/50">
          <div>
            <h3 className="text-xl sm:text-2xl font-black text-neutral-900 tracking-tight">
              {isEditing ? 'Editar Despesa' : 'Registar Gasto / Saída'}
            </h3>
            <p className="text-[10px] sm:text-xs font-bold text-neutral-400 uppercase tracking-widest mt-1">
              {isEditing ? 'Actualizar dados do gasto' : 'Registo de saídas e despesas da escola'}
            </p>
          </div>
          <button onClick={onClose} className="text-neutral-400 hover:text-neutral-900 p-2 sm:p-3 hover:bg-white rounded-2xl transition-all shadow-sm border border-transparent hover:border-neutral-100">
            <X size={24} />
          </button>
        </div>
        <form className="p-6 sm:p-10 space-y-6 sm:space-y-8 overflow-y-auto flex-1" onSubmit={(e) => {
          e.preventDefault();
          const newExpense: Expense = {
            id: expense?.id || Math.random().toString(36).substr(2, 9),
            description,
            category,
            amount: Number(amount),
            date,
            receiptNumber: receiptNumber || undefined
          };
          if (isEditing) {
            onUpdateExpense(newExpense);
          } else {
            onAddExpense(newExpense);
          }
          onClose();
        }}>
          <div className="space-y-6">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Descrição</label>
              <input 
                required 
                type="text" 
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex: Compra de Resmas de Papel A4" 
                className="w-full p-4 bg-neutral-50 border border-neutral-200 rounded-2xl outline-none focus:ring-4 focus:ring-rose-500/5 focus:border-rose-500 transition-all font-medium text-sm" 
              />
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Categoria</label>
              <select 
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full p-4 bg-neutral-50 border border-neutral-200 rounded-2xl outline-none focus:ring-4 focus:ring-rose-500/5 focus:border-rose-500 transition-all font-bold"
              >
                {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Valor (AKZ)</label>
              <input 
                required 
                type="number" 
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full p-4 bg-neutral-50 border border-neutral-200 rounded-2xl outline-none focus:ring-4 focus:ring-rose-500/5 focus:border-rose-500 transition-all font-black text-rose-600" 
              />
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Data</label>
              <input 
                required 
                type="date" 
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full p-4 bg-neutral-50 border border-neutral-200 rounded-2xl outline-none focus:ring-4 focus:ring-rose-500/5 focus:border-rose-500 transition-all font-medium" 
              />
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Nº Recibo / Documento (Opcional)</label>
              <input 
                type="text" 
                value={receiptNumber}
                onChange={(e) => setReceiptNumber(e.target.value)}
                placeholder="Ex: FT-2026/001" 
                className="w-full p-4 bg-neutral-50 border border-neutral-200 rounded-2xl outline-none focus:ring-4 focus:ring-rose-500/5 focus:border-rose-500 transition-all font-medium text-sm" 
              />
            </div>
          </div>
          <div className="flex flex-col sm:flex-row justify-end gap-4 pt-6 sm:pt-10 border-t border-neutral-100">
            <button type="button" onClick={onClose} className="px-8 py-4 text-neutral-500 font-bold hover:text-neutral-900 transition-colors order-2 sm:order-1">Cancelar</button>
            <button type="submit" className="bg-rose-600 text-white px-10 py-4 rounded-2xl font-black shadow-xl shadow-rose-100 active:scale-95 transition-all hover:bg-rose-700 order-1 sm:order-2">
              {isEditing ? 'Guardar Alterações' : 'Confirmar Gasto'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

function TeachersView({ teachers, classes, onAddTeacher, onUpdateTeacher, onDeleteTeacher, schoolSettings, showToast }: { 
  teachers: Teacher[],
  classes: Class[],
  onAddTeacher?: (t: Teacher) => void,
  onUpdateTeacher?: (t: Teacher) => void,
  onDeleteTeacher?: (id: string) => void,
  schoolSettings?: SchoolSettings,
  showToast: (m: string, t?: any) => void
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);

  const filteredTeachers = teachers.filter(t => 
    t.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    t.specialization.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleExportExcel = () => {
    const data = filteredTeachers.map((t, i) => ({
      'Nº': i + 1,
      'Nome Completo': t.name,
      'Especialização': t.specialization,
      'Telefone': t.phone
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Professores');
    XLSX.writeFile(workbook, 'Lista_Professores.xlsx');
  };

  return (
    <div className="space-y-8">
      <div className="hidden print:block text-center pb-4 border-b border-neutral-300 mb-4">
        <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-700">
          {schoolSettings?.republica || 'República de Angola'}
        </p>
        {schoolSettings?.direccaoMunicipal && (
          <p className="text-[10px] font-semibold uppercase text-neutral-600">{schoolSettings.direccaoMunicipal}</p>
        )}
        <p className="w-full text-center text-sm font-bold uppercase text-neutral-900 mt-0.5">
          {schoolSettings?.nomeEscola || 'Instituição de Ensino'}
        </p>
        <h2 className="text-base font-bold text-neutral-900 mt-2">Corpo Docente — Lista de Professores</h2>
      </div>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 no-print">
        <div>
          <h3 className="text-2xl font-black text-neutral-900 tracking-tight">Corpo Docente</h3>
          <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest mt-1">Gestão de professores e especialidades</p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
          <div className="relative group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 group-focus-within:text-emerald-600 transition-colors" size={18} />
            <input 
              type="text" 
              placeholder="Pesquisar professor..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-11 pr-4 py-3 bg-white border border-neutral-200 rounded-2xl text-sm w-full sm:w-64 outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all font-medium"
            />
          </div>
          <button 
            onClick={() => window.print()}
            className="bg-white border border-neutral-200 text-neutral-600 px-6 py-3 rounded-2xl flex items-center justify-center gap-2 font-bold transition-all hover:bg-neutral-50 active:scale-95"
          >
            <Printer size={18} />
            Imprimir
          </button>
          <button 
            onClick={handleExportExcel}
            className="bg-white border border-neutral-200 text-neutral-600 px-6 py-3 rounded-2xl flex items-center justify-center gap-2 font-bold transition-all hover:bg-neutral-50 active:scale-95"
          >
            <FileSpreadsheet size={18} />
            Excel
          </button>
          {onAddTeacher && (
            <button 
              onClick={() => setIsAdding(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-2xl flex items-center justify-center gap-2 font-black transition-all shadow-lg shadow-emerald-100 active:scale-95"
            >
              <Plus size={20} />
              Novo Professor
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
      {filteredTeachers.map((teacher) => (
        <div key={teacher.id} className="bg-white p-6 sm:p-8 rounded-[32px] border border-neutral-200 shadow-sm hover:shadow-xl transition-all duration-500 group relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-50 rounded-bl-[100px] -mr-16 -mt-16 transition-all group-hover:w-40 group-hover:h-40 duration-500" />
          
          <div className="relative flex items-center gap-4 sm:gap-6">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-[20px] sm:rounded-[24px] bg-neutral-100 overflow-hidden shrink-0 shadow-inner border-4 border-white">
              <img 
                src={`https://picsum.photos/seed/${teacher.id}/200/200`} 
                alt={teacher.name} 
                className="w-full h-full object-cover transition-transform group-hover:scale-110 duration-500"
                referrerPolicy="no-referrer" 
              />
            </div>
            <div>
              <h4 className="font-black text-lg sm:text-xl text-neutral-900 tracking-tight leading-tight">{teacher.name}</h4>
              <p className="text-[10px] sm:text-xs font-black text-emerald-600 uppercase tracking-widest mt-1">{teacher.specialization}</p>
              <div className="flex items-center gap-2 mt-3 text-neutral-400">
                <Phone size={14} />
                <span className="text-xs font-bold">{teacher.phone}</span>
              </div>
            </div>
          </div>
          
          <div className="mt-8 pt-6 border-t border-neutral-50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Disponível</span>
            </div>
            <div className="flex items-center gap-2">
              <button 
                onClick={() => {
                  const link = `${window.location.origin}${window.location.pathname}?portal=teacher&token=${teacher.portalToken}`;
                  navigator.clipboard.writeText(link);
                  showToast('Link do portal copiado para a área de transferência');
                }}
                className="p-2 text-neutral-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all"
                title="Copiar Link do Portal"
              >
                <LinkIcon size={16} />
              </button>
              <button 
                onClick={() => setEditingTeacher(teacher)}
                className="p-2 text-neutral-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition-all"
              >
                <Pencil size={16} />
              </button>
              {onDeleteTeacher && (
                <button 
                  onClick={() => onDeleteTeacher(teacher.id)}
                  className="p-2 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all"
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          </div>
        </div>
      ))}
      </div>

      {(isAdding || editingTeacher) && (
        <TeacherModal 
          teacher={editingTeacher}
          classes={classes}
          onClose={() => { setIsAdding(false); setEditingTeacher(null); }}
          onSave={(t) => {
            if (editingTeacher) onUpdateTeacher(t);
            else onAddTeacher(t);
            setIsAdding(false);
            setEditingTeacher(null);
          }}
        />
      )}
    </div>
  );
}

function TeacherModal({ teacher, classes, onClose, onSave }: { 
  teacher: Teacher | null, 
  classes: Class[],
  onClose: () => void, 
  onSave: (t: Teacher) => void 
}) {
  const [formData, setFormData] = useState<Partial<Teacher>>(
    teacher ? { 
      ...teacher, 
      portalToken: teacher.portalToken || (Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15))
    } : { 
      name: '', 
      specialization: '', 
      phone: '', 
      assignments: [], 
      portalToken: Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
    }
  );

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-[60] flex items-center justify-center p-4">
      <motion.div 
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-white rounded-[32px] w-full max-w-md shadow-2xl overflow-hidden border border-white/20"
      >
        <div className="p-6 sm:p-8 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/50">
          <div>
            <h3 className="text-2xl font-black text-neutral-900 tracking-tight">{teacher ? 'Editar Professor' : 'Novo Professor'}</h3>
            <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest mt-1">Preencha os dados do docente</p>
          </div>
          <button onClick={onClose} className="text-neutral-400 hover:text-neutral-900 p-3 hover:bg-white rounded-2xl transition-all shadow-sm border border-transparent hover:border-neutral-100">
            <X size={24} />
          </button>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Nome Completo</label>
            <input 
              type="text" 
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-4 py-3 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
              placeholder="Ex: João Silva"
            />
          </div>
          <div className="space-y-2">
            <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Especialização</label>
            <input 
              type="text" 
              value={formData.specialization}
              onChange={(e) => setFormData({ ...formData, specialization: e.target.value })}
              className="w-full px-4 py-3 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
              placeholder="Ex: Matemática, Física"
            />
          </div>
          <div className="space-y-2">
            <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Telefone</label>
            <input 
              type="text" 
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              className="w-full px-4 py-3 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
              placeholder="Ex: 923 000 000"
            />
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between ml-1">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Atribuições (Turmas e Disciplinas)</label>
              <button 
                type="button"
                onClick={() => {
                  const newAssignments = [...(formData.assignments || []), { classId: '', subject: '' }];
                  setFormData({ ...formData, assignments: newAssignments });
                }}
                className="text-emerald-600 hover:text-emerald-700 text-[10px] font-black uppercase tracking-widest flex items-center gap-1"
              >
                <Plus size={12} />
                Adicionar
              </button>
            </div>
            
            <div className="space-y-3 max-h-48 overflow-y-auto pr-2 custom-scrollbar">
              {formData.assignments?.map((assignment, idx) => (
                <div key={idx} className="flex gap-2 items-start bg-neutral-50 p-3 rounded-2xl border border-neutral-100">
                  <div className="flex-1 space-y-2">
                    <select 
                      value={assignment.classId}
                      onChange={(e) => {
                        const newAssignments = [...(formData.assignments || [])];
                        newAssignments[idx].classId = e.target.value;
                        setFormData({ ...formData, assignments: newAssignments });
                      }}
                      className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500 transition-all"
                    >
                      <option value="">Seleccionar Turma</option>
                      {classes.map(c => <option key={c.id} value={c.id}>{c.name} ({c.level})</option>)}
                    </select>
                    <input 
                      type="text" 
                      value={assignment.subject}
                      onChange={(e) => {
                        const newAssignments = [...(formData.assignments || [])];
                        newAssignments[idx].subject = e.target.value;
                        setFormData({ ...formData, assignments: newAssignments });
                      }}
                      className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500 transition-all"
                      placeholder="Disciplina (Ex: Matemática)"
                    />
                  </div>
                  <button 
                    type="button"
                    onClick={() => {
                      const newAssignments = formData.assignments?.filter((_, i) => i !== idx);
                      setFormData({ ...formData, assignments: newAssignments });
                    }}
                    className="p-2 text-rose-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              {(!formData.assignments || formData.assignments.length === 0) && (
                <p className="text-[10px] text-center text-neutral-400 font-bold py-4">Nenhuma turma atribuída</p>
              )}
            </div>
          </div>

          <button 
            onClick={() => onSave({ ...formData, id: teacher?.id || Date.now().toString() } as Teacher)}
            className="w-full bg-emerald-600 text-white py-4 rounded-2xl font-black shadow-lg shadow-emerald-100 hover:bg-emerald-700 transition-all active:scale-95 mt-4"
          >
            {teacher ? 'Guardar Alterações' : 'Registar Professor'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

function BackupView({ 
  onImport, 
  onExport 
}: { 
  onImport: (data: string) => void, 
  onExport: () => void 
}) {
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const content = event.target?.result as string;
        onImport(content);
      };
      reader.readAsText(file);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Export Card */}
        <div className="bg-white p-6 sm:p-8 rounded-[40px] border border-neutral-200 shadow-sm hover:shadow-xl transition-all group">
          <div className="w-16 h-16 bg-emerald-50 rounded-3xl flex items-center justify-center text-emerald-600 mb-6 group-hover:scale-110 transition-transform">
            <Download size={32} />
          </div>
          <h3 className="text-2xl font-black text-neutral-900 tracking-tight mb-2">Exportar Dados</h3>
          <p className="text-neutral-500 font-bold text-sm mb-8 leading-relaxed">
            Crie uma cópia de segurança de todos os dados do sistema (alunos, notas, pagamentos, etc) num ficheiro JSON.
          </p>
          <button 
            onClick={onExport}
            className="w-full py-4 bg-emerald-600 text-white rounded-2xl font-black flex items-center justify-center gap-3 hover:bg-emerald-700 transition-all active:scale-95 shadow-lg shadow-emerald-100"
          >
            <Download size={20} />
            Descarregar Backup
          </button>
        </div>

        {/* Import Card */}
        <div className="bg-white p-6 sm:p-8 rounded-[40px] border border-neutral-200 shadow-sm hover:shadow-xl transition-all group">
          <div className="w-16 h-16 bg-blue-50 rounded-3xl flex items-center justify-center text-blue-600 mb-6 group-hover:scale-110 transition-transform">
            <Upload size={32} />
          </div>
          <h3 className="text-2xl font-black text-neutral-900 tracking-tight mb-2">Importar Dados</h3>
          <p className="text-neutral-500 font-bold text-sm mb-8 leading-relaxed">
            Restaure o sistema a partir de um ficheiro de backup anteriormente exportado. <span className="text-rose-500 font-black">Atenção: Isto irá substituir todos os dados actuais!</span>
          </p>
          <input 
            type="file" 
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".json"
            className="hidden"
          />
          <button 
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-4 bg-neutral-900 text-white rounded-2xl font-black flex items-center justify-center gap-3 hover:bg-neutral-800 transition-all active:scale-95 shadow-lg shadow-neutral-200"
          >
            <Upload size={20} />
            Carregar Ficheiro
          </button>
        </div>
      </div>

      <div className="bg-amber-50 border border-amber-100 p-6 rounded-[32px] flex gap-4 items-start">
        <div className="p-2 bg-amber-100 text-amber-600 rounded-xl">
          <AlertCircle size={20} />
        </div>
        <div>
          <h4 className="text-amber-900 font-black text-sm uppercase tracking-wider mb-1">Recomendações de Segurança</h4>
          <p className="text-amber-700 text-xs font-bold leading-relaxed">
            Recomendamos que realize cópias de segurança semanalmente e as guarde num local seguro (disco externo ou cloud). 
            O ficheiro de backup contém informações sensíveis de alunos e professores.
          </p>
        </div>
      </div>
    </div>
  );
}

function AuditView({ 
  logs, 
  onClearLogs 
}: { 
  logs: AuditLog[], 
  onClearLogs: () => void 
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('Todos');
  const [actionFilter, setActionFilter] = useState('Todos');

  const filteredLogs = logs.filter(log => {
    const matchesSearch = 
      log.userName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.userEmail.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.action.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (log.details || '').toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesRole = roleFilter === 'Todos' || log.userRole === roleFilter;
    const matchesAction = actionFilter === 'Todos' || 
      (actionFilter === 'Login/Logout' && (log.action === 'Login' || log.action === 'Logout')) ||
      (actionFilter === 'Acesso' && log.action === 'Acesso ao Sistema') ||
      (actionFilter === 'Criação' && log.action.startsWith('Criar')) ||
      (actionFilter === 'Actualização' && log.action.startsWith('Actualizar')) ||
      (actionFilter === 'Eliminação' && log.action.startsWith('Eliminar'));

    return matchesSearch && matchesRole && matchesAction;
  });

  const uniqueUsers = Array.from(new Set(logs.map(l => l.userEmail))).length;

  return (
    <div className="space-y-6 sm:space-y-8 max-w-6xl mx-auto">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black text-neutral-900 tracking-tight">Auditoria de Acesso</h2>
          <p className="text-neutral-500 font-bold text-sm text-neutral-500">Monitorização de acessos e actividades em tempo real</p>
        </div>
        {logs.length > 0 && (
          <button
            onClick={onClearLogs}
            className="px-5 py-2.5 bg-rose-50 border border-rose-200 text-rose-600 rounded-2xl font-black text-xs hover:bg-rose-100 transition-all active:scale-95 flex items-center gap-2 self-start sm:self-center"
          >
            <Trash2 size={14} />
            Limpar Histórico
          </button>
        )}
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-[32px] border border-neutral-200 shadow-sm flex items-center gap-5">
          <div className="w-12 h-12 bg-neutral-100 rounded-2xl flex items-center justify-center text-neutral-600">
            <Clock size={20} />
          </div>
          <div>
            <span className="text-[10px] font-black text-neutral-400 uppercase tracking-wider block mb-0.5">Total de Registos</span>
            <span className="text-2xl font-black text-neutral-900 leading-none">{logs.length}</span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-[32px] border border-neutral-200 shadow-sm flex items-center gap-5">
          <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center text-emerald-600">
            <Users size={20} />
          </div>
          <div>
            <span className="text-[10px] font-black text-neutral-400 uppercase tracking-wider block mb-0.5">Utilizadores Únicos</span>
            <span className="text-2xl font-black text-neutral-900 leading-none">{uniqueUsers}</span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-[32px] border border-neutral-200 shadow-sm flex items-center gap-5">
          <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600">
            <Activity size={20} />
          </div>
          <div>
            <span className="text-[10px] font-black text-neutral-400 uppercase tracking-wider block mb-0.5">Última Actividade</span>
            <span className="text-xs font-black text-neutral-900 truncate max-w-[200px] block">
              {logs[0] ? `${logs[0].userName} (${logs[0].action})` : 'Sem registos'}
            </span>
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-white p-6 rounded-[32px] border border-neutral-200 shadow-sm space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" size={16} />
            <input
              type="text"
              placeholder="Pesquisar por utilizador, acção..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-neutral-400 transition-all"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-black text-neutral-400 uppercase tracking-wider whitespace-nowrap">Grupo:</span>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="w-full p-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none"
            >
              <option value="Todos">Todos os Grupos</option>
              <option value="Super-Administrador">Super-Administrador</option>
              <option value="Administrador">Administrador</option>
              <option value="Secretário">Secretário</option>
              <option value="Financeiro">Financeiro</option>
              <option value="Professor">Professor</option>
              <option value="Aluno">Aluno</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-black text-neutral-400 uppercase tracking-wider whitespace-nowrap">Acção:</span>
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="w-full p-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none"
            >
              <option value="Todos">Todas as Acções</option>
              <option value="Login/Logout">Login / Logout</option>
              <option value="Acesso">Acesso ao Sistema</option>
              <option value="Criação">Criação (Criar...)</option>
              <option value="Actualização">Actualização (Actualizar...)</option>
              <option value="Eliminação">Eliminação (Eliminar...)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-[40px] border border-neutral-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-neutral-100 bg-neutral-50/50">
                <th className="p-4 sm:p-5 text-[10px] font-black text-neutral-400 uppercase tracking-widest pl-6">Data e Hora</th>
                <th className="p-4 sm:p-5 text-[10px] font-black text-neutral-400 uppercase tracking-widest">Utilizador</th>
                <th className="p-4 sm:p-5 text-[10px] font-black text-neutral-400 uppercase tracking-widest">Função</th>
                <th className="p-4 sm:p-5 text-[10px] font-black text-neutral-400 uppercase tracking-widest">Acção</th>
                <th className="p-4 sm:p-5 text-[10px] font-black text-neutral-400 uppercase tracking-widest pr-6">Detalhes</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-neutral-400 font-bold text-sm">
                    Nenhum registo de auditoria encontrado.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  let badgeColor = "bg-neutral-100 text-neutral-600";
                  if (log.action === "Login" || log.action === "Acesso ao Sistema") {
                    badgeColor = "bg-emerald-50 text-emerald-600 border border-emerald-100";
                  } else if (log.action === "Logout") {
                    badgeColor = "bg-neutral-100 text-neutral-600 border border-neutral-200";
                  } else if (log.action.startsWith("Criar")) {
                    badgeColor = "bg-blue-50 text-blue-600 border border-blue-100";
                  } else if (log.action.startsWith("Actualizar")) {
                    badgeColor = "bg-amber-50 text-amber-600 border border-amber-100";
                  } else if (log.action.startsWith("Eliminar")) {
                    badgeColor = "bg-rose-50 text-rose-600 border border-rose-100";
                  }

                  let roleBadgeColor = "bg-neutral-100 text-neutral-600";
                  if (log.userRole === "Super-Administrador") {
                    roleBadgeColor = "bg-purple-100 text-purple-700 font-black";
                  } else if (log.userRole === "Administrador") {
                    roleBadgeColor = "bg-blue-100 text-blue-700 font-black";
                  } else if (log.userRole === "Secretário") {
                    roleBadgeColor = "bg-teal-100 text-teal-700 font-black";
                  } else if (log.userRole === "Financeiro") {
                    roleBadgeColor = "bg-emerald-100 text-emerald-700 font-black";
                  } else if (log.userRole === "Professor") {
                    roleBadgeColor = "bg-amber-100 text-amber-700 font-black";
                  }

                  return (
                    <tr key={log.id} className="border-b border-neutral-100 hover:bg-neutral-50/50 transition-colors">
                      <td className="p-4 sm:p-5 text-xs font-mono text-neutral-500 font-bold pl-6">{log.timestamp}</td>
                      <td className="p-4 sm:p-5 text-xs font-black text-neutral-900">
                        <div>
                          <div className="leading-tight">{log.userName}</div>
                          <div className="text-[10px] font-normal text-neutral-400 mt-0.5">{log.userEmail}</div>
                        </div>
                      </td>
                      <td className="p-4 sm:p-5 text-xs">
                        <span className={cn("px-2.5 py-1 rounded-full text-[10px]", roleBadgeColor)}>
                          {log.userRole}
                        </span>
                      </td>
                      <td className="p-4 sm:p-5 text-xs">
                        <span className={cn("px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider", badgeColor)}>
                          {log.action}
                        </span>
                      </td>
                      <td className="p-4 sm:p-5 text-xs font-bold text-neutral-500 max-w-xs truncate pr-6" title={log.details}>
                        {log.details || 'N/A'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function UsersView({ users, onAddUser, onUpdateUser, onDeleteUser, showToast, currentUser, schools, classes, students, teachers }: { 
  users: SystemUser[], 
  onAddUser?: (u: SystemUser) => void, 
  onUpdateUser?: (u: SystemUser) => void, 
  onDeleteUser?: (id: string) => void,
  showToast: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void,
  currentUser: any,
  schoolName?: string,
  schools: School[],
  classes: Class[],
  students: Student[],
  teachers?: Teacher[]
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [editingUser, setEditingUser] = useState<SystemUser | null>(null);

  const filteredUsers = users.filter(u => 
    u.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.role.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-8">
      <div className="bg-white p-6 rounded-[32px] border border-neutral-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={20} />
          <input 
            type="text" 
            placeholder="Pesquisar utilizador..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3.5 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
          />
        </div>
        {onAddUser && (
          <button 
            onClick={() => setIsAdding(true)}
            className="bg-neutral-900 text-white px-8 py-3.5 rounded-2xl font-black flex items-center justify-center gap-3 hover:bg-neutral-800 transition-all active:scale-95 shadow-xl shadow-neutral-200"
          >
            <UserPlus size={20} />
            Novo Utilizador
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredUsers.map(user => {
          const teacherAssignments = user.assignments || [];
          const assignedClassIds = user.assignedClassIds || [];

          return (
            <div key={user.id} className="bg-white p-6 rounded-[32px] border border-neutral-200 shadow-sm hover:shadow-md transition-all group flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between mb-4">
                  <div className="w-12 h-12 bg-neutral-100 rounded-2xl flex items-center justify-center text-neutral-400 group-hover:bg-emerald-50 group-hover:text-emerald-600 transition-colors">
                    <UserCog size={24} />
                  </div>
                  <span className={cn(
                    "text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full",
                    user.status === 'Activo' ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"
                  )}>
                    {user.status}
                  </span>
                </div>
                
                <div className="space-y-1 mb-4">
                  <h4 className="text-lg font-black text-neutral-900 tracking-tight">{user.name}</h4>
                  <p className="text-xs font-bold text-neutral-400 flex items-center gap-2">
                    <Mail size={12} />
                    {user.email}
                  </p>
                </div>

                {user.role === 'Professor' && (
                  <div className="mb-4 pt-3 border-t border-neutral-100 space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider">
                      <span className="text-neutral-400 flex items-center gap-1.5">
                        <BookOpen size={12} className="text-emerald-600" />
                        Turmas & Disciplinas
                      </span>
                      <span className="bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full font-bold">
                        {assignedClassIds.length} {assignedClassIds.length === 1 ? 'turma' : 'turmas'}
                      </span>
                    </div>

                    {assignedClassIds.length === 0 ? (
                      <p className="text-xs text-neutral-400 italic bg-neutral-50 p-2.5 rounded-xl border border-neutral-100">
                        Nenhuma turma atribuída a este professor
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                        {assignedClassIds.map(cid => {
                          const cls = classes.find(c => c.id === cid);
                          const isSec = isSecondaryLevel(cls?.level);
                          const classAssignments = teacherAssignments.filter(a => a.classId === cid);
                          const subjectsList = classAssignments.length > 0 
                            ? classAssignments.map(a => a.subject)
                            : (user.assignedSubjects || []);

                          return (
                            <div key={cid} className="p-2.5 bg-neutral-50 rounded-2xl border border-neutral-100 space-y-1.5">
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="text-xs font-black text-neutral-900 truncate">
                                  {cls?.name || 'Turma não encontrada'}
                                </span>
                                <span className={cn(
                                  "text-[9px] font-black px-2 py-0.5 rounded-full shrink-0",
                                  isSec ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"
                                )}>
                                  {isSec ? '7ª-12ª Classe' : '1ª-6ª Classe'}
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {subjectsList.length > 0 ? (
                                  subjectsList.map((s, idx) => (
                                    <span key={idx} className="bg-white border border-neutral-200 text-neutral-800 text-[10px] font-bold px-2 py-0.5 rounded-lg shadow-2xs">
                                      {s}
                                    </span>
                                  ))
                                ) : (
                                  <span className={cn(
                                    "text-[10px] font-bold px-2 py-0.5 rounded-lg",
                                    isSec ? "bg-rose-50 text-rose-600 border border-rose-200" : "bg-neutral-100 text-neutral-500"
                                  )}>
                                    {isSec ? '⚠️ Nenhuma disciplina atribuída' : 'Todas as disciplinas (Monodocência)'}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-neutral-50 mt-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 bg-neutral-50 rounded-lg flex items-center justify-center text-neutral-400">
                    <Lock size={14} />
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Cargo</p>
                    <p className="text-xs font-bold text-neutral-900">{user.role}</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  {(currentUser.role === 'Super-Administrador' || (currentUser.role === 'Administrador' && user.role !== 'Super-Administrador')) && (
                    <button 
                      onClick={() => setEditingUser(user)}
                      className="p-2 text-neutral-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition-all"
                      title="Editar utilizador"
                    >
                      <Pencil size={16} />
                    </button>
                  )}
                  {(currentUser.role === 'Super-Administrador' || (currentUser.role === 'Administrador' && user.role !== 'Super-Administrador')) && (
                    <button 
                      onClick={() => onDeleteUser && onDeleteUser(user.id)}
                      className="p-2 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all"
                      title="Eliminar utilizador"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {(isAdding || editingUser) && (
        <UserModal 
          user={editingUser}
          currentUser={currentUser}
          schools={schools}
          classes={classes}
          students={students}
          teachers={teachers}
          onClose={() => { setIsAdding(false); setEditingUser(null); }}
          onSave={(u) => {
            if (editingUser) onUpdateUser && onUpdateUser(u);
            else onAddUser && onAddUser(u);
            setIsAdding(false);
            setEditingUser(null);
          }}
        />
      )}
    </div>
  );
}

function UserModal({ user, onClose, onSave, currentUser, schools, classes, students, teachers }: { 
  user: SystemUser | null, 
  onClose: () => void, 
  onSave: (u: SystemUser) => void,
  currentUser: any,
  schoolName?: string,
  schools: School[],
  classes: Class[],
  students: Student[],
  teachers?: Teacher[]
}) {
  const [formData, setFormData] = useState<Partial<SystemUser>>(
    user || { name: '', email: '', role: 'Professor', status: 'Activo', schoolId: currentUser?.schoolId || schools[0]?.id }
  );

  const [validationError, setValidationError] = useState<string | null>(null);
  const [classFilter, setClassFilter] = useState('');

  // Initial assigned class IDs
  const [assignedClassIds, setAssignedClassIds] = useState<string[]>(() => {
    if (user?.assignedClassIds && user.assignedClassIds.length > 0) {
      return user.assignedClassIds;
    }
    if (user && teachers) {
      const match = teachers.find(t => t.id === user.id || t.name.toLowerCase() === user.name.toLowerCase());
      if (match?.assignments && match.assignments.length > 0) {
        return Array.from(new Set(match.assignments.map(a => a.classId)));
      }
    }
    return [];
  });

  // Initial assignments [{ classId, subject }]
  const [assignments, setAssignments] = useState<TeacherAssignment[]>(() => {
    if (user?.assignments && user.assignments.length > 0) {
      return user.assignments;
    }
    if (user && teachers) {
      const match = teachers.find(t => t.id === user.id || t.name.toLowerCase() === user.name.toLowerCase());
      if (match?.assignments && match.assignments.length > 0) {
        return match.assignments;
      }
    }
    return [];
  });

  const [selectedClassId, setSelectedClassId] = useState<string>(() => {
    if (user?.role === 'Aluno') {
      if (user.assignedClassIds && user.assignedClassIds.length > 0) {
        return user.assignedClassIds[0];
      }
      if (user.studentId) {
        const s = students.find(x => x.id === user.studentId);
        if (s) return s.classId;
      }
    }
    return '';
  });

  const handleClassChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const classId = e.target.value;
    setSelectedClassId(classId);
    setFormData(prev => ({
      ...prev,
      assignedClassIds: classId ? [classId] : [],
      studentId: '',
      name: ''
    }));
  };

  const handleStudentChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const sId = e.target.value;
    const student = students.find(s => s.id === sId);
    if (student) {
      setFormData(prev => ({
        ...prev,
        studentId: sId,
        name: student.name
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        studentId: '',
        name: ''
      }));
    }
  };

  const handleToggleClass = (classId: string) => {
    setValidationError(null);
    setAssignedClassIds(prev => {
      if (prev.includes(classId)) {
        // Deselect class and remove its assignments
        setAssignments(curr => curr.filter(a => a.classId !== classId));
        return prev.filter(id => id !== classId);
      } else {
        return [...prev, classId];
      }
    });
  };

  const handleToggleSubject = (classId: string, subjectName: string) => {
    setValidationError(null);
    setAssignments(prev => {
      const exists = prev.some(a => a.classId === classId && a.subject === subjectName);
      if (exists) {
        return prev.filter(a => !(a.classId === classId && a.subject === subjectName));
      } else {
        return [...prev, { classId, subject: subjectName }];
      }
    });
  };

  const handleSelectAllSubjects = (classId: string) => {
    setValidationError(null);
    const cls = classes.find(c => c.id === classId);
    if (!cls) return;
    const subjects = getSubjectsForClass(cls);
    setAssignments(prev => {
      const otherClassAssignments = prev.filter(a => a.classId !== classId);
      const newForThisClass = subjects.map(s => ({ classId, subject: s }));
      return [...otherClassAssignments, ...newForThisClass];
    });
  };

  const handleClearSubjects = (classId: string) => {
    setValidationError(null);
    setAssignments(prev => prev.filter(a => a.classId !== classId));
  };

  const handleSave = () => {
    setValidationError(null);
    if (!formData.name?.trim()) {
      setValidationError('Por favor, introduza o nome completo do utilizador.');
      return;
    }
    if (!formData.email?.trim()) {
      setValidationError('Por favor, introduza o email / nome de utilizador.');
      return;
    }

    const targetSchoolId = formData.schoolId || currentUser?.schoolId || schools[0]?.id || 's1';
    const schoolClasses = classes.filter(c => c.schoolId === targetSchoolId);

    if (formData.role === 'Professor') {
      // Regra obrigatória: A partir da 7ª à 12ª Classe, toda turma atribuída deve ter pelo menos 1 disciplina atribuída
      const missingDisciplineClasses: Class[] = [];

      for (const cid of assignedClassIds) {
        const cls = schoolClasses.find(c => c.id === cid) || classes.find(c => c.id === cid);
        if (cls && isSecondaryLevel(cls.level)) {
          const classSubs = assignments.filter(a => a.classId === cid);
          if (classSubs.length === 0) {
            missingDisciplineClasses.push(cls);
          }
        }
      }

      if (missingDisciplineClasses.length > 0) {
        const names = missingDisciplineClasses.map(c => `"${c.name}"`).join(', ');
        setValidationError(
          `A partir da 7ª à 12ª Classe é obrigatório atribuir pelo menos uma disciplina a cada turma (regime de pluridocência). Selecione uma ou mais disciplinas para: ${names}.`
        );
        return;
      }
    }

    const uniqueSubjects = Array.from(new Set(assignments.map(a => a.subject)));

    const finalUser: SystemUser = {
      ...(formData as SystemUser),
      id: formData.id || Math.random().toString(36).substr(2, 9),
      schoolId: targetSchoolId,
      assignedClassIds: formData.role === 'Aluno' 
        ? (selectedClassId ? [selectedClassId] : [])
        : assignedClassIds,
      assignments: formData.role === 'Professor' ? assignments : undefined,
      assignedSubjects: formData.role === 'Professor' ? uniqueSubjects : undefined,
      specialization: formData.specialization || (uniqueSubjects.length > 0 ? uniqueSubjects.join(', ') : undefined)
    };

    onSave(finalUser);
  };

  const targetSchoolId = formData.schoolId || currentUser?.schoolId || schools[0]?.id;
  const availableClasses = classes.filter(c => !targetSchoolId || c.schoolId === targetSchoolId);
  const filteredAvailableClasses = availableClasses.filter(c => 
    c.name.toLowerCase().includes(classFilter.toLowerCase()) || 
    c.level.toLowerCase().includes(classFilter.toLowerCase()) ||
    (c.shift && c.shift.toLowerCase().includes(classFilter.toLowerCase()))
  );

  const isProfessor = formData.role === 'Professor';

  return (
    <div className="fixed inset-0 bg-neutral-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className={cn(
          "bg-white w-full rounded-[40px] shadow-2xl max-h-[92vh] overflow-y-auto flex flex-col",
          isProfessor ? "max-w-2xl" : "max-w-md"
        )}
      >
        <div className="p-6 sm:p-8 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/50 shrink-0">
          <div>
            <h3 className="text-2xl font-black text-neutral-900 tracking-tight">
              {user ? 'Editar Utilizador' : 'Novo Utilizador'}
            </h3>
            <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest mt-1">
              {isProfessor ? 'Cadastro Docente & Atribuição de Disciplinas (7ª-12ª Classe)' : 'Configure as credenciais de acesso'}
            </p>
          </div>
          <button onClick={onClose} className="p-3 hover:bg-white rounded-2xl transition-all text-neutral-400 hover:text-neutral-900 shadow-sm">
            <X size={24} />
          </button>
        </div>

        <div className="p-6 sm:p-8 space-y-6 flex-1 overflow-y-auto">
          {validationError && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3 text-rose-700 text-xs font-bold animate-shake">
              <AlertCircle size={20} className="shrink-0 text-rose-600 mt-0.5" />
              <div className="space-y-1">
                <p className="font-black">Validação Pedagógica Necessária:</p>
                <p className="font-medium text-rose-800 leading-relaxed">{validationError}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2 sm:col-span-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Nome Completo</label>
              <div className="relative">
                <UserRound className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-300" size={18} />
                <input 
                  type="text" 
                  value={formData.name || ''}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  disabled={formData.role === 'Aluno'}
                  className="w-full pl-12 pr-4 py-3.5 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all disabled:opacity-75 disabled:bg-neutral-100/50"
                  placeholder={formData.role === 'Aluno' ? "Selecione a turma e o aluno abaixo..." : "Ex: Manuel Gonçalves Afonso"}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Email / Utilizador</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-300" size={18} />
                <input 
                  type="email" 
                  value={formData.email || ''}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full pl-12 pr-4 py-3.5 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
                  placeholder="professor@escola.ao"
                />
              </div>
            </div>
            
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Palavra-passe</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-300" size={18} />
                <input 
                  type="password" 
                  value={formData.password || ''}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="w-full pl-12 pr-4 py-3.5 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
                  placeholder={user ? "Deixar em branco para manter" : "Palavra-passe de acesso"}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Cargo / Função</label>
              <select 
                value={formData.role}
                onChange={(e) => setFormData({ ...formData, role: e.target.value as any })}
                className="w-full p-3.5 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all appearance-none cursor-pointer"
              >
                {(currentUser?.role === 'Super-Administrador' || currentUser?.role === 'Administrador') && (
                  <>
                    <option value="Administrador">Administrador</option>
                    <option value="Secretário">Secretário</option>
                    <option value="Financeiro">Financeiro</option>
                  </>
                )}
                <option value="Professor">Professor (Docente)</option>
                <option value="Aluno">Aluno</option>
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Estado</label>
              <select 
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                className="w-full p-3.5 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all appearance-none cursor-pointer"
              >
                <option value="Activo">Activo</option>
                <option value="Inactivo">Inactivo</option>
              </select>
            </div>
          </div>

          {currentUser?.role === 'Super-Administrador' && (
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Escola Associada</label>
              <select 
                value={formData.schoolId || ''}
                onChange={(e) => setFormData({ ...formData, schoolId: e.target.value })}
                className="w-full p-3.5 bg-neutral-50 border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all appearance-none cursor-pointer"
              >
                {schools.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          )}

          {/* SESSÃO PEDAGÓGICA PARA PROFESSORES */}
          {isProfessor ? (
            <div className="space-y-4 pt-4 border-t border-neutral-100">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-emerald-50/70 p-4 rounded-3xl border border-emerald-100">
                <div className="space-y-1">
                  <h4 className="text-sm font-black text-emerald-950 flex items-center gap-2">
                    <BookOpen size={18} className="text-emerald-700" />
                    Atribuição de Turmas e Disciplinas (7ª à 12ª Classe)
                  </h4>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    No Ensino Secundário (<strong>7ª à 12ª Classe</strong>), é obrigatório atribuir as turmas e selecionar <strong>uma ou mais disciplinas</strong> específicas para cada turma.
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <span className="text-xs font-black bg-white px-3 py-1.5 rounded-xl border border-emerald-200 text-emerald-800 shadow-2xs">
                    {assignedClassIds.length} turma(s) • {assignments.length} atribuição(ões)
                  </span>
                </div>
              </div>

              {availableClasses.length > 5 && (
                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" size={16} />
                  <input 
                    type="text" 
                    placeholder="Filtrar turmas por nome, classe ou turno..."
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              )}

              <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                {filteredAvailableClasses.length === 0 ? (
                  <div className="p-8 text-center bg-neutral-50 rounded-2xl border border-dashed border-neutral-200">
                    <p className="text-xs font-bold text-neutral-400">Nenhuma turma encontrada nesta escola.</p>
                  </div>
                ) : (
                  filteredAvailableClasses.map(c => {
                    const isSelected = assignedClassIds.includes(c.id);
                    const isSec = isSecondaryLevel(c.level);
                    const classAssignments = assignments.filter(a => a.classId === c.id);
                    const classSubjects = getSubjectsForClass(c);
                    const hasMissingSubject = isSelected && isSec && classAssignments.length === 0;

                    return (
                      <div 
                        key={c.id} 
                        className={cn(
                          "rounded-2xl border p-4 transition-all space-y-3",
                          isSelected 
                            ? "bg-white border-emerald-300 shadow-sm ring-1 ring-emerald-500/20" 
                            : "bg-neutral-50/70 border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50"
                        )}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <label className="flex items-start gap-3 cursor-pointer flex-1">
                            <input 
                              type="checkbox" 
                              checked={isSelected}
                              onChange={() => handleToggleClass(c.id)}
                              className="mt-1 w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                            />
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-black text-neutral-900">{c.name}</span>
                                <span className={cn(
                                  "text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full",
                                  isSec ? "bg-amber-100 text-amber-900 border border-amber-200" : "bg-emerald-100 text-emerald-900 border border-emerald-200"
                                )}>
                                  {isSec ? '7ª-12ª Classe • Pluridocência' : '1ª-6ª Classe • Primário'}
                                </span>
                              </div>
                              <p className="text-xs font-semibold text-neutral-400 mt-0.5">
                                {c.level} • Turno: {c.shift} {c.course ? `• ${c.course}` : ''}
                              </p>
                            </div>
                          </label>

                          {isSelected && (
                            <span className={cn(
                              "text-xs font-bold px-2.5 py-1 rounded-xl shrink-0",
                              classAssignments.length > 0 
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200" 
                                : isSec 
                                  ? "bg-rose-50 text-rose-700 border border-rose-200" 
                                  : "bg-neutral-100 text-neutral-600"
                            )}>
                              {classAssignments.length} disciplina(s)
                            </span>
                          )}
                        </div>

                        {isSelected && (
                          <div className="pt-3 border-t border-neutral-100 space-y-2.5 pl-7">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400">
                                Disciplinas ({classSubjects.length}):
                              </span>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleSelectAllSubjects(c.id)}
                                  className="text-[10px] font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-lg transition-colors"
                                >
                                  Selecionar Todas
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleClearSubjects(c.id)}
                                  className="text-[10px] font-bold text-neutral-500 hover:text-neutral-700 bg-neutral-100 hover:bg-neutral-200 px-2.5 py-1 rounded-lg transition-colors"
                                >
                                  Limpar
                                </button>
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {classSubjects.map((sub, sIdx) => {
                                const isSubSelected = classAssignments.some(a => a.subject === sub);
                                return (
                                  <button
                                    key={sIdx}
                                    type="button"
                                    onClick={() => handleToggleSubject(c.id, sub)}
                                    className={cn(
                                      "text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition-all active:scale-95",
                                      isSubSelected 
                                        ? "bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-600" 
                                        : "bg-white text-neutral-700 border border-neutral-200 hover:border-emerald-300 hover:text-emerald-700"
                                    )}
                                  >
                                    {isSubSelected ? <Check size={14} className="shrink-0" /> : <Plus size={14} className="shrink-0 text-neutral-400" />}
                                    <span>{sub}</span>
                                  </button>
                                );
                              })}
                            </div>

                            {hasMissingSubject && (
                              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-rose-700 text-xs font-bold">
                                <AlertCircle size={15} className="shrink-0 text-rose-600" />
                                <span>Obrigatório: Selecione pelo menos 1 disciplina para esta turma de 7ª à 12ª Classe.</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : formData.role === 'Aluno' ? (
            <div className="space-y-4 p-4 bg-emerald-50/50 border border-emerald-100 rounded-3xl">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-emerald-700 uppercase tracking-widest ml-1">Turma do Aluno</label>
                <select 
                  value={selectedClassId}
                  onChange={handleClassChange}
                  className="w-full p-3.5 bg-white border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all cursor-pointer"
                >
                  <option value="">Selecione a Turma</option>
                  {availableClasses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-emerald-700 uppercase tracking-widest ml-1">Nome do Aluno Matriculado</label>
                <select 
                  value={formData.studentId || ''}
                  onChange={handleStudentChange}
                  disabled={!selectedClassId}
                  className="w-full p-3.5 bg-white border border-neutral-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all disabled:opacity-50 cursor-pointer"
                >
                  <option value="">Selecione o Aluno</option>
                  {students
                    .filter(s => s.classId === selectedClassId && (!targetSchoolId || s.schoolId === targetSchoolId))
                    .map(s => <option key={s.id} value={s.id}>{s.name} {s.bi ? `(BI: ${s.bi})` : ''}</option>)
                  }
                </select>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Turmas com Acesso</label>
              <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                {availableClasses.map(c => (
                  <label key={c.id} className="flex items-center gap-2 p-3 bg-neutral-50 rounded-xl cursor-pointer hover:bg-neutral-100 transition-colors">
                    <input 
                      type="checkbox" 
                      checked={assignedClassIds.includes(c.id)}
                      onChange={(e) => {
                        const newClassIds = e.target.checked 
                          ? [...assignedClassIds, c.id]
                          : assignedClassIds.filter(id => id !== c.id);
                        setAssignedClassIds(newClassIds);
                      }}
                      className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                    <span className="text-xs font-bold text-neutral-900 truncate">{c.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="p-6 sm:p-8 bg-neutral-50/50 border-t border-neutral-100 flex gap-4 shrink-0">
          <button 
            type="button"
            onClick={onClose}
            className="flex-1 py-4 text-neutral-500 font-black text-sm hover:text-neutral-900 transition-colors"
          >
            Cancelar
          </button>
          <button 
            type="button"
            onClick={handleSave}
            className="flex-[2] py-4 bg-neutral-900 text-white rounded-2xl font-black text-sm shadow-xl shadow-neutral-200 hover:bg-neutral-800 transition-all active:scale-95"
          >
            {user ? 'Actualizar Dados' : 'Criar Utilizador'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}


function ClassesView({ 
  classes, 
  onAddClass, 
  onUpdateClass, 
  onDeleteClass,
  students,
  setActiveView,
  setSelectedListClassId,
  schoolSettings,
  setSchoolSettings,
  onExportPDF,
  currentUser,
  maxClasses,
  schoolSubsystems
}: { 
  classes: Class[], 
  onAddClass?: (c: Class) => void,
  onUpdateClass?: (c: Class) => void,
  onDeleteClass?: (id: string) => void,
  students: Student[],
  setActiveView: (view: View) => void,
  setSelectedListClassId: (id: string) => void,
  schoolSettings: SchoolSettings,
  setSchoolSettings: (s: SchoolSettings) => void,
  onExportPDF?: (cls: Class, paperSize?: 'A4' | 'A3' | 'A5') => void,
  currentUser: any,
  schoolName?: string,
  maxClasses?: number,
  schoolSubsystems?: AngolanEducationSubsystem[]
} ) {
  const activeSubsystemsList = useMemo(() => {
    const set = new Set<AngolanEducationSubsystem>(schoolSubsystems || []);
    classes.forEach(c => set.add(inferClassSubsystem(c)));
    const ordered = ANGOLA_EDUCATION_SUBSYSTEMS.filter(m => set.size === 0 || set.has(m.id));
    return ordered.length > 0 ? ordered : ANGOLA_EDUCATION_SUBSYSTEMS;
  }, [schoolSubsystems, classes]);

  const [isAdding, setIsAdding] = useState(false);
  const [editingClass, setEditingClass] = useState<Class | null>(null);
  const [subsystemFilter, setSubsystemFilter] = useState<string>('Todos');
  const [levelFilter, setLevelFilter] = useState<string>('Todos');
  const [shiftFilter, setShiftFilter] = useState<string>('Todos');
  const [viewingClassList, setViewingClassList] = useState<Class | null>(null);

  const [selectedSubsystem, setSelectedSubsystem] = useState<AngolanEducationSubsystem>(
    () => (schoolSubsystems && schoolSubsystems[0]) || 'Ensino Geral'
  );
  const modalLevels = useMemo(() => {
    const base = getLevelsForSubsystems([selectedSubsystem]);
    if (editingClass && editingClass.level && !base.includes(editingClass.level) && inferClassSubsystem(editingClass) === selectedSubsystem) {
      return [...base, editingClass.level];
    }
    return base;
  }, [selectedSubsystem, editingClass]);

  const modalCourses = useMemo(() => {
    const base = getCoursesForSubsystems([selectedSubsystem]);
    if (editingClass?.course && !base.includes(editingClass.course)) {
      return [...base, editingClass.course];
    }
    return base;
  }, [selectedSubsystem, editingClass]);

  const [selectedLevel, setSelectedLevel] = useState<string>(() => getLevelsForSubsystems([(schoolSubsystems && schoolSubsystems[0]) || 'Ensino Geral'])[0] || '1ª Classe');
  const [selectedCourse, setSelectedCourse] = useState<string>('Geral');
  const [subjectsText, setSubjectsText] = useState<string>('');

  const isClassLimitReached = typeof maxClasses === 'number' && maxClasses > 0 && classes.length >= maxClasses;

  useEffect(() => {
    if (editingClass) {
      const sub = inferClassSubsystem(editingClass);
      setSelectedSubsystem(sub);
      setSelectedLevel(editingClass.level);
      setSelectedCourse(editingClass.course || getCoursesForSubsystems([sub])[0] || 'Geral');
      setSubjectsText(editingClass.subjects ? editingClass.subjects.join('\n') : getSubjectsByLevel(editingClass.level, editingClass.course).join('\n'));
    } else if (isAdding) {
      const defaultSub = (subsystemFilter !== 'Todos' ? subsystemFilter as AngolanEducationSubsystem : (schoolSubsystems && schoolSubsystems[0]) || activeSubsystemsList[0]?.id || 'Ensino Geral');
      const defaultLvls = getLevelsForSubsystems([defaultSub]);
      const defaultLvl = (levelFilter !== 'Todos' && defaultLvls.includes(levelFilter)) ? levelFilter : (defaultLvls[0] || '1ª Classe');
      const defaultCourse = getCoursesForSubsystems([defaultSub])[0] || 'Geral';
      setSelectedSubsystem(defaultSub);
      setSelectedLevel(defaultLvl);
      setSelectedCourse(defaultCourse);
      setSubjectsText(getSubjectsByLevel(defaultLvl, defaultCourse).join('\n'));
    }
  }, [editingClass, isAdding]);

  const handleModalSubsystemChange = (newSub: AngolanEducationSubsystem) => {
    setSelectedSubsystem(newSub);
    const lvls = getLevelsForSubsystems([newSub]);
    const nextLvl = lvls.includes(selectedLevel) ? selectedLevel : (lvls[0] || '1ª Classe');
    const courses = getCoursesForSubsystems([newSub]);
    const nextCourse = courses.includes(selectedCourse) ? selectedCourse : (courses[0] || 'Geral');
    setSelectedLevel(nextLvl);
    setSelectedCourse(nextCourse);
    if (!editingClass) {
      setSubjectsText(getSubjectsByLevel(nextLvl, nextCourse).join('\n'));
    }
  };

  useEffect(() => {
    if (!editingClass && selectedLevel) {
      setSubjectsText(getSubjectsByLevel(selectedLevel, selectedCourse).join('\n'));
    }
  }, [selectedLevel, selectedCourse, editingClass]);

  const filterLevelOptions = useMemo(() => {
    if (subsystemFilter !== 'Todos') {
      const fromSub = getLevelsForSubsystems([subsystemFilter as AngolanEducationSubsystem]);
      const existing = classes
        .filter(c => inferClassSubsystem(c) === subsystemFilter)
        .map(c => c.level)
        .filter(l => l && !fromSub.includes(l));
      return Array.from(new Set([...fromSub, ...existing]));
    }
    if (schoolSubsystems && schoolSubsystems.length > 0) {
      const fromSubsystems = getLevelsForSubsystems(schoolSubsystems);
      const existingClassLevels = classes.map(c => c.level).filter(l => l && !fromSubsystems.includes(l));
      return Array.from(new Set([...fromSubsystems, ...existingClassLevels]));
    }
    return schoolSettings.customLevels || LEVELS.filter(l => l !== 'Todos');
  }, [subsystemFilter, schoolSubsystems, schoolSettings.customLevels, classes]);

  const filteredClasses = classes.filter(c => {
    if (subsystemFilter !== 'Todos' && inferClassSubsystem(c) !== subsystemFilter) return false;
    if (levelFilter !== 'Todos' && c.level !== levelFilter) return false;
    if (shiftFilter !== 'Todos' && c.shift !== shiftFilter) return false;
    return true;
  });

  const exportClassStudentListExcel = (cls: Class) => {
    const classStudents = students
      .filter(s => s.classId === cls.id)
      .sort((a, b) => a.name.localeCompare(b.name));

    const data = classStudents.map((student, index) => ({
      'Nº': index + 1,
      'Nome Completo': student.name,
      'BI': student.bi,
      'Gênero': student.gender === 'M' ? 'Masculino' : 'Feminino',
      'Status': student.enrollmentStatus,
      'Data de Matrícula': student.enrollmentDate
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Lista de Alunos');
    
    const fileName = `Lista_Alunos_${cls.name.replace(/ /g, '_')}.xlsx`;
    XLSX.writeFile(workbook, fileName);
  };

  const exportClassesToExcel = () => {
    const data = filteredClasses.map((cls, index) => {
      const classStudentsCount = students.filter(s => s.classId === cls.id).length;
      return {
        'Nº': index + 1,
        'Nome da Turma': cls.name,
        'Nível': cls.level,
        'Turno': cls.shift,
        'Sala': cls.room,
        'Capacidade': cls.capacity,
        'Alunos Inscritos': classStudentsCount,
        'Taxa de Ocupação': `${((classStudentsCount / cls.capacity) * 100).toFixed(1)}%`
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Lista de Turmas');
    
    const fileName = `Lista_Turmas_${levelFilter.replace(/ /g, '_')}.xlsx`;
    XLSX.writeFile(workbook, fileName);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const parsedSubjects = subjectsText.split('\n').map(s => s.trim()).filter(s => s);
    const generatedId = editingClass?.id || `c_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    const targetSchoolId = editingClass?.schoolId || currentUser?.schoolId || (schoolSettings as any)?.id || '';
    const classData: Class = {
      id: generatedId,
      name: formData.get('name') as string,
      level: selectedLevel,
      course: (formData.get('course') as string) || selectedCourse,
      subsystem: selectedSubsystem,
      shift: formData.get('shift') as 'Manhã' | 'Tarde' | 'Noite',
      room: formData.get('room') as string,
      capacity: Number(formData.get('capacity')),
      subjects: parsedSubjects.length > 0 ? parsedSubjects : undefined,
      schoolId: targetSchoolId,
    };

    if (editingClass) {
      onUpdateClass?.(classData);
    } else {
      onAddClass?.(classData);
      if (levelFilter !== 'Todos' && levelFilter !== classData.level) {
        setLevelFilter('Todos');
      }
    }
    setIsAdding(false);
    setEditingClass(null);
  };

  return (
    <div className="space-y-8">
      <div className="hidden print:block bg-white p-12 rounded-[40px] border border-neutral-200 shadow-sm mb-8">
        <OfficialHeader 
          settings={schoolSettings} 
          setSettings={setSchoolSettings} 
          extraInfo={{ classe: 'Geral', periodo: 'Anual' }}
        />
        <div className="text-center mt-8 space-y-2">
          <h2 className="text-3xl font-black text-neutral-900 uppercase tracking-tight">Listagem de Turmas</h2>
          <p className="text-sm font-bold text-neutral-500 uppercase tracking-widest">Ano Lectivo: {schoolSettings.anoLectivo}</p>
        </div>
        <table className="w-full mt-12 border-collapse">
          <thead>
            <tr className="border-b-2 border-neutral-900">
              <th className="py-4 text-left text-xs font-black uppercase tracking-widest">Turma</th>
              <th className="py-4 text-left text-xs font-black uppercase tracking-widest">Nível</th>
              <th className="py-4 text-left text-xs font-black uppercase tracking-widest">Turno</th>
              <th className="py-4 text-left text-xs font-black uppercase tracking-widest">Sala</th>
              <th className="py-4 text-center text-xs font-black uppercase tracking-widest">Alunos</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {filteredClasses.map(cls => (
              <tr key={cls.id}>
                <td className="py-4 font-bold text-neutral-900">{cls.name}</td>
                <td className="py-4 text-sm text-neutral-600">{cls.level}</td>
                <td className="py-4 text-sm text-neutral-600">{cls.shift}</td>
                <td className="py-4 text-sm text-neutral-600">{cls.room}</td>
                <td className="py-4 text-center text-sm font-bold text-neutral-900">
                  {students.filter(s => s.classId === cls.id).length} / {cls.capacity}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(maxClasses || (schoolSubsystems && schoolSubsystems.length > 0)) && (
        <div className="bg-white px-5 py-3.5 rounded-2xl border border-neutral-200 shadow-sm flex flex-wrap items-center justify-between gap-3 no-print">
          {schoolSubsystems && schoolSubsystems.length > 0 && (
            <div className="flex items-center gap-2 text-xs text-neutral-600">
              <span className="font-black uppercase tracking-wider text-neutral-400 text-[10px]">Subsistemas Activos:</span>
              <span className="font-bold text-neutral-800">{schoolSubsystems.join(' · ')}</span>
            </div>
          )}
          {typeof maxClasses === 'number' && maxClasses > 0 && (
            <div className={cn(
              "text-xs font-black tabular-nums ml-auto",
              isClassLimitReached ? "text-rose-600" : "text-emerald-700"
            )}>
              Turmas Criadas: {classes.length} / {maxClasses} {isClassLimitReached ? '(Limite atingido)' : ''}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 no-print">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[230px]">
            <select
              value={subsystemFilter}
              onChange={(e) => {
                setSubsystemFilter(e.target.value);
                setLevelFilter('Todos');
              }}
              aria-label="Filtrar turmas por subsistema de ensino"
              className="appearance-none w-full pl-4 pr-10 py-3.5 bg-white border border-neutral-200 rounded-2xl text-sm font-bold text-neutral-800 outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all cursor-pointer shadow-sm"
            >
              <option value="Todos">Todos os Subsistemas</option>
              {activeSubsystemsList.map((sub) => (
                <option key={sub.id} value={sub.id}>{sub.shortName}</option>
              ))}
            </select>
            <ChevronDown size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
          </div>

          <div className="relative min-w-[200px]">
            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              aria-label="Filtrar turmas por classe ou nível"
              className="appearance-none w-full pl-4 pr-10 py-3.5 bg-white border border-neutral-200 rounded-2xl text-sm font-bold text-neutral-800 outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all cursor-pointer shadow-sm"
            >
              <option value="Todos">Todas as Classes / Níveis</option>
              {filterLevelOptions.map((lvl) => (
                <option key={lvl} value={lvl}>{lvl}</option>
              ))}
            </select>
            <ChevronDown size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
          </div>

          <div className="relative min-w-[160px]">
            <select
              value={shiftFilter}
              onChange={(e) => setShiftFilter(e.target.value)}
              aria-label="Filtrar turmas por turno"
              className="appearance-none w-full pl-4 pr-10 py-3.5 bg-white border border-neutral-200 rounded-2xl text-sm font-bold text-neutral-800 outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all cursor-pointer shadow-sm"
            >
              <option value="Todos">Todos os Turnos</option>
              <option value="Manhã">Manhã</option>
              <option value="Tarde">Tarde</option>
              <option value="Noite">Noite</option>
            </select>
            <ChevronDown size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
          </div>

          {(subsystemFilter !== 'Todos' || levelFilter !== 'Todos' || shiftFilter !== 'Todos') && (
            <button
              type="button"
              onClick={() => {
                setSubsystemFilter('Todos');
                setLevelFilter('Todos');
                setShiftFilter('Todos');
              }}
              className="px-3 py-2 text-xs font-bold text-neutral-500 hover:text-neutral-900 transition-colors"
            >
              Limpar
            </button>
          )}
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 w-full lg:w-auto">
          <button 
            onClick={() => window.print()}
            className="bg-white border border-neutral-200 text-neutral-600 px-6 py-3.5 rounded-2xl flex items-center justify-center gap-2 font-black transition-all hover:bg-neutral-50 active:scale-95"
          >
            <Printer size={20} />
            Imprimir
          </button>
          <button 
            onClick={() => setActiveView('lists')}
            className="bg-white border border-neutral-200 text-neutral-600 px-6 py-3.5 rounded-2xl flex items-center justify-center gap-2 font-black transition-all hover:bg-neutral-50 active:scale-95"
          >
            <Check size={20} />
            Ver Listas
          </button>
          <button 
            onClick={exportClassesToExcel}
            className="bg-white hover:bg-neutral-50 text-neutral-600 border border-neutral-200 px-6 py-3.5 rounded-2xl flex items-center justify-center gap-2 font-black transition-all shadow-sm active:scale-95"
            title="Exportar Lista de Turmas (Excel)"
          >
            <FileDown size={20} />
            Exportar Turmas
          </button>
          {onAddClass && (
            <button 
              onClick={() => {
                if (isClassLimitReached) {
                  onAddClass({ id: '', name: '', level: '', shift: 'Manhã', room: '', capacity: 0 });
                  return;
                }
                setEditingClass(null);
                setIsAdding(true);
              }}
              className={cn(
                "px-8 py-3.5 rounded-2xl flex items-center justify-center gap-2 font-black transition-all shadow-lg active:scale-95",
                isClassLimitReached
                  ? "bg-rose-100 text-rose-700 border border-rose-200 shadow-none cursor-not-allowed"
                  : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-100"
              )}
              style={{ display: currentUser?.role === 'Professor' ? 'none' : 'flex' }}
              title={isClassLimitReached ? `Limite máximo de ${maxClasses} turmas atingido` : undefined}
            >
              <Plus size={20} />
              {isClassLimitReached ? `Limite Atingido (${classes.length}/${maxClasses})` : 'Nova Turma'}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {filteredClasses.length === 0 && (
          <div className="col-span-full bg-white p-12 rounded-[32px] border border-neutral-200 text-center space-y-4">
            <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-3xl mx-auto flex items-center justify-center font-black">
              <Users size={32} />
            </div>
            <h4 className="text-xl font-black text-neutral-900">Nenhuma turma registada</h4>
            <p className="text-sm text-neutral-500 max-w-md mx-auto">
              Não existem turmas cadastradas para o filtro selecionado. Como administrador, pode criar novas turmas imediatamente com sincronização na nuvem.
            </p>
            {onAddClass && !isClassLimitReached && (
              <button 
                onClick={() => {
                  setEditingClass(null);
                  setIsAdding(true);
                }}
                className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-8 py-3.5 rounded-2xl font-black transition-all shadow-lg shadow-emerald-100 active:scale-95"
              >
                <Plus size={20} />
                Criar Primeira Turma
              </button>
            )}
          </div>
        )}
        {filteredClasses.map((cls) => {
          const classStudentsCount = students.filter(s => s.classId === cls.id).length;
          const occupancyRate = (classStudentsCount / cls.capacity) * 100;
          
          return (
            <div key={cls.id} className="bg-white p-6 sm:p-8 rounded-[32px] border border-neutral-200 shadow-sm hover:shadow-xl transition-all duration-500 group relative flex flex-col">
              <div className="flex items-center justify-between mb-6">
                <div className="w-12 h-12 sm:w-14 sm:h-14 bg-emerald-50 text-emerald-600 rounded-[20px] flex items-center justify-center font-black text-lg sm:text-xl shadow-sm border border-emerald-100">
                  {cls.level.charAt(0)}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black text-neutral-400 bg-neutral-100 px-3 py-1.5 rounded-xl uppercase tracking-widest">{cls.shift}</span>
                  <button 
                    onClick={() => {
                      setSelectedListClassId(cls.id);
                      setActiveView('lists');
                    }}
                    className="p-2 text-neutral-400 hover:text-emerald-600 rounded-xl hover:bg-emerald-50 transition-all"
                    title="Ver Lista Nominal Completa"
                  >
                    <Check size={18} />
                  </button>
                  <div className="flex transition-all">
                    <button 
                      onClick={() => onExportPDF?.(cls)}
                      className="p-2 text-neutral-400 hover:text-emerald-600 rounded-xl hover:bg-emerald-50 transition-all"
                      title="Exportar Lista de Alunos (PDF)"
                    >
                      <FileDown size={18} />
                    </button>
                    <button 
                      onClick={() => exportClassStudentListExcel(cls)}
                      className="p-2 text-neutral-400 hover:text-emerald-600 rounded-xl hover:bg-emerald-50 transition-all"
                      title="Exportar Lista de Alunos (Excel)"
                    >
                      <FileSpreadsheet size={18} />
                    </button>
                    <button 
                      onClick={() => {
                        setEditingClass(cls);
                        setIsAdding(true);
                      }}
                      className="p-2 text-neutral-400 hover:text-blue-600 rounded-xl hover:bg-blue-50 transition-all"
                    >
                      <Pencil size={18} />
                    </button>
                    {currentUser?.role !== 'Professor' && onDeleteClass && (
                      <button 
                        onClick={() => onDeleteClass(cls.id)}
                        className="p-2 text-neutral-400 hover:text-rose-600 rounded-xl hover:bg-rose-50 transition-all"
                      >
                        <Trash2 size={18} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
              
              <h4 className="font-black text-xl text-neutral-900 tracking-tight leading-tight mb-1 group-hover:text-emerald-700 transition-colors">{cls.name}</h4>
              <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">{cls.level}</p>
              
              <div className="mt-8 space-y-4">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-neutral-400 uppercase tracking-widest">Ocupação</span>
                  <span className={cn(
                    occupancyRate > 90 ? "text-rose-600" : "text-neutral-900"
                  )}>{classStudentsCount} / {cls.capacity}</span>
                </div>
                <div className="h-2 bg-neutral-100 rounded-full overflow-hidden">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: `${occupancyRate}%` }}
                    className={cn(
                      "h-full rounded-full",
                      occupancyRate > 90 ? "bg-rose-500" : "bg-emerald-500"
                    )}
                  />
                </div>
              </div>

              <div className="mt-auto pt-6 flex items-center gap-4">
                <div className="flex items-center gap-2 text-neutral-500">
                  <MapPin size={14} className="text-neutral-300" />
                  <span className="text-xs font-bold">{cls.room}</span>
                </div>
                <button 
                  onClick={() => setViewingClassList(cls)}
                  className="ml-auto p-2 text-emerald-600 hover:bg-emerald-50 rounded-xl transition-all flex items-center gap-2 text-[10px] font-black uppercase tracking-widest"
                  title="Ver Lista de Alunos"
                >
                  <Users size={16} />
                  Lista
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {(isAdding || editingClass) && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-50 flex items-center justify-center p-2 sm:p-4">
          <motion.div 
            initial={{ scale: 0.95, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            className="bg-white rounded-[24px] sm:rounded-[32px] w-full max-w-xl shadow-2xl overflow-hidden border border-white/20 max-h-[95vh] flex flex-col"
          >
            <div className="p-6 sm:p-10 border-b border-neutral-100 flex items-center justify-between shrink-0 bg-neutral-50/50">
              <div>
                <h3 className="text-xl sm:text-2xl font-black text-neutral-900 tracking-tight">{editingClass ? 'Editar Turma' : 'Nova Turma'}</h3>
                <p className="text-[10px] sm:text-xs font-bold text-neutral-400 uppercase tracking-widest mt-1">Configuração de sala e turno</p>
              </div>
              <button onClick={() => { setIsAdding(false); setEditingClass(null); }} className="text-neutral-400 hover:text-neutral-900 p-2 sm:p-3 hover:bg-white rounded-2xl transition-all shadow-sm border border-transparent hover:border-neutral-100">
                <X size={24} />
              </button>
            </div>
            <form className="p-6 sm:p-10 space-y-6 sm:space-y-8 overflow-y-auto flex-1" onSubmit={handleSubmit}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-2 sm:col-span-2">
                  <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Subsistema de Ensino</label>
                  <div className="relative">
                    <select
                      name="subsystem"
                      value={selectedSubsystem}
                      onChange={(e) => handleModalSubsystemChange(e.target.value as AngolanEducationSubsystem)}
                      className="w-full p-4 pr-10 bg-neutral-50 border border-neutral-200 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all appearance-none cursor-pointer"
                    >
                      {activeSubsystemsList.map((sub) => (
                        <option key={sub.id} value={sub.id}>{sub.name}</option>
                      ))}
                    </select>
                    <ChevronDown size={18} className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Nome da Turma</label>
                  <input name="name" defaultValue={editingClass?.name} required placeholder="Ex: 10ª Classe - A" className="w-full p-4 bg-neutral-50 border border-neutral-200 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all" />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Nível / Classe / Ano</label>
                  <div className="relative">
                    <select 
                      name="level" 
                      value={selectedLevel}
                      onChange={(e) => setSelectedLevel(e.target.value)}
                      className="w-full p-4 pr-10 bg-neutral-50 border border-neutral-200 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all appearance-none cursor-pointer"
                    >
                      {modalLevels.map(l => <option key={l} value={l}>{l}</option>)}
                    </select>
                    <ChevronDown size={18} className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                  </div>
                </div>
                {(selectedSubsystem === 'Ensino Secundário Técnico-Profissional' ||
                  selectedSubsystem === 'Formação de Professores' ||
                  selectedSubsystem === 'Ensino Superior' ||
                  selectedLevel.match(/^(10ª|11ª|12ª|13ª) Classe|^[1-5]º Ano/)) && (
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Curso / Área</label>
                    <div className="relative">
                      <select 
                        name="course" 
                        value={selectedCourse}
                        onChange={(e) => setSelectedCourse(e.target.value)}
                        className="w-full p-4 pr-10 bg-neutral-50 border border-neutral-200 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all appearance-none cursor-pointer"
                      >
                        {modalCourses.map(c => (
                          <option key={c} value={c}>{c === 'Geral' ? 'Ensino Geral' : c}</option>
                        ))}
                      </select>
                      <ChevronDown size={18} className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                    </div>
                  </div>
                )}
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Turno</label>
                  <select name="shift" defaultValue={editingClass?.shift} className="w-full p-4 bg-neutral-50 border border-neutral-200 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all appearance-none">
                    <option value="Manhã">Manhã</option>
                    <option value="Tarde">Tarde</option>
                    <option value="Noite">Noite</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Sala</label>
                  <input name="room" defaultValue={editingClass?.room} required placeholder="Ex: Sala 12" className="w-full p-4 bg-neutral-50 border border-neutral-200 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all" />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Capacidade Máxima</label>
                  <input name="capacity" type="number" defaultValue={editingClass?.capacity || 40} required className="w-full p-4 bg-neutral-50 border border-neutral-200 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all" />
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between ml-1">
                  <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Disciplinas</label>
                  <span className="text-[10px] font-bold text-neutral-400">Uma por linha</span>
                </div>
                <textarea 
                  value={subjectsText}
                  onChange={(e) => setSubjectsText(e.target.value)}
                  rows={6}
                  className="w-full p-4 bg-neutral-50 border border-neutral-200 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all resize-none"
                  placeholder="Introduza as disciplinas desta turma, separadas por linha."
                />
              </div>
              <div className="flex flex-col sm:flex-row justify-end gap-4 pt-6 sm:pt-10 border-t border-neutral-100">
                <button type="button" onClick={() => { setIsAdding(false); setEditingClass(null); }} className="px-8 py-4 text-neutral-500 font-bold hover:text-neutral-900 transition-colors order-2 sm:order-1">Cancelar</button>
                <button type="submit" className="bg-emerald-600 text-white px-10 py-4 rounded-2xl font-black shadow-xl shadow-emerald-100 active:scale-95 transition-all hover:bg-emerald-700 order-1 sm:order-2">
                  {editingClass ? 'Salvar Alterações' : 'Criar Turma'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
      {viewingClassList && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-50 flex items-center justify-center p-2 sm:p-4">
          <motion.div 
            initial={{ scale: 0.95, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            className="bg-white rounded-[24px] sm:rounded-[32px] w-full max-w-2xl shadow-2xl overflow-hidden border border-white/20 max-h-[90vh] flex flex-col"
          >
            <div className="p-6 sm:p-8 border-b border-neutral-100 flex items-center justify-between shrink-0 bg-neutral-50/50">
              <div>
                <h3 className="text-xl sm:text-2xl font-black text-neutral-900 tracking-tight">Lista de Alunos - {viewingClassList.name}</h3>
                <p className="text-[10px] sm:text-xs font-bold text-neutral-400 uppercase tracking-widest mt-1">Total: {students.filter(s => s.classId === viewingClassList.id).length} Alunos</p>
              </div>
              <button onClick={() => setViewingClassList(null)} className="text-neutral-400 hover:text-neutral-900 p-2 sm:p-3 hover:bg-white rounded-2xl transition-all shadow-sm border border-transparent hover:border-neutral-100">
                <X size={24} />
              </button>
            </div>
            <div className="p-6 sm:p-8 overflow-y-auto flex-1 bg-neutral-50/30">
              <div className="space-y-3">
                {students
                  .filter(s => s.classId === viewingClassList.id)
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((student, index) => (
                    <div key={student.id} className="flex items-center gap-4 p-4 bg-white rounded-2xl border border-neutral-200 hover:border-emerald-200 transition-all group shadow-sm">
                      <div className="w-10 h-10 rounded-xl bg-neutral-50 border border-neutral-100 flex items-center justify-center text-xs font-black text-neutral-400 group-hover:text-emerald-600 group-hover:border-emerald-200 transition-all">
                        {index + 1}
                      </div>
                      <div className="flex-1">
                        <p className="font-bold text-neutral-900">{student.name}</p>
                        <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">{student.bi}</p>
                      </div>
                      <div className={cn(
                        "px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest",
                        student.enrollmentStatus === 'Confirmado' ? "bg-emerald-100 text-emerald-700" :
                        student.enrollmentStatus === 'Matriculado' ? "bg-blue-100 text-blue-700" :
                        student.enrollmentStatus === 'Pendente' ? "bg-amber-100 text-amber-700" :
                        "bg-rose-100 text-rose-700"
                      )}>
                        {student.enrollmentStatus}
                      </div>
                    </div>
                  ))}
                {students.filter(s => s.classId === viewingClassList.id).length === 0 && (
                  <div className="text-center py-16">
                    <div className="w-20 h-20 bg-neutral-100 rounded-[24px] flex items-center justify-center mx-auto mb-6">
                      <Users size={32} className="text-neutral-300" />
                    </div>
                    <p className="text-neutral-400 font-black uppercase tracking-widest text-xs">Nenhum aluno inscrito nesta turma</p>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}

function AuthView({ onLogin }: { onLogin: (user: { email: string, name: string, role: string, schoolId?: string }) => void }) {
  const [isRecoveryMode, setIsRecoveryMode] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [recoveryMessage, setRecoveryMessage] = useState('');

  const handleRecovery = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setRecoveryMessage('');
    if (!email) {
      setError('Por favor digite o seu e-mail.');
      return;
    }
    const users = JSON.parse(localStorage.getItem('edugest_users') || '[]');
    if (users.find((u: any) => u.email === email)) {
      setRecoveryMessage('Foi enviado um link de recuperação para o seu e-mail.');
    } else {
      setError('E-mail não está registado no sistema.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const users = JSON.parse(localStorage.getItem('edugest_users') || '[]');
    let user = users.find((u: any) => u.email === email && u.password === password);
    
    if (!user) {
      try {
        const { data: dbUser, error: dbError } = await supabase
          .from('utilizadores')
          .select('*')
          .eq('email', email)
          .maybeSingle();

        if (!dbError && dbUser) {
          if (dbUser.password === password) {
            user = {
              id: dbUser.id,
              email: dbUser.email,
              password: dbUser.password,
              name: dbUser.name,
              role: dbUser.role,
              status: dbUser.status,
              schoolId: dbUser.school_id
            };
            users.push(user);
            safeLocalStorageSetItem('edugest_users', JSON.stringify(users));
          }
        }
      } catch (err) {
        console.error('Erro ao autenticar via Supabase:', err);
      }
    }

    if (user) {
      if (user.status === 'Inactivo') {
        setError('A sua conta está inactiva. Contacte o administrador.');
        return;
      }
      onLogin({ email: user.email, name: user.name, role: user.role || 'Administrador', schoolId: user.schoolId });
    } else {
      setError('E-mail ou palavra-passe incorretos.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-between p-6 font-sans">
      <div className="w-full max-w-md my-auto py-4">
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-white rounded-[28px] text-slate-900 shadow-2xl shadow-slate-900/50 mb-6">
            <GraduationCap size={40} />
          </div>
          <h1 className="text-4xl font-black text-white tracking-tight mb-2">B.A GestEscola</h1>
          <p className="text-slate-400 font-bold uppercase tracking-[0.2em] text-xs">Gestão Escolar Inteligente</p>
        </div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white p-6 sm:p-8 sm:p-10 rounded-[40px] border border-neutral-200 shadow-xl shadow-neutral-100"
        >
          {isRecoveryMode ? (
            <div className="space-y-6">
                <div>
                    <h2 className="text-2xl font-black text-neutral-900 tracking-tight mb-2">Recuperar Conta</h2>
                    <p className="text-xs font-bold text-neutral-400">Insira o e-mail da sua conta para receber o link de recuperação</p>
                </div>
                <form onSubmit={handleRecovery} className="space-y-6">
                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">E-mail Institucional</label>
                        <div className="relative">
                            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
                            <input 
                            type="email" 
                            required 
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="exemplo@escola.com" 
                            className="w-full pl-12 pr-4 py-4 bg-neutral-50 border border-neutral-200 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all" 
                            />
                        </div>
                    </div>
                    {error && (
                        <motion.p initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="text-red-500 text-xs font-bold ml-1">
                            {error}
                        </motion.p>
                    )}
                    {recoveryMessage && (
                        <motion.p initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="text-emerald-600 text-xs font-bold ml-1">
                            {recoveryMessage}
                        </motion.p>
                    )}
                    <div className="flex gap-3">
                        <button 
                            type="button" 
                            onClick={() => { setIsRecoveryMode(false); setError(''); setRecoveryMessage(''); }}
                            className="flex-1 bg-neutral-100 text-neutral-600 py-4 rounded-2xl font-black active:scale-95 transition-all hover:bg-neutral-200 flex items-center justify-center gap-2"
                        >
                            Voltar
                        </button>
                        <button 
                            type="submit" 
                            className="flex-1 bg-emerald-600 text-white py-4 rounded-2xl font-black shadow-xl shadow-emerald-100 active:scale-95 transition-all hover:bg-emerald-700 flex items-center justify-center gap-2"
                        >
                            Enviar Link
                        </button>
                    </div>
                </form>
            </div>
          ) : (
            <>
              <div className="mb-8">
                <h2 className="text-2xl font-black text-neutral-900 tracking-tight">Iniciar Sessão</h2>
                <p className="text-xs font-bold text-neutral-400 mt-1">Introduza as suas credenciais para aceder ao sistema</p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">E-mail Institucional</label>
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
                    <input 
                      type="email" 
                      required 
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="exemplo@escola.com" 
                      className="w-full pl-12 pr-4 py-4 bg-neutral-50 border border-neutral-200 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all" 
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Palavra-passe</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
                    <input 
                      type={showPassword ? "text" : "password"} 
                      required 
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••" 
                      className="w-full pl-12 pr-12 py-4 bg-neutral-50 border border-neutral-200 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all" 
                    />
                    <button 
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 transition-colors"
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  <div className="flex justify-end mt-2">
                    <button 
                      type="button" 
                      onClick={() => { setIsRecoveryMode(true); setError(''); setRecoveryMessage(''); }}
                      className="text-[10px] font-bold text-emerald-600 hover:text-emerald-700 transition-colors uppercase tracking-widest"
                    >
                      Recuperar palavra-passe
                    </button>
                  </div>
                </div>

                {error && (
                  <motion.p 
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="text-red-500 text-xs font-bold ml-1"
                  >
                    {error}
                  </motion.p>
                )}

                <button 
                  type="submit" 
                  className="w-full bg-emerald-600 text-white py-4 rounded-2xl font-black shadow-xl shadow-emerald-100 active:scale-95 transition-all hover:bg-emerald-700 flex items-center justify-center gap-2"
                >
                  <LogIn size={20} />
                  Entrar no Sistema
                </button>
              </form>

              <div className="mt-8 pt-6 border-t border-neutral-100 text-center">
                <p className="text-neutral-400 text-xs font-medium">
                  Acesso exclusivo a utilizadores credenciados.
                </p>
                <p className="text-[11px] text-neutral-400 mt-1">
                  Para novos acessos ou suporte, contacte a Direcção da Escola.
                </p>
              </div>
            </>
          )}
        </motion.div>
      </div>

      <footer className="w-full max-w-3xl mt-8 pt-6 border-t border-slate-800/80 text-slate-300">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.18em] mb-3">
              Contactos
            </p>
            <div className="flex flex-wrap gap-3">
              <a
                href="https://web.facebook.com/bernardo.adriano.2025"
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-slate-800/70 hover:bg-slate-800 border border-slate-700/70 hover:border-blue-500/50 transition-all text-xs font-bold text-slate-200 hover:text-white"
              >
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#1877F2]/15 text-[#4599FF]">
                  <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M22.675 0h-21.35C.597 0 0 .597 0 1.326v21.348C0 23.403.597 24 1.326 24h11.495v-9.294H9.691v-3.622h3.13V8.413c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12V24h6.116C23.403 24 24 23.403 24 22.674V1.326C24 .597 23.403 0 22.675 0z" />
                  </svg>
                </span>
                <span>Facebook</span>
                <ExternalLink size={12} className="text-slate-500 group-hover:text-blue-400 transition-colors" />
              </a>

              <a
                href="https://wa.me/244932589955"
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-slate-800/70 hover:bg-slate-800 border border-slate-700/70 hover:border-emerald-500/50 transition-all text-xs font-bold text-slate-200 hover:text-white"
              >
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#25D366]/15 text-[#25D366]">
                  <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M20.52 3.48A11.86 11.86 0 0012.06 0C5.47 0 .1 5.37.1 11.96c0 2.11.55 4.17 1.6 5.99L0 24l6.22-1.63a11.94 11.94 0 005.84 1.49h.01c6.59 0 11.96-5.37 11.96-11.96 0-3.19-1.24-6.19-3.51-8.42zM12.07 21.8h-.01a9.89 9.89 0 01-5.04-1.38l-.36-.21-3.69.97.99-3.6-.24-.37a9.88 9.88 0 01-1.52-5.25c0-5.47 4.45-9.92 9.93-9.92 2.65 0 5.14 1.03 7.01 2.91a9.86 9.86 0 012.91 7.01c0 5.47-4.46 9.92-9.98 9.92zm5.44-7.43c-.3-.15-1.76-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51l-.57-.01c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.72.23 1.37.2 1.88.12.57-.08 1.76-.72 2.01-1.42.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35z" />
                  </svg>
                </span>
                <span>WhatsApp: 932589955</span>
                <ExternalLink size={12} className="text-slate-500 group-hover:text-emerald-400 transition-colors" />
              </a>
            </div>
          </div>

          <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.18em] mb-3">
              Outros serviços
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href="https://kwanza-cobro-1ega.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-slate-800/70 hover:bg-slate-800 border border-slate-700/70 hover:border-amber-500/50 transition-all"
              >
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-amber-500/15 text-amber-400 shrink-0">
                  <Briefcase size={15} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-black text-slate-100 group-hover:text-white">
                    <span>KwanzaCobro</span>
                    <ExternalLink size={11} className="text-slate-500 group-hover:text-amber-400 transition-colors" />
                  </div>
                  <p className="text-[11px] font-medium text-slate-400 truncate">
                    Gestão de dívidas empresariais
                  </p>
                </div>
              </a>

              <a
                href="https://kwanzamarket-psi.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-slate-800/70 hover:bg-slate-800 border border-slate-700/70 hover:border-emerald-500/50 transition-all"
              >
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-400 shrink-0">
                  <Store size={15} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-black text-slate-100 group-hover:text-white">
                    <span>KwanzaMarket</span>
                    <ExternalLink size={11} className="text-slate-500 group-hover:text-emerald-400 transition-colors" />
                  </div>
                  <p className="text-[11px] font-medium text-slate-400 truncate">
                    Lojas online
                  </p>
                </div>
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

function MiniPautasView({ classes, students, grades, onUpdateGrades, getGrade, schoolSettings, setSchoolSettings, currentUser, showToast }: { 
  classes: Class[], 
  students: Student[],
  grades: Grade[],
  onUpdateGrades: (newGrades: Grade[]) => void,
  getGrade: (studentId: string, subjectId: string, period: string, type?: 'MAC' | 'NPT' | 'AC1' | 'AC2' | 'AC3' | 'Exame' | 'REC') => number,
  schoolSettings: SchoolSettings,
  setSchoolSettings: (s: SchoolSettings) => void,
  currentUser: any,
  schoolName?: string,
  showToast?: (message: string, type: 'success' | 'error' | 'info' | 'warning') => void
}) {
  const availableClasses = useMemo(() => (
    currentUser?.role === 'Professor' && (currentUser.assignedClassIds && currentUser.assignedClassIds.length > 0)
      ? classes.filter(c => currentUser.assignedClassIds?.includes(c.id))
      : classes
  ), [classes, currentUser]);

  const [selectedClassId, setSelectedClassId] = useState<string>(availableClasses[0]?.id || '');
  const [selectedSubject, setSelectedSubject] = useState<string>('');
  const [selectedPeriod, setSelectedPeriod] = useState<string>('1º Trimestre');
  const [viewMode, setViewMode] = useState<'entry' | 'summary'>('entry');
  const [isEditing, setIsEditing] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [localGrades, setLocalGrades] = useState<Grade[]>([]);

  useEffect(() => {
    if (availableClasses.length > 0 && !availableClasses.some(c => c.id === selectedClassId)) {
      setSelectedClassId(availableClasses[0].id);
      setSelectedSubject('');
    }
  }, [availableClasses, selectedClassId]);

  const selectedClass = useMemo(
    () => availableClasses.find(c => c.id === selectedClassId),
    [availableClasses, selectedClassId]
  );
  const rawClassSubjects = useMemo(
    () => getSubjectsForClass(selectedClass),
    [selectedClass]
  );

  const subjects = useMemo(() => {
    if (currentUser?.role === 'Professor' && selectedClassId) {
      const classAssignments = (currentUser.assignments || [])
        .filter((a: any) => a.classId === selectedClassId)
        .map((a: any) => a.subject);

      if (classAssignments.length > 0) {
        const filtered = rawClassSubjects.filter(s => classAssignments.includes(s));
        if (filtered.length > 0) return filtered;
      }
      if (currentUser.assignedSubjects && currentUser.assignedSubjects.length > 0) {
        const filtered = rawClassSubjects.filter(s => currentUser.assignedSubjects.includes(s));
        if (filtered.length > 0) return filtered;
      }
    }
    return rawClassSubjects;
  }, [rawClassSubjects, currentUser, selectedClassId]);
  
  useEffect(() => {
    if (subjects.length > 0 && (!selectedSubject || !subjects.includes(selectedSubject))) {
      setSelectedSubject(subjects[0]);
    }
  }, [subjects, selectedSubject]);

  const classStudents = useMemo(
    () => students.filter(s => s.classId === selectedClassId).sort((a, b) => a.name.localeCompare(b.name)),
    [students, selectedClassId]
  );

  useEffect(() => {
    setIsEditing(false);
    setLocalGrades([]);
  }, [selectedClassId, selectedSubject, selectedPeriod]);

  const classLevel = selectedClass?.level || '';
  const isExam = useMemo(() => isExamClass(selectedClass?.level), [selectedClass?.level]);
  const gradeScale = useMemo(() => getGradeScale(classLevel), [classLevel]);

  const handleStartEditing = () => {
    const studentIdSet = new Set(classStudents.map(s => s.id));
    const currentGrades = grades.filter(g => studentIdSet.has(g.studentId) && g.subjectId === selectedSubject && isMeaningfulGrade(g));
    setLocalGrades(currentGrades);
    setIsEditing(true);
  };

  const handleSave = () => {
    onUpdateGrades(localGrades);
    setIsEditing(false);
  };

  const localGradeMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!isEditing) return map;
    for (const g of localGrades) {
      map.set(`${g.studentId}::${g.subjectId}::${g.period}::${g.type}`, g.value);
    }
    for (const g of localGrades) {
      if (g.period === 'Exame' || g.type === 'Exame') {
        const exKey = `${g.studentId}::${g.subjectId}::Exame::${g.type}`;
        if (!map.has(exKey)) map.set(exKey, g.value);
      }
      if (g.period === 'Recurso' || g.type === 'REC') {
        const recKey = `${g.studentId}::${g.subjectId}::Recurso::${g.type}`;
        if (!map.has(recKey)) map.set(recKey, g.value);
      }
    }
    return map;
  }, [isEditing, localGrades]);

  const getLocalOrGrade = useCallback(
    (s: string, sub: string, p: string, t: any = 'MAC') => {
      if (isEditing) {
        const localVal = localGradeMap.get(`${s}::${sub}::${p}::${t}`);
        if (localVal !== undefined) return localVal;
      }
      return getGrade(s, sub, p, t);
    },
    [isEditing, localGradeMap, getGrade]
  );

  const updateLocalGrade = (studentId: string, type: 'AC1' | 'AC2' | 'AC3' | 'MAC' | 'NPT' | 'Exame' | 'REC', value: number) => {
    const scale = gradeScale.max || 20;
    const safeVal = Number.isFinite(value) ? value : 0;
    const clampedValue = Math.min(scale, Math.max(0, safeVal));
    setLocalGrades(prev => {
      const targetPeriod: Grade['period'] =
        (type === 'Exame' || selectedPeriod === 'Exame')
          ? 'Exame'
          : (type === 'REC' || selectedPeriod === 'Recurso')
            ? 'Recurso'
            : (selectedPeriod as Grade['period']);

      let foundTarget = false;
      let updated = prev.map(g => {
        if (g.studentId === studentId && g.subjectId === selectedSubject) {
          if (targetPeriod === 'Exame' && (g.type === 'Exame' || g.period === 'Exame')) {
            foundTarget = true;
            return { ...g, value: clampedValue, notaExame: clampedValue };
          }
          if (targetPeriod === 'Recurso' && (g.type === 'REC' || g.period === 'Recurso')) {
            foundTarget = true;
            return { ...g, value: clampedValue, notaRecurso: clampedValue };
          }
          if (targetPeriod !== 'Exame' && targetPeriod !== 'Recurso' && g.period === targetPeriod && g.type === type) {
            foundTarget = true;
            return { ...g, value: clampedValue };
          }
        }
        return g;
      });

      if (!foundTarget) {
        const newEntry: Grade = {
          studentId,
          subjectId: selectedSubject,
          period: targetPeriod,
          type: targetPeriod === 'Exame' ? 'Exame' : targetPeriod === 'Recurso' ? 'REC' : type,
          value: clampedValue,
          schoolId: selectedClass?.schoolId,
        };
        if (targetPeriod === 'Exame') newEntry.notaExame = clampedValue;
        if (targetPeriod === 'Recurso') newEntry.notaRecurso = clampedValue;
        updated.push(newEntry);
      }

      if (['AC1', 'AC2', 'AC3'].includes(type) && targetPeriod !== 'Exame' && targetPeriod !== 'Recurso') {
        const getVal = (t: 'AC1' | 'AC2' | 'AC3') => {
          if (t === type) return clampedValue;
          const found = updated.find(g => g.studentId === studentId && g.subjectId === selectedSubject && g.period === targetPeriod && g.type === t);
          return found ? found.value : (getGrade(studentId, selectedSubject, targetPeriod, t) || 0);
        };
        const ac1 = getVal('AC1');
        const ac2 = getVal('AC2');
        const ac3 = getVal('AC3');
        const newMac = Number(((ac1 + ac2 + ac3) / 3).toFixed(1));
        const hasMac = updated.some(g => g.studentId === studentId && g.subjectId === selectedSubject && g.period === targetPeriod && g.type === 'MAC');
        if (hasMac) {
          updated = updated.map(g =>
            (g.studentId === studentId && g.subjectId === selectedSubject && g.period === targetPeriod && g.type === 'MAC')
              ? { ...g, value: newMac }
              : g
          );
        } else {
          updated.push({
            studentId,
            subjectId: selectedSubject,
            period: targetPeriod,
            type: 'MAC',
            value: newMac,
            schoolId: selectedClass?.schoolId,
          });
        }
      }

      return updated;
    });
  };

  const summaryRows = useMemo(() => {
    return classStudents.map((student) => {
      const mt1 = calculateMT(student.id, selectedSubject, '1º Trimestre', getGrade, selectedClass?.level);
      const mt2 = calculateMT(student.id, selectedSubject, '2º Trimestre', getGrade, selectedClass?.level);
      const mt3 = calculateMT(student.id, selectedSubject, '3º Trimestre', getGrade, selectedClass?.level);
      const examGrade = getGrade(student.id, selectedSubject, 'Exame', 'Exame') || getGrade(student.id, selectedSubject, 'Exame', 'NPT') || 0;
      const recGrade = getGrade(student.id, selectedSubject, 'Recurso', 'REC') || getGrade(student.id, selectedSubject, 'Recurso', 'Exame') || getGrade(student.id, selectedSubject, 'Exame', 'REC') || 0;
      const annual = calculateAnnual(student.id, selectedSubject, getGrade, selectedClass?.level);
      return {
        student,
        mt1,
        mt2,
        mt3,
        examGrade,
        recGrade,
        annual,
        isApproved: annual >= gradeScale.threshold
      };
    });
  }, [classStudents, selectedSubject, getGrade, selectedClass?.level, gradeScale.threshold]);

  const handleExportExcel = () => {
    if (!selectedClass || !selectedSubject) {
      showToast?.('Seleccione uma turma e disciplina primeiro.', 'warning');
      return;
    }
    const safeClass = selectedClass.name.replace(/[^a-zA-Z0-9_-]+/g, '_');
    const safeSubject = selectedSubject.replace(/[^a-zA-Z0-9_-]+/g, '_');

    let data: Record<string, any>[] = [];
    let fileSuffix = 'Resumo_Anual';

    if (viewMode === 'summary') {
      data = summaryRows.map(({ student, mt1, mt2, mt3, examGrade, recGrade, annual, isApproved }, index) => {
        const row: any = {
          'Nº': index + 1,
          'Nome do Aluno': student.name,
          'MT1': mt1.toFixed(1),
          'MT2': mt2.toFixed(1),
          'MT3': mt3.toFixed(1),
        };
        if (isExam) {
          row['Nota de Exame'] = examGrade > 0 ? examGrade.toFixed(1) : '-';
        }
        row['Média Final'] = annual.toFixed(1);
        if (isExam) {
          row['Nota de Recurso (REC)'] = recGrade > 0 ? recGrade.toFixed(1) : '-';
        }
        row['Resultado'] = isApproved ? 'Aprovado' : 'Reprovado';
        return row;
      });
    } else if (selectedPeriod === 'Exame') {
      fileSuffix = 'Exame';
      data = classStudents.map((student, index) => {
        const mt1 = calculateMT(student.id, selectedSubject, '1º Trimestre', getLocalOrGrade, selectedClass.level);
        const mt2 = calculateMT(student.id, selectedSubject, '2º Trimestre', getLocalOrGrade, selectedClass.level);
        const mt3 = calculateMT(student.id, selectedSubject, '3º Trimestre', getLocalOrGrade, selectedClass.level);
        const exame = getLocalOrGrade(student.id, selectedSubject, 'Exame', 'Exame') || getLocalOrGrade(student.id, selectedSubject, 'Exame', 'NPT');
        const mfd = calculateAnnual(student.id, selectedSubject, getLocalOrGrade, selectedClass.level);
        return {
          'Nº': index + 1,
          'Nome do Aluno': student.name,
          'MT1': formatGrade(mt1),
          'MT2': formatGrade(mt2),
          'MT3 (CAP)': formatGrade(mt3),
          'Nota de Exame': exame > 0 ? formatGrade(exame) : '-',
          'Média Final (MFD)': formatGrade(mfd),
        };
      });
    } else if (selectedPeriod === 'Recurso') {
      fileSuffix = 'Recurso';
      data = classStudents.map((student, index) => {
        const mt1 = calculateMT(student.id, selectedSubject, '1º Trimestre', getLocalOrGrade, selectedClass.level);
        const mt2 = calculateMT(student.id, selectedSubject, '2º Trimestre', getLocalOrGrade, selectedClass.level);
        const mt3 = calculateMT(student.id, selectedSubject, '3º Trimestre', getLocalOrGrade, selectedClass.level);
        const exame = getLocalOrGrade(student.id, selectedSubject, 'Exame', 'Exame') || getLocalOrGrade(student.id, selectedSubject, 'Exame', 'NPT');
        const mfd = calculateAnnual(student.id, selectedSubject, getLocalOrGrade, selectedClass.level);
        const rec = getLocalOrGrade(student.id, selectedSubject, 'Recurso', 'REC') || getLocalOrGrade(student.id, selectedSubject, 'Recurso', 'Exame') || getLocalOrGrade(student.id, selectedSubject, 'Exame', 'REC');
        return {
          'Nº': index + 1,
          'Nome do Aluno': student.name,
          'MT1': formatGrade(mt1),
          'MT2': formatGrade(mt2),
          'MT3 (CAP)': formatGrade(mt3),
          'Nota Exame': exame > 0 ? formatGrade(exame) : '-',
          'Média Final (MFD)': formatGrade(mfd),
          'Nota Recurso (REC)': rec > 0 ? formatGrade(rec) : '-',
        };
      });
    } else {
      fileSuffix = selectedPeriod.replace(/[^a-zA-Z0-9_-]+/g, '_');
      const isExam3rd = isExam && selectedPeriod === '3º Trimestre';
      data = classStudents.map((student, index) => {
        const ac1 = getLocalOrGrade(student.id, selectedSubject, selectedPeriod, 'AC1');
        const ac2 = getLocalOrGrade(student.id, selectedSubject, selectedPeriod, 'AC2');
        const ac3 = getLocalOrGrade(student.id, selectedSubject, selectedPeriod, 'AC3');
        const mac = getLocalOrGrade(student.id, selectedSubject, selectedPeriod, 'MAC');
        const npt = getLocalOrGrade(student.id, selectedSubject, selectedPeriod, 'NPT');
        const exame = getLocalOrGrade(student.id, selectedSubject, 'Exame', 'Exame') || getLocalOrGrade(student.id, selectedSubject, 'Exame', 'NPT');
        const mt = calculateMT(student.id, selectedSubject, selectedPeriod, getLocalOrGrade, selectedClass.level);
        const row: Record<string, any> = {
          'Nº': index + 1,
          'Nome do Aluno': student.name,
          'AC1': ac1,
          'AC2': ac2,
          'AC3': ac3,
          'MAC': mac,
        };
        if (isExam3rd) {
          row['Nota de Exame'] = exame > 0 ? formatGrade(exame) : '-';
          row['MT3 (CAP)'] = formatGrade(mt);
        } else {
          row['NPT'] = npt;
          row['MT'] = formatGrade(mt);
        }
        return row;
      });
    }

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Mini-Pauta');
    XLSX.writeFile(wb, `Mini_Pauta_${safeClass}_${safeSubject}_${fileSuffix}.xlsx`);
  };

  const handleExportMiniPautasA4PDF = async (exportScope: 'subject' | 'all' = 'subject') => {
    if (!selectedClass) {
      showToast?.('Seleccione uma turma primeiro.', 'warning');
      return;
    }
    if (classStudents.length === 0) {
      showToast?.('A turma seleccionada não possui alunos matriculados.', 'warning');
      return;
    }
    if (subjects.length === 0) {
      showToast?.('Nenhuma disciplina configurada para esta turma.', 'warning');
      return;
    }
    if (exportScope === 'subject' && !selectedSubject) {
      showToast?.('Seleccione uma disciplina para exportar.', 'warning');
      return;
    }

    const targetSubjects = exportScope === 'subject' ? [selectedSubject] : subjects;

    setIsExportingPdf(true);
    try {
      const insignia = await loadAngolaInsignia(schoolSettings?.logoBase64);
      const threshold = gradeScale.threshold;
      const maxScale = gradeScale.max;
      const subsystem = inferClassSubsystem(selectedClass);

      const sections: MiniPautaPdfSubjectSection[] = targetSubjects.map((subject) => {
        let passed = 0;
        let failed = 0;
        let dropped = 0;

        if (viewMode === 'summary') {
          const headers = isExam
            ? ['Nº', 'Nome Completo do Aluno', 'MT1', 'MT2', 'MT3', 'Exame', 'MFD', 'REC', 'Resultado']
            : ['Nº', 'Nome Completo do Aluno', 'MT1', 'MT2', 'MT3', 'MFD', 'Resultado'];

          const rows = classStudents.map((student, idx) => {
            const mt1 = calculateMT(student.id, subject, '1º Trimestre', getGrade, selectedClass.level);
            const mt2 = calculateMT(student.id, subject, '2º Trimestre', getGrade, selectedClass.level);
            const mt3 = calculateMT(student.id, subject, '3º Trimestre', getGrade, selectedClass.level);
            const examGrade = getGrade(student.id, subject, 'Exame', 'Exame') || getGrade(student.id, subject, 'Exame', 'NPT') || 0;
            const recGrade = getGrade(student.id, subject, 'Recurso', 'REC') || getGrade(student.id, subject, 'Recurso', 'Exame') || getGrade(student.id, subject, 'Exame', 'REC') || 0;
            const annual = calculateAnnual(student.id, subject, getGrade, selectedClass.level);

            let resLabel = annual >= threshold ? 'Aprovado' : 'Reprovado';
            if (student.enrollmentStatus === 'Desistente' || student.enrollmentStatus === 'Transferido') {
              resLabel = student.enrollmentStatus;
              dropped++;
            } else if (annual >= threshold) {
              passed++;
            } else {
              failed++;
            }

            if (isExam) {
              return [
                String(idx + 1),
                student.name,
                formatGrade(mt1),
                formatGrade(mt2),
                formatGrade(mt3),
                examGrade > 0 ? formatGrade(examGrade) : '-',
                formatGrade(annual),
                recGrade > 0 ? formatGrade(recGrade) : '-',
                resLabel,
              ];
            }
            return [
              String(idx + 1),
              student.name,
              formatGrade(mt1),
              formatGrade(mt2),
              formatGrade(mt3),
              formatGrade(annual),
              resLabel,
            ];
          });

          const evaluated = passed + failed;
          return {
            subject,
            headers,
            rows,
            gradeStartCol: 2,
            gradeEndCol: isExam ? 7 : 5,
            resultCol: isExam ? 8 : 6,
            stats: {
              total: classStudents.length,
              passed,
              failed,
              dropped,
              passRate: evaluated > 0 ? `${((passed / evaluated) * 100).toFixed(1)}%` : '0%',
            },
          };
        }

        if (selectedPeriod === 'Exame') {
          const headers = ['Nº', 'Nome Completo do Aluno', 'MT1', 'MT2', 'MT3 (CAP)', 'Exame', 'MFD'];
          const rows = classStudents.map((student, idx) => {
            const mt1 = calculateMT(student.id, subject, '1º Trimestre', getLocalOrGrade, selectedClass.level);
            const mt2 = calculateMT(student.id, subject, '2º Trimestre', getLocalOrGrade, selectedClass.level);
            const mt3 = calculateMT(student.id, subject, '3º Trimestre', getLocalOrGrade, selectedClass.level);
            const exame = getLocalOrGrade(student.id, subject, 'Exame', 'Exame') || getLocalOrGrade(student.id, subject, 'Exame', 'NPT');
            const mfd = calculateAnnual(student.id, subject, getLocalOrGrade, selectedClass.level);

            if (student.enrollmentStatus === 'Desistente' || student.enrollmentStatus === 'Transferido') dropped++;
            else if (mfd >= threshold) passed++;
            else failed++;

            return [
              String(idx + 1),
              student.name,
              formatGrade(mt1),
              formatGrade(mt2),
              formatGrade(mt3),
              exame > 0 ? formatGrade(exame) : '-',
              formatGrade(mfd),
            ];
          });
          const evaluated = passed + failed;
          return {
            subject,
            headers,
            rows,
            gradeStartCol: 2,
            gradeEndCol: 6,
            stats: {
              total: classStudents.length,
              passed,
              failed,
              dropped,
              passRate: evaluated > 0 ? `${((passed / evaluated) * 100).toFixed(1)}%` : '0%',
            },
          };
        }

        if (selectedPeriod === 'Recurso') {
          const headers = ['Nº', 'Nome Completo do Aluno', 'MT1', 'MT2', 'MT3 (CAP)', 'Exame', 'MFD', 'REC'];
          const rows = classStudents.map((student, idx) => {
            const mt1 = calculateMT(student.id, subject, '1º Trimestre', getLocalOrGrade, selectedClass.level);
            const mt2 = calculateMT(student.id, subject, '2º Trimestre', getLocalOrGrade, selectedClass.level);
            const mt3 = calculateMT(student.id, subject, '3º Trimestre', getLocalOrGrade, selectedClass.level);
            const exame = getLocalOrGrade(student.id, subject, 'Exame', 'Exame') || getLocalOrGrade(student.id, subject, 'Exame', 'NPT');
            const mfd = calculateAnnual(student.id, subject, getLocalOrGrade, selectedClass.level);
            const rec = getLocalOrGrade(student.id, subject, 'Recurso', 'REC') || getLocalOrGrade(student.id, subject, 'Recurso', 'Exame') || getLocalOrGrade(student.id, subject, 'Exame', 'REC');
            const refScore = rec > 0 ? rec : mfd;

            if (student.enrollmentStatus === 'Desistente' || student.enrollmentStatus === 'Transferido') dropped++;
            else if (refScore >= threshold) passed++;
            else failed++;

            return [
              String(idx + 1),
              student.name,
              formatGrade(mt1),
              formatGrade(mt2),
              formatGrade(mt3),
              exame > 0 ? formatGrade(exame) : '-',
              formatGrade(mfd),
              rec > 0 ? formatGrade(rec) : '-',
            ];
          });
          const evaluated = passed + failed;
          return {
            subject,
            headers,
            rows,
            gradeStartCol: 2,
            gradeEndCol: 7,
            stats: {
              total: classStudents.length,
              passed,
              failed,
              dropped,
              passRate: evaluated > 0 ? `${((passed / evaluated) * 100).toFixed(1)}%` : '0%',
            },
          };
        }

        const isExam3rd = isExam && selectedPeriod === '3º Trimestre';
        const headers = ['Nº', 'Nome Completo do Aluno', 'AC1', 'AC2', 'AC3', 'MAC', isExam3rd ? 'Exame' : 'NPT', isExam3rd ? 'MT3 (CAP)' : 'MT'];
        const rows = classStudents.map((student, idx) => {
          const ac1 = getLocalOrGrade(student.id, subject, selectedPeriod, 'AC1');
          const ac2 = getLocalOrGrade(student.id, subject, selectedPeriod, 'AC2');
          const ac3 = getLocalOrGrade(student.id, subject, selectedPeriod, 'AC3');
          const mac = getLocalOrGrade(student.id, subject, selectedPeriod, 'MAC');
          const npt = getLocalOrGrade(student.id, subject, selectedPeriod, 'NPT');
          const exame = getLocalOrGrade(student.id, subject, 'Exame', 'Exame') || getLocalOrGrade(student.id, subject, 'Exame', 'NPT');
          const mt = calculateMT(student.id, subject, selectedPeriod, getLocalOrGrade, selectedClass.level);

          if (student.enrollmentStatus === 'Desistente' || student.enrollmentStatus === 'Transferido') dropped++;
          else if (mt >= threshold) passed++;
          else failed++;

          return [
            String(idx + 1),
            student.name,
            String(ac1),
            String(ac2),
            String(ac3),
            String(mac),
            isExam3rd ? (exame > 0 ? formatGrade(exame) : '-') : String(npt),
            formatGrade(mt),
          ];
        });
        const evaluated = passed + failed;
        return {
          subject,
          headers,
          rows,
          gradeStartCol: 2,
          gradeEndCol: 7,
          stats: {
            total: classStudents.length,
            passed,
            failed,
            dropped,
            passRate: evaluated > 0 ? `${((passed / evaluated) * 100).toFixed(1)}%` : '0%',
          },
        };
      });

      const periodLabel = viewMode === 'summary' ? 'Resumo Anual' : selectedPeriod;
      const safeClass = selectedClass.name.replace(/[^a-zA-Z0-9_-]+/g, '_');
      const safeSubject = selectedSubject.replace(/[^a-zA-Z0-9_-]+/g, '_');
      const safePeriod = periodLabel.replace(/[^a-zA-Z0-9_-]+/g, '_');
      const pdfFilename =
        exportScope === 'subject'
          ? `MiniPauta_A4_${safeClass}_${safeSubject}_${safePeriod}.pdf`
          : `MiniPautas_A4_${safeClass}_Todas_Disciplinas_${safePeriod}.pdf`;

      generateMiniPautasA4PDF({
        selectedClass,
        subsystem,
        periodLabel,
        threshold,
        maxScale,
        sections,
        schoolSettings,
        insignia,
        filename: pdfFilename,
      });

      if (exportScope === 'subject') {
        showToast?.(`Mini-Pauta da disciplina "${selectedSubject}" (${selectedClass.name}) exportada em PDF Folha Branca A4!`, 'success');
      } else {
        showToast?.(`PDF Folha Branca A4 da turma "${selectedClass.name}" (${subjects.length} disciplinas) exportado com sucesso!`, 'success');
      }
    } catch (err) {
      console.error('Erro ao exportar Mini-Pautas A4:', err);
      showToast?.('Erro ao gerar o PDF A4 das Mini-Pautas.', 'error');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="bg-white p-6 rounded-[32px] border border-neutral-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex flex-wrap items-center gap-6">
          <div className="space-y-1">
            <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Turma</p>
            <select 
              value={selectedClassId} 
              onChange={(e) => { setSelectedClassId(e.target.value); setSelectedSubject(''); }}
              className="bg-transparent font-black text-neutral-900 outline-none appearance-none cursor-pointer"
            >
              {availableClasses.map((c, i) => <option key={`${c.id}-${i}`} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="w-px h-8 bg-neutral-100 hidden lg:block" />
          <div className="space-y-1">
            <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Disciplina</p>
            <select 
              value={selectedSubject} 
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="bg-transparent font-black text-neutral-900 outline-none appearance-none cursor-pointer"
            >
              {subjects.map((s, i) => <option key={`${s}-${i}`} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="w-px h-8 bg-neutral-100 hidden lg:block" />
          <div className="space-y-1">
            <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Modo de Visualização</p>
            <div className="flex gap-2 p-1 bg-neutral-100 rounded-xl">
              <button 
                onClick={() => { setViewMode('entry'); setIsEditing(false); }}
                className={cn(
                  "px-4 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all",
                  viewMode === 'entry' ? "bg-white text-emerald-600 shadow-sm" : "text-neutral-400 hover:text-neutral-600"
                )}
              >
                Lançamento
              </button>
              <button 
                onClick={() => { setViewMode('summary'); setIsEditing(false); }}
                className={cn(
                  "px-4 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all",
                  viewMode === 'summary' ? "bg-white text-emerald-600 shadow-sm" : "text-neutral-400 hover:text-neutral-600"
                )}
              >
                Resumo Anual
              </button>
            </div>
          </div>
          {viewMode === 'entry' && (
            <>
              <div className="w-px h-8 bg-neutral-100 hidden lg:block" />
              <div className="space-y-1">
                <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Período</p>
                <select 
                  value={selectedPeriod} 
                  onChange={(e) => setSelectedPeriod(e.target.value)}
                  className="bg-transparent font-black text-neutral-900 outline-none appearance-none cursor-pointer"
                >
                  <option value="1º Trimestre">1º Trimestre</option>
                  <option value="2º Trimestre">2º Trimestre</option>
                  <option value="3º Trimestre">3º Trimestre</option>
                  {isExamClass(selectedClass?.level) && (
                    <>
                      <option value="Exame">Exame Nacional</option>
                      <option value="Recurso">Exame de Recurso (REC)</option>
                    </>
                  )}
                </select>
              </div>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {viewMode === 'entry' && (
            !isEditing ? (
              <>
                <button 
                  onClick={handleStartEditing}
                  className="bg-emerald-600 text-white px-7 py-3.5 rounded-2xl font-black shadow-lg shadow-emerald-100 active:scale-95 transition-all hover:bg-emerald-700 flex items-center gap-2 cursor-pointer"
                >
                  <Pencil size={18} />
                  Lançar Notas
                </button>
                <button
                  onClick={() => handleExportMiniPautasA4PDF('subject')}
                  disabled={isExportingPdf}
                  className="bg-white border-2 border-neutral-900 text-neutral-900 hover:bg-neutral-50 disabled:opacity-50 px-5 py-3 rounded-2xl font-black flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
                  title={`Exportar Mini-Pauta da disciplina ${selectedSubject} em PDF Folha Branca A4`}
                >
                  <FileDown size={18} />
                  {isExportingPdf ? 'A gerar PDF...' : `PDF A4 (${selectedSubject || 'Disciplina'})`}
                </button>
                {subjects.length > 1 && (
                  <button
                    onClick={() => handleExportMiniPautasA4PDF('all')}
                    disabled={isExportingPdf}
                    className="bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50 disabled:opacity-50 px-4 py-3 rounded-2xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                    title="Exportar PDF A4 com todas as disciplinas da turma (uma folha por disciplina)"
                  >
                    <FileDown size={16} />
                    Todas Disciplinas
                  </button>
                )}
                <button 
                  onClick={handleExportExcel}
                  className="bg-emerald-50 text-emerald-700 px-5 py-3 rounded-2xl font-black flex items-center justify-center gap-2 hover:bg-emerald-100 transition-all active:scale-95 cursor-pointer"
                  title={`Exportar Excel da disciplina ${selectedSubject}`}
                >
                  <FileDown size={18} />
                  Excel
                </button>
                <button 
                  onClick={() => window.print()}
                  className="bg-neutral-900 text-white px-5 py-3.5 rounded-2xl font-black flex items-center justify-center gap-2 hover:bg-neutral-800 transition-all active:scale-95 cursor-pointer"
                >
                  <Printer size={18} />
                  Imprimir
                </button>
              </>
            ) : (
              <>
                <button 
                  onClick={() => setIsEditing(false)}
                  className="px-6 py-3.5 text-neutral-500 font-bold hover:text-neutral-900 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button 
                  onClick={handleSave}
                  className="bg-emerald-600 text-white px-8 py-3.5 rounded-2xl font-black shadow-lg shadow-emerald-100 active:scale-95 transition-all hover:bg-emerald-700 flex items-center gap-2 cursor-pointer"
                >
                  <Check size={20} />
                  Guardar Notas
                </button>
              </>
            )
          )}
          {viewMode === 'summary' && (
            <div className="flex flex-wrap gap-3">
              <button 
                onClick={() => handleExportMiniPautasA4PDF('subject')}
                disabled={isExportingPdf}
                className="bg-white border-2 border-neutral-900 text-neutral-900 hover:bg-neutral-50 disabled:opacity-50 px-6 py-3 rounded-2xl font-black flex items-center justify-center gap-2.5 transition-all active:scale-95 shadow-sm cursor-pointer"
                title={`Exportar Mini-Pauta da disciplina ${selectedSubject} em PDF Folha Branca A4`}
              >
                <FileDown size={20} />
                {isExportingPdf ? 'A gerar PDF...' : `PDF A4 (${selectedSubject || 'Disciplina'})`}
              </button>
              {subjects.length > 1 && (
                <button 
                  onClick={() => handleExportMiniPautasA4PDF('all')}
                  disabled={isExportingPdf}
                  className="bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50 disabled:opacity-50 px-5 py-3 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
                  title="Exportar PDF A4 com todas as disciplinas da turma (uma folha por disciplina)"
                >
                  <FileDown size={16} />
                  Todas Disciplinas
                </button>
              )}
              <button 
                onClick={handleExportExcel}
                className="bg-emerald-50 text-emerald-600 px-6 py-3.5 rounded-2xl font-black flex items-center justify-center gap-3 hover:bg-emerald-100 transition-all active:scale-95 cursor-pointer"
                title={`Exportar Excel da disciplina ${selectedSubject}`}
              >
                <FileDown size={20} />
                Excel
              </button>
              <button 
                onClick={() => window.print()}
                className="bg-neutral-900 text-white px-8 py-3.5 rounded-2xl font-black flex items-center justify-center gap-3 hover:bg-neutral-800 transition-all active:scale-95 shadow-xl shadow-neutral-200 cursor-pointer"
              >
                <Printer size={20} />
                Imprimir
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-[40px] border border-neutral-200 shadow-sm overflow-hidden p-8 sm:p-12">
        <OfficialHeader 
          settings={schoolSettings} 
          setSettings={setSchoolSettings} 
          extraInfo={{ classe: selectedClass?.level, periodo: selectedPeriod }}
        />
        <div className="border-b border-neutral-100 bg-neutral-50/30 rounded-3xl p-8 mb-8">
          <div className="text-center space-y-2">
            <h2 className="text-3xl sm:text-4xl font-black text-neutral-900 tracking-tight uppercase">Mini Pauta de Aproveitamento</h2>
            <div className="flex items-center justify-center gap-4 text-sm font-bold text-neutral-500 uppercase tracking-widest">
              <span>Turma: {selectedClass?.name}</span>
              <span className="w-1 h-1 bg-neutral-300 rounded-full" />
              <span>Disciplina: {selectedSubject}</span>
              <span className="w-1 h-1 bg-neutral-300 rounded-full" />
              <span>Período: {selectedPeriod}</span>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="bg-neutral-50/50 border-b border-neutral-100">
                <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 ">Nº</th>
                <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 ">Nome do Aluno</th>
                {viewMode === 'entry' ? (
                  <>
                    {!(isExamClass(selectedClass?.level) && (selectedPeriod === 'Exame' || selectedPeriod === 'Recurso')) && (
                      <>
                        <th className="px-3 py-3 sm:px-4 sm:py-4 print:px-1 print:py-1 text-center font-bold text-neutral-500">AC1</th>
                        <th className="px-3 py-3 sm:px-4 sm:py-4 print:px-1 print:py-1 text-center font-bold text-neutral-500">AC2</th>
                        <th className="px-3 py-3 sm:px-4 sm:py-4 print:px-1 print:py-1 text-center font-bold text-neutral-500">AC3</th>
                        <th className="px-3 py-3 sm:px-4 sm:py-4 print:px-1 print:py-1 text-center font-black text-emerald-700 bg-emerald-50/50">MAC</th>
                      </>
                    )}
                    {selectedPeriod === 'Exame' && (
                      <>
                        <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-bold text-neutral-500">MT1</th>
                        <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-bold text-neutral-500">MT2</th>
                        <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-bold text-neutral-500">MT3 (CAP)</th>
                        <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-black text-amber-700 bg-amber-50/60">Nota de Exame</th>
                        <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-black text-emerald-700 bg-emerald-50/60">Média Final (MFD)</th>
                      </>
                    )}
                    {selectedPeriod === 'Recurso' && (
                      <>
                        <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-bold text-neutral-500">MT1</th>
                        <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-bold text-neutral-500">MT2</th>
                        <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-bold text-neutral-500">MT3 (CAP)</th>
                        <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-black text-amber-700 bg-amber-50/60">Nota Exame</th>
                        <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-black text-emerald-700 bg-emerald-50/60">Média Final (MFD)</th>
                        <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-black text-blue-700 bg-blue-50/60">Nota Recurso (REC)</th>
                      </>
                    )}
                    {selectedPeriod !== 'Exame' && selectedPeriod !== 'Recurso' && (
                      <>
                        {isExamClass(selectedClass?.level) && selectedPeriod === '3º Trimestre' ? (
                          <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-black text-amber-700 bg-amber-50/50">Nota de Exame</th>
                        ) : (
                          <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-bold text-neutral-600">NPT</th>
                        )}
                        <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-black text-blue-700 bg-blue-50/50">
                          {isExamClass(selectedClass?.level) && selectedPeriod === '3º Trimestre' ? 'MT3 (CAP)' : 'MT'}
                        </th>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center">MT1</th>
                    <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center">MT2</th>
                    <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center">MT3</th>
                    {isExamClass(selectedClass?.level) && (
                      <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-black text-amber-700 bg-amber-50/50">Nota de Exame</th>
                    )}
                    <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-black text-emerald-700 bg-emerald-50/50">Média Final</th>
                    {isExamClass(selectedClass?.level) && (
                      <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-black text-blue-700 bg-blue-50/50">Recurso (REC)</th>
                    )}
                    <th className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-black text-neutral-900">Resultado</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-50">
              {viewMode === 'entry' ? classStudents.map((student, index) => {
                const ac1 = getLocalOrGrade(student.id, selectedSubject, selectedPeriod, 'AC1');
                const ac2 = getLocalOrGrade(student.id, selectedSubject, selectedPeriod, 'AC2');
                const ac3 = getLocalOrGrade(student.id, selectedSubject, selectedPeriod, 'AC3');
                const mac = getLocalOrGrade(student.id, selectedSubject, selectedPeriod, 'MAC');
                const npt = getLocalOrGrade(student.id, selectedSubject, selectedPeriod, 'NPT');
                const exame = getLocalOrGrade(student.id, selectedSubject, 'Exame', 'Exame') || getLocalOrGrade(student.id, selectedSubject, 'Exame', 'NPT');
                const recurso = getLocalOrGrade(student.id, selectedSubject, 'Recurso', 'REC') || getLocalOrGrade(student.id, selectedSubject, 'Recurso', 'Exame') || getLocalOrGrade(student.id, selectedSubject, 'Exame', 'REC');

                const exam = isExam;
                const { max: maxScale, threshold } = gradeScale;
                const mt = calculateMT(student.id, selectedSubject, selectedPeriod, getLocalOrGrade, selectedClass?.level);

                  if (selectedPeriod === 'Exame') {
                    const mt1 = calculateMT(student.id, selectedSubject, '1º Trimestre', getLocalOrGrade, selectedClass?.level);
                    const mt2 = calculateMT(student.id, selectedSubject, '2º Trimestre', getLocalOrGrade, selectedClass?.level);
                    const mt3 = calculateMT(student.id, selectedSubject, '3º Trimestre', getLocalOrGrade, selectedClass?.level);
                    const mfd = calculateAnnual(student.id, selectedSubject, getLocalOrGrade, selectedClass?.level);

                    return (
                      <tr key={student.id} className="hover:bg-neutral-50/50 transition-colors group">
                        <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-bold text-neutral-400">{index + 1}</td>
                        <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2">
                          <p className="text-sm font-black text-neutral-900">{student.name}</p>
                          <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-tighter">{student.bi}</p>
                        </td>
                        <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center">
                          <span className={cn(mt1 >= threshold ? "text-neutral-900" : "text-rose-600 font-bold")}>{formatGrade(mt1)}</span>
                        </td>
                        <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center">
                          <span className={cn(mt2 >= threshold ? "text-neutral-900" : "text-rose-600 font-bold")}>{formatGrade(mt2)}</span>
                        </td>
                        <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center">
                          <span className={cn(mt3 >= threshold ? "text-neutral-900" : "text-rose-600 font-bold")}>{formatGrade(mt3)}</span>
                        </td>
                        <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center bg-amber-50/20">
                          {isEditing ? (
                            <input 
                              type="number" 
                              min="0" max={maxScale} step="0.1"
                              value={exame}
                              onChange={(e) => updateLocalGrade(student.id, 'Exame', Number(e.target.value))}
                              className={cn("w-16 p-2 bg-white border border-amber-300 rounded-xl text-center font-black text-sm outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500", exame >= threshold ? "text-amber-950 font-black" : "text-rose-600 font-black")}
                              title="Nota de Exame Nacional"
                            />
                          ) : (
                            <span className={cn("text-sm font-black", exame >= threshold ? "text-amber-950" : "text-rose-600")}>
                              {exame > 0 ? formatGrade(exame) : '-'}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center bg-emerald-50/20">
                          <span className={cn("text-sm font-black", mfd >= threshold ? "text-emerald-950" : "text-rose-600")}>
                            {formatGrade(mfd)}
                          </span>
                        </td>
                      </tr>
                    );
                  }

                  if (selectedPeriod === 'Recurso') {
                    const mt1 = calculateMT(student.id, selectedSubject, '1º Trimestre', getLocalOrGrade, selectedClass?.level);
                    const mt2 = calculateMT(student.id, selectedSubject, '2º Trimestre', getLocalOrGrade, selectedClass?.level);
                    const mt3 = calculateMT(student.id, selectedSubject, '3º Trimestre', getLocalOrGrade, selectedClass?.level);
                    const mfd = calculateAnnual(student.id, selectedSubject, getLocalOrGrade, selectedClass?.level);

                    return (
                      <tr key={student.id} className="hover:bg-neutral-50/50 transition-colors group">
                        <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-bold text-neutral-400">{index + 1}</td>
                        <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2">
                          <p className="text-sm font-black text-neutral-900">{student.name}</p>
                          <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-tighter">{student.bi}</p>
                        </td>
                        <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center">
                          <span className={cn(mt1 >= threshold ? "text-neutral-900" : "text-rose-600 font-bold")}>{formatGrade(mt1)}</span>
                        </td>
                        <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center">
                          <span className={cn(mt2 >= threshold ? "text-neutral-900" : "text-rose-600 font-bold")}>{formatGrade(mt2)}</span>
                        </td>
                        <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center">
                          <span className={cn(mt3 >= threshold ? "text-neutral-900" : "text-rose-600 font-bold")}>{formatGrade(mt3)}</span>
                        </td>
                        <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center bg-amber-50/20">
                          <span className={cn("text-sm font-black", exame >= threshold ? "text-amber-950" : "text-rose-600")}>
                            {exame > 0 ? formatGrade(exame) : '-'}
                          </span>
                        </td>
                        <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center bg-emerald-50/20">
                          <span className={cn("text-sm font-black", mfd >= threshold ? "text-emerald-950" : "text-rose-600")}>
                            {formatGrade(mfd)}
                          </span>
                        </td>
                        <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center bg-blue-50/20">
                          {isEditing ? (
                            <input 
                              type="number" 
                              min="0" max={maxScale} step="0.1"
                              value={recurso}
                              onChange={(e) => updateLocalGrade(student.id, 'REC', Number(e.target.value))}
                              className={cn("w-16 p-2 bg-white border border-blue-300 rounded-xl text-center font-black text-sm outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500", recurso >= threshold ? "text-blue-950 font-black" : "text-rose-600 font-black")}
                              title="Nota de Exame de Recurso (REC)"
                            />
                          ) : (
                            <span className={cn("text-sm font-black", recurso >= threshold ? "text-blue-950" : "text-rose-600")}>
                              {recurso > 0 ? formatGrade(recurso) : '-'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr key={student.id} className="hover:bg-neutral-50/50 transition-colors group">
                      <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-bold text-neutral-400">{index + 1}</td>
                      <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2">
                        <p className="text-sm font-black text-neutral-900">{student.name}</p>
                        <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-tighter">{student.bi}</p>
                      </td>
                      <td className="px-2 py-3 text-center">
                        {isEditing ? (
                          <input 
                            type="number" 
                            min="0" max={maxScale} step="0.1"
                            value={ac1}
                            onChange={(e) => updateLocalGrade(student.id, 'AC1', Number(e.target.value))}
                            className={cn("w-14 p-2 bg-neutral-50 border border-neutral-200 rounded-xl text-center font-black text-sm outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500", ac1 >= threshold ? "text-neutral-900" : "text-rose-600")}
                            title="Avaliação Contínua 1"
                          />
                        ) : (
                          <span className={cn("text-sm font-bold", ac1 >= threshold ? "text-neutral-900" : "text-rose-600")}>{ac1}</span>
                        )}
                      </td>
                      <td className="px-2 py-3 text-center">
                        {isEditing ? (
                          <input 
                            type="number" 
                            min="0" max={maxScale} step="0.1"
                            value={ac2}
                            onChange={(e) => updateLocalGrade(student.id, 'AC2', Number(e.target.value))}
                            className={cn("w-14 p-2 bg-neutral-50 border border-neutral-200 rounded-xl text-center font-black text-sm outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500", ac2 >= threshold ? "text-neutral-900" : "text-rose-600")}
                            title="Avaliação Contínua 2"
                          />
                        ) : (
                          <span className={cn("text-sm font-bold", ac2 >= threshold ? "text-neutral-900" : "text-rose-600")}>{ac2}</span>
                        )}
                      </td>
                      <td className="px-2 py-3 text-center">
                        {isEditing ? (
                          <input 
                            type="number" 
                            min="0" max={maxScale} step="0.1"
                            value={ac3}
                            onChange={(e) => updateLocalGrade(student.id, 'AC3', Number(e.target.value))}
                            className={cn("w-14 p-2 bg-neutral-50 border border-neutral-200 rounded-xl text-center font-black text-sm outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500", ac3 >= threshold ? "text-neutral-900" : "text-rose-600")}
                            title="Avaliação Contínua 3"
                          />
                        ) : (
                          <span className={cn("text-sm font-bold", ac3 >= threshold ? "text-neutral-900" : "text-rose-600")}>{ac3}</span>
                        )}
                      </td>
                      <td className="px-2 py-3 text-center bg-emerald-50/20">
                        {isEditing ? (
                          <input 
                            type="number" 
                            min="0" max={maxScale} step="0.1"
                            value={mac}
                            onChange={(e) => updateLocalGrade(student.id, 'MAC', Number(e.target.value))}
                            className={cn("w-16 p-2 bg-emerald-100/50 border border-emerald-300 rounded-xl text-center font-black text-sm outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500", mac >= threshold ? "text-emerald-950" : "text-rose-600")}
                            title="Média de Avaliação Contínua (MAC = (AC1+AC2+AC3)/3)"
                          />
                        ) : (
                          <span className={cn("text-sm font-black", mac >= threshold ? "text-emerald-950 font-black" : "text-rose-600 font-black")}>{mac}</span>
                        )}
                      </td>
                      <td className="px-2 py-3 text-center">
                        {exam && selectedPeriod === '3º Trimestre' ? (
                          isEditing ? (
                            <input 
                              type="number" 
                              min="0" max={maxScale} step="0.1"
                              value={exame}
                              onChange={(e) => updateLocalGrade(student.id, 'Exame', Number(e.target.value))}
                              placeholder="Exame"
                              className={cn("w-16 p-2 bg-amber-50/50 border border-amber-300 rounded-xl text-center font-black text-sm outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500", exame >= threshold ? "text-amber-950 font-black" : "text-rose-600 font-black")}
                              title="Nota de Exame Nacional"
                            />
                          ) : (
                            <span className={cn("text-sm font-black", exame >= threshold ? "text-amber-950" : "text-rose-600")}>
                              {exame > 0 ? formatGrade(exame) : '-'}
                            </span>
                          )
                        ) : (
                          isEditing ? (
                            <input 
                              type="number" 
                              min="0" max={maxScale} step="0.1"
                              value={npt}
                              onChange={(e) => updateLocalGrade(student.id, 'NPT', Number(e.target.value))}
                              className={cn("w-16 p-2 bg-neutral-50 border border-neutral-200 rounded-xl text-center font-black text-sm outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500", npt >= threshold ? "text-neutral-900" : "text-rose-600")}
                            />
                          ) : (
                            <span className={cn("text-sm font-black", npt >= threshold ? "text-neutral-900" : "text-rose-600")}>{npt}</span>
                          )
                        )}
                      </td>
                      <td className="px-2 py-3 text-center bg-blue-50/20">
                        <span className={cn(
                          "text-sm font-black",
                          mt >= threshold ? "text-blue-950 font-black" : "text-rose-600 font-black"
                        )}>{formatGrade(mt)}</span>
                      </td>
                    </tr>
                  );
                }) : summaryRows.map(({ student, mt1, mt2, mt3, examGrade, recGrade, annual, isApproved }, index) => {
                  const { threshold } = gradeScale;

                  return (
                    <tr key={student.id} className="hover:bg-neutral-50/50 transition-colors group">
                      <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center font-bold text-neutral-400">{index + 1}</td>
                      <td className="px-8 py-5">
                        <p className="text-sm font-black text-neutral-900">{student.name}</p>
                        <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-tighter">{student.bi}</p>
                      </td>
                      <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center">
                        <span className={cn(mt1 >= threshold ? "text-neutral-900" : "text-rose-600 font-bold")}>{formatGrade(mt1)}</span>
                      </td>
                      <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center">
                        <span className={cn(mt2 >= threshold ? "text-neutral-900" : "text-rose-600 font-bold")}>{formatGrade(mt2)}</span>
                      </td>
                      <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center">
                        <span className={cn(mt3 >= threshold ? "text-neutral-900" : "text-rose-600 font-bold")}>{formatGrade(mt3)}</span>
                      </td>
                      {isExam && (
                        <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center bg-amber-50/20 font-bold">
                          <span className={examGrade >= threshold ? "text-amber-950 font-black" : "text-rose-600 font-black"}>
                            {examGrade > 0 ? formatGrade(examGrade) : '-'}
                          </span>
                        </td>
                      )}
                      <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center bg-emerald-50/20">
                        <span className={cn(
                          "text-sm font-black",
                          isApproved ? "text-emerald-950 font-black" : "text-rose-600 font-black"
                        )}>{formatGrade(annual)}</span>
                      </td>
                      {isExam && (
                        <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center bg-blue-50/20 font-bold">
                          <span className={recGrade >= threshold ? "text-blue-950 font-black" : "text-rose-600 font-black"}>
                            {recGrade > 0 ? formatGrade(recGrade) : '-'}
                          </span>
                        </td>
                      )}
                      <td className="px-4 py-3 sm:px-6 sm:py-4 print:px-2 print:py-2 text-center">
                        <span className={cn(
                          "text-[10px] font-black uppercase tracking-wider px-2 py-1 rounded-md",
                          isApproved ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                        )}>
                          {isApproved ? 'Aprovado' : 'Reprovado'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        {/* Espaço de Assinaturas e Data */}
        <div className="mt-10 pt-8 border-t border-neutral-100 print:mt-6 print:pt-4 space-y-6 px-4 sm:px-6 lg:px-8 text-xs print:text-[9px]">
          <div className="flex justify-end text-neutral-800 font-bold uppercase tracking-wide">
            <span>Em _________________________, aos _____ de _________________ de 20____</span>
          </div>
          
          <div className="grid grid-cols-3 gap-6 text-center mt-6 print:grid-cols-3">
            <div className="flex flex-col items-center">
              <span className="font-black text-neutral-900 uppercase tracking-wider text-sm print:text-[10px]">O Professor</span>
              <div className="w-full max-w-[200px] border-b border-dashed border-neutral-300 mt-12 print:mt-8"></div>
              <span className="text-neutral-400 mt-2 font-medium">(Assinatura legível)</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="font-black text-neutral-900 uppercase tracking-wider text-sm print:text-[10px]">O Subdirector Pedagógico</span>
              <div className="w-full max-w-[200px] border-b border-dashed border-neutral-300 mt-12 print:mt-8"></div>
              {schoolSettings.subdirectorName && (
                <span className="font-bold text-neutral-900 uppercase mt-2 text-xs print:text-[9px]">{schoolSettings.subdirectorName}</span>
              )}
              <span className={cn("text-neutral-400 font-medium", schoolSettings.subdirectorName ? "mt-0.5" : "mt-2")}>(Assinatura legível)</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="font-black text-neutral-900 uppercase tracking-wider text-sm print:text-[10px]">O Director da Escola</span>
              <div className="w-full max-w-[200px] border-b border-dashed border-neutral-300 mt-12 print:mt-8"></div>
              {schoolSettings.directorName && (
                <span className="font-bold text-neutral-900 uppercase mt-2 text-xs print:text-[9px]">{schoolSettings.directorName}</span>
              )}
              <span className={cn("text-neutral-400 font-medium", schoolSettings.directorName ? "mt-0.5" : "mt-2")}>(Assinatura legível)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function PautaFinalView({ classes, students, grades, getGrade, schoolSettings, setSchoolSettings, onIssueCertificate, showToast, currentUser }: { 
  classes: Class[], 
  students: Student[],
  grades: Grade[],
  getGrade: (studentId: string, subjectId: string, period: string, type?: 'MAC' | 'NPT' | 'AC1' | 'AC2' | 'AC3' | 'Exame' | 'REC') => number,
  schoolSettings: SchoolSettings,
  setSchoolSettings: (s: SchoolSettings) => void,
  onIssueCertificate: (studentId: string, bulkIds?: string[]) => void,
  showToast: (message: string, type: 'success' | 'error' | 'info' | 'warning') => void,
  currentUser: any,
  schoolName?: string
}) {
  const availableClasses = useMemo(() => (
    currentUser?.role === 'Professor' && (currentUser.assignedClassIds && currentUser.assignedClassIds.length > 0)
      ? classes.filter(c => currentUser.assignedClassIds?.includes(c.id))
      : classes
  ), [classes, currentUser]);
    
  const [selectedClassId, setSelectedClassId] = useState<string>(availableClasses[0]?.id || '');
  const selectedClass = useMemo(
    () => availableClasses.find(c => c.id === selectedClassId),
    [availableClasses, selectedClassId]
  );
  const subjects = useMemo(() => getSubjectsForClass(selectedClass), [selectedClass]);
  const classStudents = useMemo(
    () => students.filter(s => s.classId === selectedClassId).sort((a, b) => a.name.localeCompare(b.name)),
    [students, selectedClassId]
  );

  const classLevel = selectedClass?.level || '';
  const isExam = useMemo(() => isExamClass(selectedClass?.level), [selectedClass?.level]);
  const { threshold } = useMemo(() => getGradeScale(classLevel), [classLevel]);

  const computedRows = useMemo(() => {
    const subjectCount = subjects.length;
    return classStudents.map((student) => {
      let sumMfd = 0;

      const subjectCells = subjects.map((subject) => {
        const s1 = calculateMT(student.id, subject, '1º Trimestre', getGrade, selectedClass?.level);
        const s2 = calculateMT(student.id, subject, '2º Trimestre', getGrade, selectedClass?.level);
        const s3 = calculateMT(student.id, subject, '3º Trimestre', getGrade, selectedClass?.level);
        const sexam = getGrade(student.id, subject, 'Exame', 'Exame') || getGrade(student.id, subject, 'Exame', 'NPT') || 0;
        const srec = getGrade(student.id, subject, 'Recurso', 'REC') || getGrade(student.id, subject, 'Recurso', 'Exame') || getGrade(student.id, subject, 'Exame', 'REC') || 0;
        const smfd = calculateAnnual(student.id, subject, getGrade, selectedClass?.level);

        sumMfd += smfd;

        return { subject, s1, s2, s3, sexam, srec, smfd };
      });

      const mfd_global = subjectCount > 0 ? sumMfd / subjectCount : 0;

      const estado = student.enrollmentStatus === 'Desistente'
        ? 'Desistente'
        : student.enrollmentStatus === 'Transferido'
        ? 'Transferido'
        : (mfd_global >= threshold ? 'Apto' : 'N/Apto');

      return {
        student,
        subjectCells,
        estado
      };
    });
  }, [classStudents, subjects, getGrade, selectedClass?.level, threshold]);

  const handleExportExcel = () => {
    if (!selectedClass) return;
    
    const data = computedRows.map(({ student, subjectCells, estado }, index) => {
      const row: any = {
        'Nº': index + 1,
        'Nome do Aluno': student.name
      };
      
      subjectCells.forEach(({ subject, s1, s2, s3, sexam, srec, smfd }) => {
        row[`${subject} - MT1`] = s1.toFixed(1);
        row[`${subject} - MT2`] = s2.toFixed(1);
        row[`${subject} - MT3`] = s3.toFixed(1);
        if (isExam) {
          row[`${subject} - Exame`] = sexam > 0 ? sexam.toFixed(1) : '-';
        }
        row[`${subject} - MFD`] = smfd.toFixed(1);
        if (isExam) {
          row[`${subject} - REC`] = srec > 0 ? srec.toFixed(1) : '-';
        }
      });
      
      row['Estado'] = estado;
      
      return row;
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Pauta Final');
    XLSX.writeFile(workbook, `Pauta_Final_${selectedClass.name.replace(/ /g, '_')}.xlsx`);
  };

  return (
    <div className="space-y-8">
      <div className="bg-white p-6 rounded-[32px] border border-neutral-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-1">
          <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Selecionar Turma</p>
          <select 
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="bg-transparent font-black text-neutral-900 outline-none appearance-none cursor-pointer"
          >
            {availableClasses.map(c => <option key={c.id} value={c.id}>{c.name} - {c.level}</option>)}
          </select>
        </div>
        <div className="flex gap-3">
          <button 
            onClick={() => {
              const aptos = computedRows.filter(r => r.estado === 'Apto').map(r => r.student);
              if (aptos.length > 0) {
                onIssueCertificate(aptos[0].id, aptos.map(s => s.id));
              } else {
                showToast('Nenhum aluno apto para emissão de certificado.', 'info');
              }
            }}
            className="bg-amber-50 text-amber-600 px-6 py-3.5 rounded-2xl font-black flex items-center justify-center gap-3 hover:bg-amber-100 transition-all active:scale-95"
          >
            <Award size={20} />
            Emitir Certificados (Aptos)
          </button>
          <button 
            onClick={() => {
              if (selectedClass) {
                generateConsolidatedPautaPDF(selectedClass, classStudents, getGrade, schoolSettings, showToast);
              }
            }}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3.5 rounded-2xl font-black flex items-center justify-center gap-2.5 transition-all active:scale-95 shadow-md shadow-emerald-200"
            title="Exportar Pauta Geral Consolidada em PDF (Matriz com MT1, MT2, MT3, Nota de Exame, REC e MFD por Disciplina)"
          >
            <FileDown size={20} />
            Pauta Consolidada (PDF)
          </button>
          <button 
            onClick={() => {
              if (selectedClass) {
                generateUnifiedClassPautasPDF(selectedClass, classStudents, getGrade, schoolSettings, showToast);
              }
            }}
            className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3.5 rounded-2xl font-black flex items-center justify-center gap-2.5 transition-all active:scale-95 shadow-md shadow-blue-200"
            title="Exportar PDF unificado contendo pautas de todas as disciplinas da turma para arquivo impresso"
          >
            <FileText size={20} />
            PDF Unificado (Arquivo Impresso)
          </button>
          <button 
            onClick={handleExportExcel}
            className="bg-emerald-50 text-emerald-600 px-6 py-3.5 rounded-2xl font-black flex items-center justify-center gap-3 hover:bg-emerald-100 transition-all active:scale-95"
          >
            <FileSpreadsheet size={20} />
            Excel
          </button>
          <button 
            onClick={() => window.print()}
            className="bg-neutral-900 text-white px-8 py-3.5 rounded-2xl font-black flex items-center justify-center gap-3 hover:bg-neutral-800 transition-all active:scale-95 shadow-xl shadow-neutral-200"
          >
            <Printer size={20} />
            Imprimir / PDF
          </button>
        </div>
      </div>

      <div className="bg-white rounded-[40px] border border-neutral-200 shadow-sm overflow-hidden p-8 sm:p-12">
        <OfficialHeader 
          settings={schoolSettings} 
          setSettings={setSchoolSettings} 
          extraInfo={{ classe: selectedClass?.level, periodo: 'Anual' }}
        />
        <div className="border-b border-neutral-100 bg-neutral-50/30 rounded-3xl p-8 mb-8">
          <div className="text-center space-y-2">
            <h2 className="text-3xl sm:text-4xl font-black text-neutral-900 tracking-tight uppercase">Pauta Final de Aproveitamento</h2>
            <div className="flex items-center justify-center gap-4 text-sm font-bold text-neutral-500 uppercase tracking-widest">
              <span>Turma: {selectedClass?.name}</span>
              <span className="w-1 h-1 bg-neutral-300 rounded-full" />
              <span>Nível: {selectedClass?.level}</span>
              <span className="w-1 h-1 bg-neutral-300 rounded-full" />
              <span>Ano Lectivo: {schoolSettings.anoLectivo}</span>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1200px]">
            <thead>
              <tr className="bg-neutral-50/50 border-b border-neutral-100">
                <th rowSpan={2} className="px-6 py-5 text-[10px] font-black text-neutral-400 uppercase tracking-widest sticky left-0 bg-neutral-50/50 z-20 border-r border-neutral-100">Aluno</th>
                {subjects.map((s, i) => (
                  <th key={`${s}-${i}`} colSpan={isExam ? 6 : 4} className="px-4 py-3 text-[10px] font-black text-neutral-400 uppercase tracking-widest text-center border-b border-r border-neutral-100">{s}</th>
                ))}
                <th rowSpan={2} className="px-6 py-5 text-[10px] font-black text-neutral-900 uppercase tracking-widest text-center border-b border-r border-neutral-100">Estado</th>
                <th rowSpan={2} className="px-6 py-5 text-[10px] font-black text-neutral-400 uppercase tracking-widest text-center border-b border-neutral-100">Acção</th>
              </tr>
              <tr className="bg-neutral-50/30 border-b border-neutral-100">
                {subjects.map((s, i) => (
                  <React.Fragment key={`${s}-sub-${i}`}>
                    <th className="px-2 py-3 text-[9px] font-black text-neutral-400 text-center border-r border-neutral-100">MT1</th>
                    <th className="px-2 py-3 text-[9px] font-black text-neutral-400 text-center border-r border-neutral-100">MT2</th>
                    <th className="px-2 py-3 text-[9px] font-black text-neutral-400 text-center border-r border-neutral-100">MT3</th>
                    {isExam && (
                      <th className="px-2 py-3 text-[9px] font-black text-amber-700 text-center border-r border-neutral-100 bg-amber-50/50">Exame</th>
                    )}
                    <th className="px-2 py-3 text-[9px] font-black text-neutral-900 text-center border-r border-neutral-100 bg-neutral-100/30">MFD</th>
                    {isExam && (
                      <th className="px-2 py-3 text-[9px] font-black text-blue-700 text-center border-r border-neutral-100 bg-blue-50/50">REC</th>
                    )}
                  </React.Fragment>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-50">
              {computedRows.map(({ student, subjectCells, estado }) => (
                <tr key={student.id} className="hover:bg-neutral-50/50 transition-colors group">
                  <td className="px-6 py-4 sticky left-0 bg-white group-hover:bg-neutral-50/50 z-10 border-r border-neutral-100">
                    <p className="text-xs font-black text-neutral-900 truncate max-w-[180px]">{student.name}</p>
                  </td>
                  {subjectCells.map(({ subject, s1, s2, s3, sexam, srec, smfd }, i) => (
                    <React.Fragment key={`${student.id}-${subject}-${i}`}>
                      <td className="px-2 py-4 text-center text-[10px] font-bold border-r border-neutral-50">
                        <span className={s1 >= threshold ? "text-neutral-900" : "text-rose-600"}>{formatGrade(s1)}</span>
                      </td>
                      <td className="px-2 py-4 text-center text-[10px] font-bold border-r border-neutral-50">
                        <span className={s2 >= threshold ? "text-neutral-900" : "text-rose-600"}>{formatGrade(s2)}</span>
                      </td>
                      <td className="px-2 py-4 text-center text-[10px] font-bold border-r border-neutral-50">
                        <span className={s3 >= threshold ? "text-neutral-900" : "text-rose-600"}>{formatGrade(s3)}</span>
                      </td>
                      {isExam && (
                        <td className="px-2 py-4 text-center text-[10px] font-black bg-amber-50/30 border-r border-neutral-50">
                          <span className={sexam >= threshold ? "text-amber-950 font-black" : "text-rose-600 font-black"}>
                            {sexam > 0 ? formatGrade(sexam) : '-'}
                          </span>
                        </td>
                      )}
                      <td className="px-2 py-4 text-center text-[10px] font-black bg-neutral-50/30 border-r border-neutral-50">
                        <span className={smfd >= threshold ? "text-neutral-900" : "text-rose-600"}>{formatGrade(smfd)}</span>
                      </td>
                      {isExam && (
                        <td className="px-2 py-4 text-center text-[10px] font-black bg-blue-50/30 border-r border-neutral-50">
                          <span className={srec >= threshold ? "text-blue-950 font-black" : "text-rose-600 font-black"}>
                            {srec > 0 ? formatGrade(srec) : '-'}
                          </span>
                        </td>
                      )}
                    </React.Fragment>
                  ))}
                  <td className="px-6 py-4 text-center">
                    <span className={cn(
                      "text-[9px] font-black uppercase tracking-tighter px-2 py-1 rounded-md inline-block min-w-[60px]",
                      estado === 'Apto' ? "bg-emerald-100 text-emerald-700" : 
                      estado === 'N/Apto' ? "bg-rose-100 text-rose-700" : 
                      "bg-neutral-100 text-neutral-600"
                    )}>
                      {estado}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-center">
                    <div className="flex items-center justify-center gap-2">
                      {estado === 'Apto' && (
                        <button 
                          onClick={() => onIssueCertificate(student.id)}
                          className="p-2 bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-100 transition-all"
                          title="Emitir Certificado"
                        >
                          <Award size={16} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Espaço de Assinaturas e Data */}
        <div className="mt-10 pt-8 border-t border-neutral-100 print:mt-6 print:pt-4 space-y-6 px-4 sm:px-6 lg:px-8 text-xs print:text-[9px]">
          <div className="flex justify-end text-neutral-800 font-bold uppercase tracking-wide">
            <span>Em _________________________, aos _____ de _________________ de 20____</span>
          </div>
          
          <div className="grid grid-cols-3 gap-6 text-center mt-6 print:grid-cols-3">
            <div className="flex flex-col items-center">
              <span className="font-black text-neutral-900 uppercase tracking-wider text-sm print:text-[10px]">O Professor</span>
              <div className="w-full max-w-[200px] border-b border-dashed border-neutral-300 mt-12 print:mt-8"></div>
              <span className="text-neutral-400 mt-2 font-medium">(Assinatura legível)</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="font-black text-neutral-900 uppercase tracking-wider text-sm print:text-[10px]">O Subdirector Pedagógico</span>
              <div className="w-full max-w-[200px] border-b border-dashed border-neutral-300 mt-12 print:mt-8"></div>
              {schoolSettings.subdirectorName && (
                <span className="font-bold text-neutral-900 uppercase mt-2 text-xs print:text-[9px]">{schoolSettings.subdirectorName}</span>
              )}
              <span className={cn("text-neutral-400 font-medium", schoolSettings.subdirectorName ? "mt-0.5" : "mt-2")}>(Assinatura legível)</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="font-black text-neutral-900 uppercase tracking-wider text-sm print:text-[10px]">O Director da Escola</span>
              <div className="w-full max-w-[200px] border-b border-dashed border-neutral-300 mt-12 print:mt-8"></div>
              {schoolSettings.directorName && (
                <span className="font-bold text-neutral-900 uppercase mt-2 text-xs print:text-[9px]">{schoolSettings.directorName}</span>
              )}
              <span className={cn("text-neutral-400 font-medium", schoolSettings.directorName ? "mt-0.5" : "mt-2")}>(Assinatura legível)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function BoletimView({ students, classes, grades, getGrade, schoolSettings, setSchoolSettings, currentUser, absences, showToast }: { 
  students: Student[],
  classes: Class[],
  grades: Grade[],
  getGrade: (studentId: string, subjectId: string, period: string, type?: 'MAC' | 'NPT' | 'AC1' | 'AC2' | 'AC3' | 'Exame' | 'REC') => number,
  schoolSettings: SchoolSettings,
  setSchoolSettings: (s: SchoolSettings) => void,
  currentUser?: SystemUser | null,
  absences?: AbsenceRecord[],
  showToast?: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void
}) {
  const [selectedStudentId, setSelectedStudentId] = useState<string>(() => {
    if (currentUser?.role === 'Aluno' && students.length > 0) {
      const s = students.find(x => x.id === currentUser.studentId || x.originStudentId === currentUser.studentId || x.name === currentUser.name);
      return s ? s.id : students[0].id;
    }
    return '';
  });
  const [viewMode, setViewMode] = useState<'single' | 'class'>('single');
  const [subsystemFilter, setSubsystemFilter] = useState<string>('Todos');
  const [classFilter, setClassFilter] = useState<string>('Todas');
  const [searchTerm, setSearchTerm] = useState('');
  const [behavior, setBehavior] = useState<string>('Bom');
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const availableSubsystems = useMemo(() => {
    const set = new Set<string>();
    classes.forEach((c) => set.add(inferClassSubsystem(c)));
    return Array.from(set);
  }, [classes]);

  const filteredClassesList = useMemo(() => {
    if (subsystemFilter === 'Todos') return classes;
    return classes.filter((c) => inferClassSubsystem(c) === subsystemFilter);
  }, [classes, subsystemFilter]);

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const sClass = classes.find((c) => c.id === s.classId);
      if (subsystemFilter !== 'Todos') {
        if (!sClass || inferClassSubsystem(sClass) !== subsystemFilter) return false;
      }
      if (classFilter !== 'Todas' && s.classId !== classFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        if (!s.name.toLowerCase().includes(q) && !(s.bi || '').toLowerCase().includes(q)) return false;
      }
      return true;
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [students, classes, subsystemFilter, classFilter, searchTerm]);

  const buildBoletimEntry = useCallback((student: Student): BoletimPdfEntry => {
    const sClass = classes.find((c) => c.id === student.classId);
    const level = sClass?.level || '';
    const subsystem = sClass ? inferClassSubsystem(sClass) : 'Ensino Geral';
    const subjects = getSubjectsForClass(sClass);
    const isExam = isExamClass(level);
    const { threshold, max: maxScale } = getGradeScale(level);

    const rows = subjects.map((subject) => {
      const mt1 = calculateMT(student.id, subject, '1º Trimestre', getGrade, level);
      const mt2 = calculateMT(student.id, subject, '2º Trimestre', getGrade, level);
      const mt3 = calculateMT(student.id, subject, '3º Trimestre', getGrade, level);
      const exame = isExam
        ? (getGrade(student.id, subject, 'Exame', 'Exame') || getGrade(student.id, subject, 'Exame', 'NPT') || 0)
        : 0;
      const rec = isExam
        ? (getGrade(student.id, subject, 'Recurso', 'REC') || getGrade(student.id, subject, 'Recurso', 'Exame') || getGrade(student.id, subject, 'Exame', 'REC') || 0)
        : 0;
      const mfd = calculateAnnual(student.id, subject, getGrade, level);
      const status = mfd >= threshold ? 'Apto' : 'N/Apto';
      return { subject, mt1, mt2, mt3, exame, rec, mfd, status };
    });

    const mfdGlobal = rows.length > 0 ? rows.reduce((acc, r) => acc + r.mfd, 0) / rows.length : 0;
    const passedCount = rows.filter((r) => r.mfd >= threshold).length;
    const finalResult = student.enrollmentStatus === 'Desistente'
      ? 'Desistente'
      : student.enrollmentStatus === 'Transferido'
      ? 'Transferido'
      : mfdGlobal >= threshold
      ? 'Apto (Aprovado)'
      : 'N/Apto (Reprovado)';

    const att = computeStudentAttendanceSummary(student.id, absences);

    return {
      student,
      sClass,
      subsystem,
      isExam,
      threshold,
      maxScale,
      rows,
      mfdGlobal,
      passedCount,
      finalResult,
      attendanceLabel: att.label,
      attendanceDetail: att.detail,
      behavior,
    };
  }, [classes, getGrade, absences, behavior]);

  const targetStudents = useMemo(() => {
    if (viewMode === 'class' && classFilter !== 'Todas') {
      return filteredStudents;
    }
    const found = students.find((s) => s.id === selectedStudentId);
    return found ? [found] : [];
  }, [viewMode, classFilter, filteredStudents, students, selectedStudentId]);

  const activeEntries = useMemo(() => targetStudents.map(buildBoletimEntry), [targetStudents, buildBoletimEntry]);

  const handleExportExcel = () => {
    const primary = activeEntries[0];
    if (!primary) return;

    const data = primary.rows.map((r, idx) => {
      const base: Record<string, string | number> = {
        'Nº': idx + 1,
        'Disciplina': r.subject,
        '1º Trimestre': r.mt1,
        '2º Trimestre': r.mt2,
        '3º Trimestre': r.mt3,
      };
      if (primary.isExam) {
        base['Exame'] = r.exame && r.exame > 0 ? r.exame : '-';
        base['REC'] = r.rec && r.rec > 0 ? r.rec : '-';
      }
      base['MFD'] = r.mfd;
      base['Observação'] = r.status;
      return base;
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Boletim');
    XLSX.writeFile(workbook, `Boletim_${primary.student.name.replace(/ /g, '_')}.xlsx`);
  };

  const handleDownloadA4Pdf = async () => {
    if (activeEntries.length === 0) return;
    setIsExportingPdf(true);
    try {
      const insignia = await loadAngolaInsignia(schoolSettings?.logoBase64);
      const clsName = classFilter !== 'Todas'
        ? (classes.find((c) => c.id === classFilter)?.name || 'Turma').replace(/\s+/g, '_')
        : activeEntries[0].student.name.replace(/\s+/g, '_');
      const filename = viewMode === 'class'
        ? `Boletins_A4_${clsName}.pdf`
        : `Boletim_A4_${activeEntries[0].student.name.replace(/\s+/g, '_')}.pdf`;
      generateBoletinsA4PDF(activeEntries, schoolSettings, insignia, filename);
      showToast?.('Boletim em folha branca A4 exportado em PDF com sucesso!', 'success');
    } catch (err) {
      console.error(err);
      showToast?.('Erro ao gerar o PDF do boletim A4.', 'error');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const renderBoletimSheet = (entry: BoletimPdfEntry, idx: number) => {
    const { student, sClass, subsystem, isExam, threshold, maxScale, rows, mfdGlobal, passedCount, finalResult, attendanceLabel, attendanceDetail } = entry;
    const isApproved = mfdGlobal >= threshold && student.enrollmentStatus !== 'Desistente' && student.enrollmentStatus !== 'Transferido';

    return (
      <div
        key={student.id}
        className={cn(
          'a4-white-sheet bg-white text-neutral-900 border border-neutral-300 p-8 sm:p-10 flex flex-col justify-between',
          idx < activeEntries.length - 1 ? 'a4-page-break mb-8 print:mb-0' : ''
        )}
      >
        <div>
          {/* Cabeçalho Institucional em Papel Branco */}
          <div className="flex flex-col items-center text-center border-b-2 border-neutral-800 pb-4 mb-5">
            <img
              src={schoolSettings.logoBase64 || ANGOLA_INSIGNIA_URL}
              alt="Insígnia da República de Angola"
              className="w-14 h-14 object-contain mb-1.5"
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = ANGOLA_INSIGNIA_FALLBACK;
              }}
            />
            <p className="text-[11px] font-bold uppercase tracking-widest text-neutral-800">
              {schoolSettings.republica || 'República de Angola'}
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-600">
              {schoolSettings.direccaoMunicipal || 'Ministério da Educação'}
            </p>
            <h2 className="w-full text-center text-base font-black uppercase tracking-wide text-neutral-900 mt-0.5">
              {schoolSettings.nomeEscola || 'Instituição de Ensino'}
            </h2>
            <div className="mt-2.5 px-5 py-1 border border-neutral-800 bg-neutral-50">
              <span className="text-xs font-black uppercase tracking-widest text-neutral-900">
                Boletim de Notas Individual • Ano Lectivo {schoolSettings.anoLectivo}
              </span>
            </div>
          </div>

          {/* Ficha Completa do Aluno */}
          <div className="border border-neutral-300 bg-neutral-50 p-4 mb-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 pb-3 mb-3">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Nome Completo do Aluno</p>
                <h3 className="text-lg font-black uppercase tracking-tight text-neutral-900">{student.name}</h3>
              </div>
              <div className="text-right">
                <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Bilhete de Identidade (BI)</p>
                <p className="text-sm font-black text-neutral-900 font-mono">{student.bi || 'N/D'}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-500">Turma / Sala</p>
                <p className="font-bold text-neutral-900">{sClass?.name || 'N/D'} {sClass?.room ? `(Sala ${sClass.room})` : ''}</p>
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-500">Classe / Nível</p>
                <p className="font-bold text-neutral-900">{sClass?.level || 'N/D'}</p>
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-500">Subsistema</p>
                <p className="font-bold text-neutral-900">{subsystem}</p>
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-500">Período / Turno</p>
                <p className="font-bold text-neutral-900">{sClass?.shift || 'N/D'}</p>
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-500">Data de Nascimento</p>
                <p className="font-bold text-neutral-900">{formatDatePT(student.birthDate)}</p>
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-500">Género</p>
                <p className="font-bold text-neutral-900">{student.gender === 'M' ? 'Masculino' : 'Feminino'}</p>
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-500">Encarregado</p>
                <p className="font-bold text-neutral-900 truncate">{student.guardianName || 'N/D'}</p>
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-500">Contacto / Situação</p>
                <p className="font-bold text-neutral-900">{student.guardianPhone || 'N/D'} • {student.enrollmentStatus}</p>
              </div>
            </div>
            {sClass?.course && sClass.course !== 'Geral' && (
              <div className="mt-2 pt-2 border-t border-neutral-200 text-xs">
                <span className="text-[9px] font-bold uppercase tracking-wider text-neutral-500 mr-2">Curso / Área:</span>
                <span className="font-bold text-neutral-900">{sClass.course}</span>
              </div>
            )}
          </div>

          {/* Tabela Oficial de Classificações */}
          <div className="border border-neutral-400 mb-5 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-neutral-100 border-b border-neutral-400 text-[10px] font-black uppercase tracking-wider text-neutral-800">
                  <th className="px-2.5 py-2.5 border-r border-neutral-300 text-center w-9">Nº</th>
                  <th className="px-3 py-2.5 border-r border-neutral-300">Disciplina</th>
                  <th className="px-2.5 py-2.5 border-r border-neutral-300 text-center">1º Trim</th>
                  <th className="px-2.5 py-2.5 border-r border-neutral-300 text-center">2º Trim</th>
                  <th className="px-2.5 py-2.5 border-r border-neutral-300 text-center">3º Trim</th>
                  {isExam && (
                    <>
                      <th className="px-2.5 py-2.5 border-r border-neutral-300 text-center">Exame</th>
                      <th className="px-2.5 py-2.5 border-r border-neutral-300 text-center">REC</th>
                    </>
                  )}
                  <th className="px-2.5 py-2.5 border-r border-neutral-300 text-center bg-neutral-100">MFD</th>
                  <th className="px-3 py-2.5 text-center">Situação</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, rIdx) => (
                  <tr key={`${r.subject}-${rIdx}`} className="border-b border-neutral-200 last:border-b-0 text-xs">
                    <td className="px-2.5 py-2 border-r border-neutral-200 text-center font-semibold text-neutral-600">{rIdx + 1}</td>
                    <td className="px-3 py-2 border-r border-neutral-200 font-bold text-neutral-900">{r.subject}</td>
                    <td className={cn('px-2.5 py-2 border-r border-neutral-200 text-center font-bold', r.mt1 >= threshold ? 'text-neutral-900' : 'text-rose-700')}>
                      {formatGrade(r.mt1)}
                    </td>
                    <td className={cn('px-2.5 py-2 border-r border-neutral-200 text-center font-bold', r.mt2 >= threshold ? 'text-neutral-900' : 'text-rose-700')}>
                      {formatGrade(r.mt2)}
                    </td>
                    <td className={cn('px-2.5 py-2 border-r border-neutral-200 text-center font-bold', r.mt3 >= threshold ? 'text-neutral-900' : 'text-rose-700')}>
                      {formatGrade(r.mt3)}
                    </td>
                    {isExam && (
                      <>
                        <td className={cn('px-2.5 py-2 border-r border-neutral-200 text-center font-bold', !r.exame || r.exame >= threshold ? 'text-neutral-900' : 'text-rose-700')}>
                          {r.exame && r.exame > 0 ? formatGrade(r.exame) : '-'}
                        </td>
                        <td className={cn('px-2.5 py-2 border-r border-neutral-200 text-center font-bold', !r.rec || r.rec >= threshold ? 'text-neutral-900' : 'text-rose-700')}>
                          {r.rec && r.rec > 0 ? formatGrade(r.rec) : '-'}
                        </td>
                      </>
                    )}
                    <td className={cn('px-2.5 py-2 border-r border-neutral-200 text-center font-black bg-neutral-50', r.mfd >= threshold ? 'text-neutral-900' : 'text-rose-700')}>
                      {formatGrade(r.mfd)}
                    </td>
                    <td className={cn('px-3 py-2 text-center font-black uppercase text-[10px]', r.status === 'Apto' ? 'text-emerald-700' : 'text-rose-700')}>
                      {r.status}
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={isExam ? 9 : 7} className="px-4 py-6 text-center text-xs text-neutral-500">
                      Nenhuma disciplina associada à turma deste aluno.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Quadro Resumo de Aproveitamento e Assiduidade */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            <div className="p-3 border border-neutral-300 bg-neutral-50">
              <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Média Geral Anual</p>
              <p className="text-lg font-black text-neutral-900 mt-0.5">{mfdGlobal.toFixed(1)} <span className="text-xs font-bold text-neutral-500">/ {maxScale}</span></p>
              <p className="text-[10px] font-semibold text-neutral-600">{passedCount} de {rows.length} positivas</p>
            </div>
            <div className="p-3 border border-neutral-300 bg-neutral-50">
              <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Resultado Final</p>
              <p className={cn('text-sm font-black uppercase mt-1', isApproved ? 'text-emerald-700' : 'text-rose-700')}>
                {finalResult}
              </p>
              <p className="text-[10px] font-semibold text-neutral-600">Mínimo: {threshold} val.</p>
            </div>
            <div className="p-3 border border-neutral-300 bg-neutral-50">
              <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Assiduidade Real</p>
              <p className="text-lg font-black text-neutral-900 mt-0.5">{attendanceLabel}</p>
              <p className="text-[10px] font-semibold text-neutral-600">{attendanceDetail}</p>
            </div>
            <div className="p-3 border border-neutral-300 bg-neutral-50">
              <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Comportamento</p>
              <p className="text-lg font-black text-neutral-900 mt-0.5">{entry.behavior}</p>
              <p className="text-[10px] font-semibold text-neutral-600">Conduta Escolar</p>
            </div>
          </div>
        </div>

        {/* Rodapé e Assinaturas */}
        <div className="pt-4 border-t border-neutral-300 text-xs">
          <div className="flex justify-between items-center text-[10px] text-neutral-600 font-semibold mb-6">
            <span>Escala de Avaliação: 0 a {maxScale} valores (Mínimo de aprovação: {threshold} val.)</span>
            <span>Emitido em {formatLongDatePT(new Date())}</span>
          </div>

          <div className="grid grid-cols-3 gap-6 text-center">
            <div className="flex flex-col items-center">
              <span className="font-bold text-neutral-900 uppercase text-[10px] tracking-wide">O Director de Turma / Professor</span>
              <div className="w-full max-w-[170px] border-b border-neutral-500 mt-10"></div>
              <span className="text-neutral-500 mt-1.5 text-[9px]">(Assinatura legível)</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="font-bold text-neutral-900 uppercase text-[10px] tracking-wide">O Subdirector Pedagógico</span>
              <div className="w-full max-w-[170px] border-b border-neutral-500 mt-10"></div>
              {schoolSettings.subdirectorName && (
                <span className="font-bold text-neutral-900 uppercase mt-1.5 text-[10px]">{schoolSettings.subdirectorName}</span>
              )}
              <span className="text-neutral-500 text-[9px]">(Assinatura e carimbo)</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="font-bold text-neutral-900 uppercase text-[10px] tracking-wide">O Director da Escola</span>
              <div className="w-full max-w-[170px] border-b border-neutral-500 mt-10"></div>
              {schoolSettings.directorName && (
                <span className="font-bold text-neutral-900 uppercase mt-1.5 text-[10px]">{schoolSettings.directorName}</span>
              )}
              <span className="text-neutral-500 text-[9px]">(Assinatura e carimbo)</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {activeEntries.length === 0 ? (
        <div className="bg-white p-6 sm:p-8 rounded-[32px] border border-neutral-200 shadow-sm max-w-3xl mx-auto no-print">
          {currentUser?.role === 'Aluno' && students.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-neutral-500 font-medium">Ainda não está associado a nenhum registo de aluno. Por favor, contacte a secretaria.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                <div>
                  <h3 className="text-2xl font-black text-neutral-900">Boletins em Folha Branca A4</h3>
                  <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest mt-1">
                    Seleccione um aluno ou uma turma inteira para visualizar e imprimir em A4
                  </p>
                </div>
                {classFilter !== 'Todas' && filteredStudents.length > 0 && currentUser?.role !== 'Aluno' && (
                  <button
                    onClick={() => {
                      setViewMode('class');
                    }}
                    className="bg-neutral-900 text-white px-5 py-3 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 hover:bg-neutral-800 transition-all"
                  >
                    <Printer size={16} />
                    Ver Turma em A4 ({filteredStudents.length})
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                <div>
                  <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest block mb-1">Subsistema</label>
                  <select
                    value={subsystemFilter}
                    onChange={(e) => {
                      setSubsystemFilter(e.target.value);
                      setClassFilter('Todas');
                    }}
                    className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-2xl text-xs font-bold outline-none focus:border-emerald-500"
                  >
                    <option value="Todos">Todos os Subsistemas</option>
                    {availableSubsystems.map((sub) => (
                      <option key={sub} value={sub}>{sub}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest block mb-1">Turma</label>
                  <select
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-2xl text-xs font-bold outline-none focus:border-emerald-500"
                  >
                    <option value="Todas">Todas as Turmas</option>
                    {filteredClassesList.map((c) => (
                      <option key={c.id} value={c.id}>{c.name} • {c.level}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="relative mb-6">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={20} />
                <input
                  type="text"
                  placeholder="Pesquisar por nome ou BI do aluno..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-12 pr-4 py-3.5 bg-neutral-50 border border-neutral-200 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
                />
              </div>

              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-2">
                {filteredStudents.map((student) => {
                  const sCls = classes.find((c) => c.id === student.classId);
                  return (
                    <button
                      key={student.id}
                      onClick={() => {
                        setViewMode('single');
                        setSelectedStudentId(student.id);
                      }}
                      className="w-full p-4 flex items-center justify-between bg-neutral-50 hover:bg-emerald-50 border border-neutral-100 rounded-2xl transition-all group"
                    >
                      <div className="text-left">
                        <p className="text-sm font-black text-neutral-900 group-hover:text-emerald-700">{student.name}</p>
                        <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest">
                          {student.bi} {sCls ? `• ${sCls.name} (${sCls.level})` : ''}
                        </p>
                      </div>
                      <ChevronRight size={18} className="text-neutral-300 group-hover:text-emerald-600 group-hover:translate-x-1 transition-all" />
                    </button>
                  );
                })}
                {filteredStudents.length === 0 && (
                  <p className="text-center py-8 text-xs font-bold text-neutral-400 uppercase tracking-widest">
                    Nenhum aluno encontrado com os filtros aplicados.
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-neutral-200 shadow-sm no-print">
            <div className="flex items-center gap-3">
              {currentUser?.role !== 'Aluno' && (
                <button
                  onClick={() => {
                    setSelectedStudentId('');
                    setViewMode('single');
                  }}
                  className="flex items-center gap-2 text-neutral-600 font-bold hover:text-neutral-900 transition-colors px-3 py-2 rounded-xl hover:bg-neutral-100"
                >
                  <ChevronRight className="rotate-180" size={18} />
                  Voltar à Pesquisa
                </button>
              )}
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-neutral-400">Comportamento:</span>
                <select
                  value={behavior}
                  onChange={(e) => setBehavior(e.target.value)}
                  className="px-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                >
                  <option value="Muito Bom">Muito Bom</option>
                  <option value="Bom">Bom</option>
                  <option value="Suficiente">Suficiente</option>
                  <option value="Regular">Regular</option>
                  <option value="Insuficiente">Insuficiente</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {viewMode === 'single' && (
                <button
                  onClick={handleExportExcel}
                  className="bg-emerald-50 text-emerald-700 px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 hover:bg-emerald-100 transition-all"
                >
                  <FileSpreadsheet size={16} />
                  Excel
                </button>
              )}
              <button
                onClick={handleDownloadA4Pdf}
                disabled={isExportingPdf}
                className="bg-emerald-600 text-white px-5 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 hover:bg-emerald-700 transition-all shadow-sm disabled:opacity-50"
              >
                <FileDown size={16} />
                {isExportingPdf ? 'A gerar PDF...' : `Baixar PDF (A4 Branco${activeEntries.length > 1 ? ` - ${activeEntries.length}` : ''})`}
              </button>
              <button
                onClick={() => window.print()}
                className="bg-neutral-900 text-white px-6 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 hover:bg-neutral-800 transition-all shadow-sm"
              >
                <Printer size={16} />
                Imprimir A4
              </button>
            </div>
          </div>

          <div className="overflow-x-auto pb-6 print:overflow-visible print:pb-0">
            {activeEntries.map((entry, idx) => renderBoletimSheet(entry, idx))}
          </div>
        </div>
      )}
    </div>
  );
}

function CertificatesView({ students, classes, templates, onUpdateTemplates, schoolSettings, initialStudentId, initialTab, initialBulkIds, getGrade, showToast, schoolSubsystems }: {
  students: Student[],
  classes: Class[],
  templates: CertificateTemplate[],
  onUpdateTemplates?: (t: CertificateTemplate[]) => void,
  schoolSettings: SchoolSettings,
  initialStudentId?: string,
  initialTab?: 'list' | 'editor' | 'issue',
  initialBulkIds?: string[],
  getGrade: (studentId: string, subjectId: string, period: string, type?: 'MAC' | 'NPT' | 'AC1' | 'AC2' | 'AC3' | 'Exame' | 'REC') => number,
  showToast?: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void,
  schoolSubsystems?: AngolanEducationSubsystem[]
}) {
  const [activeTab, setActiveTab] = useState<'list' | 'editor' | 'issue'>(initialTab || 'issue');
  const [selectedTemplate, setSelectedTemplate] = useState<CertificateTemplate | null>(templates[0] || null);
  const [preselectedStudentId, setPreselectedStudentId] = useState<string>(initialStudentId || '');
  const [bulkIds, setBulkIds] = useState<string[]>(initialBulkIds || []);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
    if (initialStudentId) setPreselectedStudentId(initialStudentId);
    if (initialBulkIds) setBulkIds(initialBulkIds);
  }, [initialTab, initialStudentId, initialBulkIds]);

  const handleDeleteTemplate = (id: string) => {
    onUpdateTemplates?.(templates.filter((t) => t.id !== id));
  };

  return (
    <div className="space-y-6">
      {/* Navegação de Certificados */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-3 rounded-2xl border border-neutral-200 shadow-sm no-print">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveTab('issue')}
            className={cn(
              'px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all',
              activeTab === 'issue' ? 'bg-neutral-900 text-white shadow-sm' : 'text-neutral-600 hover:bg-neutral-100'
            )}
          >
            <Award size={16} />
            Certificado Oficial A4 (Branco)
          </button>
          <button
            onClick={() => setActiveTab('list')}
            className={cn(
              'px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all',
              activeTab === 'list' ? 'bg-neutral-900 text-white shadow-sm' : 'text-neutral-600 hover:bg-neutral-100'
            )}
          >
            <FileText size={16} />
            Modelos Personalizados ({templates.length})
          </button>
          <button
            onClick={() => {
              setSelectedTemplate(null);
              setActiveTab('editor');
            }}
            className={cn(
              'px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all',
              activeTab === 'editor' ? 'bg-emerald-600 text-white shadow-sm' : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
            )}
          >
            <Plus size={16} />
            Criar Modelo Customizado
          </button>
        </div>
      </div>

      {activeTab === 'list' && (
        <div className="space-y-6 no-print">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-2xl font-black text-neutral-900 tracking-tight">Modelos Personalizados</h3>
              <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest mt-1">Gira modelos customizados com imagem de fundo opcional</p>
            </div>
            <button
              onClick={() => {
                setSelectedTemplate(null);
                setActiveTab('editor');
              }}
              className="bg-emerald-600 text-white px-6 py-3 rounded-2xl font-black flex items-center gap-2 shadow-lg shadow-emerald-100 hover:bg-emerald-700 transition-all active:scale-95"
            >
              <Plus size={20} />
              Novo Modelo
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {templates.map((template) => (
              <div key={template.id} className="bg-white p-6 rounded-[32px] border border-neutral-200 shadow-sm hover:shadow-md transition-all group">
                <div className="aspect-[1.414/1] bg-neutral-100 rounded-2xl mb-4 overflow-hidden border border-neutral-100 relative">
                  <img src={template.backgroundImage} alt={template.name} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <button
                      onClick={() => {
                        setSelectedTemplate(template);
                        setActiveTab('issue');
                      }}
                      className="p-3 bg-white text-emerald-600 rounded-xl hover:bg-emerald-50 transition-all"
                      title="Emitir Certificado"
                    >
                      <Award size={20} />
                    </button>
                    <button
                      onClick={() => {
                        setSelectedTemplate(template);
                        setActiveTab('editor');
                      }}
                      className="p-3 bg-white text-blue-600 rounded-xl hover:bg-blue-50 transition-all"
                      title="Editar Modelo"
                    >
                      <Edit size={20} />
                    </button>
                    <button
                      onClick={() => handleDeleteTemplate(template.id)}
                      className="p-3 bg-white text-rose-600 rounded-xl hover:bg-rose-50 transition-all"
                      title="Eliminar"
                    >
                      <Trash2 size={20} />
                    </button>
                  </div>
                </div>
                <h4 className="font-black text-neutral-900">{template.name}</h4>
                <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mt-1">{template.fields.length} campos configurados</p>
              </div>
            ))}
            {templates.length === 0 && (
              <div className="col-span-full py-16 text-center bg-white rounded-[32px] border border-dashed border-neutral-200">
                <Award size={44} className="text-neutral-200 mx-auto mb-3" />
                <p className="text-neutral-500 font-bold uppercase tracking-widest text-xs">
                  Nenhum modelo customizado guardado — o Certificado Oficial A4 (Folha Branca) já está disponível na primeira aba!
                </p>
                <button
                  onClick={() => setActiveTab('issue')}
                  className="mt-4 bg-neutral-900 text-white px-5 py-2.5 rounded-xl text-xs font-black hover:bg-neutral-800 transition-all"
                >
                  Ir para Emissão Oficial A4
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'editor' && (
        <TemplateEditor
          template={selectedTemplate}
          onSave={(t) => {
            if (selectedTemplate) {
              onUpdateTemplates?.(templates.map((item) => (item.id === t.id ? t : item)));
            } else {
              onUpdateTemplates?.([...templates, t]);
            }
            setActiveTab('list');
          }}
          onCancel={() => setActiveTab('list')}
        />
      )}

      {activeTab === 'issue' && (
        <CertificateIssuer
          template={selectedTemplate}
          students={students}
          classes={classes}
          schoolSettings={schoolSettings}
          onBack={() => setActiveTab('list')}
          initialStudentId={preselectedStudentId}
          initialBulkIds={bulkIds}
          getGrade={getGrade}
          showToast={showToast}
          schoolSubsystems={schoolSubsystems}
        />
      )}
    </div>
  );
}

function TemplateEditor({ template, onSave, onCancel }: {
  template: CertificateTemplate | null,
  onSave: (t: CertificateTemplate) => void,
  onCancel: () => void
}) {
  const [name, setName] = useState(template?.name || '');
  const [backgroundImage, setBackgroundImage] = useState(template?.backgroundImage || '');
  const [fields, setFields] = useState(template?.fields || []);
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setBackgroundImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const addField = (type: CertificateTemplate['fields'][0]['type']) => {
    const newField: CertificateTemplate['fields'][0] = {
      id: Math.random().toString(36).substr(2, 9),
      type,
      label: type === 'custom' ? 'Novo Texto' : 
             type === 'studentName' ? 'Nome do Aluno' :
             type === 'className' ? 'Turma' :
             type === 'level' ? 'Classe' : 
             type === 'date' ? 'Data' :
             type === 'gradeSubject' ? 'Nota de Matemática' :
             type === 'gradeAverage' ? 'Média de Notas' : 'Resultado Final',
      x: 50,
      y: 50,
      fontSize: 24,
      fontWeight: 'bold',
      color: '#000000',
      text: type === 'custom' ? 'Texto Personalizado' : 
            type === 'gradeSubject' ? 'Matemática' : undefined
    };
    setFields([...fields, newField]);
    setSelectedFieldId(newField.id);
  };

  const updateField = (id: string, updates: Partial<CertificateTemplate['fields'][0]>) => {
    setFields(fields.map(f => f.id === id ? { ...f, ...updates } : f));
  };

  const removeField = (id: string) => {
    setFields(fields.filter(f => f.id !== id));
    if (selectedFieldId === id) setSelectedFieldId(null);
  };

  return (
    <div className="bg-white rounded-[40px] border border-neutral-200 shadow-sm overflow-hidden flex flex-col lg:flex-row min-h-[800px]">
      {/* Sidebar Editor */}
      <div className="w-full lg:w-80 border-r border-neutral-100 flex flex-col bg-neutral-50/50">
        <div className="p-6 border-b border-neutral-100 bg-white">
          <h4 className="text-lg font-black text-neutral-900 tracking-tight">Configurar Modelo</h4>
          <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mt-1">Desenhe o seu certificado</p>
        </div>
        
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="space-y-2">
            <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Nome do Modelo</label>
            <input 
              type="text" 
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Certificado de Mérito"
              className="w-full p-3 bg-white border border-neutral-200 rounded-xl text-sm font-bold outline-none focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500 transition-all"
            />
          </div>

          {!backgroundImage ? (
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Fundo do Certificado</label>
              <label className="flex flex-col items-center justify-center w-full h-32 bg-white border-2 border-dashed border-neutral-200 rounded-2xl cursor-pointer hover:bg-neutral-50 transition-all group">
                <Upload className="text-neutral-300 group-hover:text-emerald-500 transition-colors" size={24} />
                <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mt-2">Upload Imagem</span>
                <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              </label>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Dados Gerais</label>
                  <div className="flex gap-1">
                    <button onClick={() => addField('studentName')} className="p-1.5 bg-white border border-neutral-200 rounded-lg text-neutral-600 hover:text-emerald-600 transition-all" title="Nome do Aluno"><Users size={14} /></button>
                    <button onClick={() => addField('className')} className="p-1.5 bg-white border border-neutral-200 rounded-lg text-neutral-600 hover:text-emerald-600 transition-all" title="Turma"><Layers size={14} /></button>
                    <button onClick={() => addField('date')} className="p-1.5 bg-white border border-neutral-200 rounded-lg text-neutral-600 hover:text-emerald-600 transition-all" title="Data"><CalendarDays size={14} /></button>
                    <button onClick={() => addField('custom')} className="p-1.5 bg-white border border-neutral-200 rounded-lg text-neutral-600 hover:text-emerald-600 transition-all" title="Texto Fixo"><FileText size={14} /></button>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-neutral-100 pt-3">
                  <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Notas (Pauta/Boletim)</label>
                  <div className="flex gap-1">
                    <button onClick={() => addField('gradeSubject')} className="p-1.5 bg-white border border-neutral-200 rounded-lg text-neutral-600 hover:text-emerald-600 transition-all" title="Nota de Disciplina"><BookOpen size={14} /></button>
                    <button onClick={() => addField('gradeAverage')} className="p-1.5 bg-white border border-neutral-200 rounded-lg text-neutral-600 hover:text-emerald-600 transition-all" title="Média Anual"><TrendingUp size={14} /></button>
                    <button onClick={() => addField('gradeResult')} className="p-1.5 bg-white border border-neutral-200 rounded-lg text-neutral-600 hover:text-emerald-600 transition-all" title="Resultado Final"><Award size={14} /></button>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {fields.map(field => (
                  <button 
                    key={field.id}
                    onClick={() => setSelectedFieldId(field.id)}
                    className={cn(
                      "w-full p-3 flex items-center justify-between rounded-xl border transition-all text-left",
                      selectedFieldId === field.id ? "bg-emerald-50 border-emerald-200" : "bg-white border-neutral-100 hover:border-neutral-200"
                    )}
                  >
                    <div>
                      <p className="text-xs font-black text-neutral-900">{field.label}</p>
                      <p className="text-[9px] font-bold text-neutral-400 uppercase tracking-tighter">X: {Math.round(field.x)}% Y: {Math.round(field.y)}%</p>
                    </div>
                    <button onClick={(e) => { e.stopPropagation(); removeField(field.id); }} className="text-neutral-300 hover:text-rose-600 transition-colors"><Trash2 size={14} /></button>
                  </button>
                ))}
              </div>

              {selectedFieldId && (
                <div className="p-4 bg-white border border-neutral-100 rounded-2xl space-y-4 animate-in fade-in slide-in-from-bottom-2">
                  <div className="flex items-center justify-between mb-2">
                    <h5 className="text-[10px] font-black text-emerald-600 uppercase tracking-widest">Propriedades</h5>
                    <button onClick={() => setSelectedFieldId(null)} className="text-neutral-400 hover:text-neutral-900"><X size={14} /></button>
                  </div>
                  
                  {fields.find(f => f.id === selectedFieldId)?.type === 'custom' && (
                    <div className="space-y-1">
                      <label className="text-[9px] font-black text-neutral-400 uppercase tracking-widest ml-1">Texto</label>
                      <input 
                        type="text" 
                        value={fields.find(f => f.id === selectedFieldId)?.text || ''}
                        onChange={(e) => updateField(selectedFieldId, { text: e.target.value })}
                        className="w-full p-2 bg-neutral-50 border border-neutral-200 rounded-lg text-xs font-bold outline-none"
                      />
                    </div>
                  )}

                  {fields.find(f => f.id === selectedFieldId)?.type === 'gradeSubject' && (
                    <div className="space-y-1">
                      <label className="text-[9px] font-black text-neutral-400 uppercase tracking-widest ml-1">Disciplina (Pauta/Boletim)</label>
                      <input 
                        type="text" 
                        value={fields.find(f => f.id === selectedFieldId)?.text || ''}
                        onChange={(e) => updateField(selectedFieldId, { 
                          text: e.target.value,
                          label: `Nota de ${e.target.value}`
                        })}
                        placeholder="Ex: Matemática, Física"
                        className="w-full p-2 bg-neutral-50 border border-neutral-200 rounded-lg text-xs font-bold outline-none"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[9px] font-black text-neutral-400 uppercase tracking-widest ml-1">Tamanho Fonte</label>
                      <input 
                        type="number" 
                        value={fields.find(f => f.id === selectedFieldId)?.fontSize || 24}
                        onChange={(e) => updateField(selectedFieldId, { fontSize: Number(e.target.value) })}
                        className="w-full p-2 bg-neutral-50 border border-neutral-200 rounded-lg text-xs font-bold outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] font-black text-neutral-400 uppercase tracking-widest ml-1">Cor</label>
                      <input 
                        type="color" 
                        value={fields.find(f => f.id === selectedFieldId)?.color || '#000000'}
                        onChange={(e) => updateField(selectedFieldId, { color: e.target.value })}
                        className="w-full h-8 p-1 bg-neutral-50 border border-neutral-200 rounded-lg outline-none cursor-pointer"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[9px] font-black text-neutral-400 uppercase tracking-widest ml-1">Peso da Fonte</label>
                    <select 
                      value={fields.find(f => f.id === selectedFieldId)?.fontWeight || 'bold'}
                      onChange={(e) => updateField(selectedFieldId, { fontWeight: e.target.value })}
                      className="w-full p-2 bg-neutral-50 border border-neutral-200 rounded-lg text-xs font-bold outline-none"
                    >
                      <option value="normal">Normal</option>
                      <option value="medium">Médio</option>
                      <option value="bold">Negrito</option>
                      <option value="black">Preto (Extra Negrito)</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="p-6 border-t border-neutral-100 bg-white flex gap-3">
          <button onClick={onCancel} className="flex-1 py-3 text-neutral-500 font-bold hover:text-neutral-900 transition-colors text-sm">Cancelar</button>
          <button 
            onClick={() => onSave({ id: template?.id || Math.random().toString(36).substr(2, 9), name, backgroundImage, fields })}
            disabled={!name || !backgroundImage}
            className="flex-1 py-3 bg-emerald-600 text-white rounded-xl font-black text-sm shadow-lg shadow-emerald-100 hover:bg-emerald-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Guardar
          </button>
        </div>
      </div>

      {/* Canvas Preview */}
      <div className="flex-1 bg-neutral-100 p-8 flex items-center justify-center overflow-hidden relative">
        {!backgroundImage ? (
          <div className="text-center">
            <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm">
              <Upload className="text-neutral-300" size={32} />
            </div>
            <p className="text-neutral-400 font-bold uppercase tracking-widest text-xs">Aguardando upload do modelo...</p>
          </div>
        ) : (
          <div 
            className="relative bg-white shadow-2xl border border-neutral-200 overflow-hidden"
            style={{ 
              width: '100%', 
              maxWidth: '800px', 
              aspectRatio: '1.414/1',
              backgroundImage: `url(${backgroundImage})`,
              backgroundSize: 'contain',
              backgroundRepeat: 'no-repeat',
              backgroundPosition: 'center'
            }}
            onClick={(e) => {
              if (selectedFieldId) {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = ((e.clientX - rect.left) / rect.width) * 100;
                const y = ((e.clientY - rect.top) / rect.height) * 100;
                updateField(selectedFieldId, { x, y });
              }
            }}
          >
            {fields.map(field => (
              <div 
                key={field.id}
                className={cn(
                  "absolute cursor-move select-none whitespace-nowrap px-2 py-1 rounded border border-transparent transition-all",
                  selectedFieldId === field.id ? "border-emerald-500 bg-emerald-500/10 ring-2 ring-emerald-500/20" : "hover:border-neutral-300"
                )}
                style={{ 
                  left: `${field.x}%`, 
                  top: `${field.y}%`, 
                  transform: 'translate(-50%, -50%)',
                  fontSize: `${field.fontSize}px`,
                  fontWeight: field.fontWeight,
                  color: field.color,
                  fontFamily: 'serif'
                }}
                onClick={(e) => { e.stopPropagation(); setSelectedFieldId(field.id); }}
              >
                {field.type === 'custom' ? field.text : field.label}
              </div>
            ))}
          </div>
        )}
        <div className="absolute bottom-6 right-6 bg-neutral-900/80 backdrop-blur text-white px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest">
          Clique no campo e depois no certificado para posicionar
        </div>
      </div>
    </div>
  );
}

function CertificateIssuer({ template, students, classes, schoolSettings, onBack, initialStudentId, initialBulkIds, getGrade, showToast, schoolSubsystems }: {
  template: CertificateTemplate | null,
  students: Student[],
  classes: Class[],
  schoolSettings: SchoolSettings,
  onBack: () => void,
  initialStudentId?: string,
  initialBulkIds?: string[],
  getGrade: (studentId: string, subjectId: string, period: string, type?: 'MAC' | 'NPT' | 'AC1' | 'AC2' | 'AC3' | 'Exame' | 'REC') => number,
  showToast?: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void,
  schoolSubsystems?: AngolanEducationSubsystem[]
}) {
  const [selectedStudentId, setSelectedStudentId] = useState(initialStudentId || students[0]?.id || '');
  const [searchTerm, setSearchTerm] = useState('');
  const [subsystemFilter, setSubsystemFilter] = useState<string>('Todos');
  const [classFilter, setClassFilter] = useState<string>('Todas');
  const [isBulkMode, setIsBulkMode] = useState(!!initialBulkIds && initialBulkIds.length > 0);
  const [bulkIds, setBulkIds] = useState<string[]>(initialBulkIds || []);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  useEffect(() => {
    if (initialStudentId) {
      setSelectedStudentId(initialStudentId);
    }
    if (initialBulkIds && initialBulkIds.length > 0) {
      setBulkIds(initialBulkIds);
      setIsBulkMode(true);
    } else if (initialStudentId) {
      setIsBulkMode(false);
    }
  }, [initialStudentId, initialBulkIds]);

  const selectedStudent = students.find((s) => s.id === selectedStudentId);
  const selectedClass = classes.find((c) => c.id === selectedStudent?.classId);

  const [certificateStyle, setCertificateStyle] = useState<'official' | 'custom'>('official');
  const [sidebarTab, setSidebarTab] = useState<'student' | 'details' | 'grades'>('student');

  const [certInfo, setCertInfo] = useState({
    directorName: schoolSettings.directorName || 'Director(a) Geral',
    subdirectorName: schoolSettings.subdirectorName || 'Subdirector(a) Pedagógico(a)',
    schoolName: schoolSettings.nomeEscola || 'Instituição de Ensino',
    schoolLocation: schoolSettings.administracaoMunicipal || 'Angola',
    naturalidade: 'Luanda',
    municipio: schoolSettings.administracaoMunicipal?.replace(/Administração Municipal (de |da |do )?/i, '') || 'Luanda',
    provincia: schoolSettings.governoProvincia?.replace(/Governo da Província (de |da |do )?/i, '') || 'Luanda',
    fatherName: 'Não declarado',
    motherName: 'Não declarada',
    biIssuer: 'Luanda',
    biIssueDate: 'N/D',
    biValidDate: 'N/D',
    anoLectivo: schoolSettings.anoLectivo || '2025/2026',
    termoPauta: '01/2025',
    curso: '',
    resultadoOverride: '',
    dataEmissao: formatLongDatePT(new Date()),
    birthDate: '',
  });

  // Edições manuais opcionais por aluno -> por disciplina -> valores de exibição
  const [gradeOverrides, setGradeOverrides] = useState<Record<string, Record<string, Partial<CertificatePdfRow>>>>({});

  useEffect(() => {
    setCertInfo((prev) => ({
      ...prev,
      directorName: schoolSettings.directorName || prev.directorName,
      subdirectorName: schoolSettings.subdirectorName || prev.subdirectorName,
      schoolName: schoolSettings.nomeEscola || prev.schoolName,
      anoLectivo: schoolSettings.anoLectivo || prev.anoLectivo,
    }));
  }, [schoolSettings.directorName, schoolSettings.subdirectorName, schoolSettings.nomeEscola, schoolSettings.anoLectivo]);

  useEffect(() => {
    if (!selectedStudent) return;
    setCertInfo((prev) => ({
      ...prev,
      birthDate: selectedStudent.birthDate || prev.birthDate,
      anoLectivo: schoolSettings.anoLectivo || prev.anoLectivo,
      curso: selectedClass?.course || '',
      resultadoOverride: '',
    }));
  }, [selectedStudentId, selectedClass, schoolSettings.anoLectivo]);

  const availableSubsystems = useMemo(() => {
    const set = new Set<string>();
    (schoolSubsystems || []).forEach((s) => set.add(s));
    classes.forEach((c) => set.add(inferClassSubsystem(c)));
    return Array.from(set);
  }, [classes, schoolSubsystems]);

  const filteredClassesList = useMemo(() => {
    if (subsystemFilter === 'Todos') return classes;
    return classes.filter((c) => inferClassSubsystem(c) === subsystemFilter);
  }, [classes, subsystemFilter]);

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const sClass = classes.find((c) => c.id === s.classId);
      if (subsystemFilter !== 'Todos') {
        if (!sClass || inferClassSubsystem(sClass) !== subsystemFilter) return false;
      }
      if (classFilter !== 'Todas' && s.classId !== classFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        if (!s.name.toLowerCase().includes(q) && !(s.bi || '').toLowerCase().includes(q)) return false;
      }
      return true;
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [students, classes, subsystemFilter, classFilter, searchTerm]);

  const buildCertificateEntry = useCallback((student: Student, idxInBatch = 0): CertificatePdfEntry => {
    const sClass = classes.find((c) => c.id === student.classId);
    const level = sClass?.level || 'Classe Geral';
    const subsystem = sClass ? inferClassSubsystem(sClass) : 'Ensino Geral';
    const curso = (student.id === selectedStudentId && certInfo.curso) ? certInfo.curso : (sClass?.course || 'Geral');
    const isExam = isExamClass(level);
    const { threshold, max: maxScale } = getGradeScale(level);
    const subjects = getSubjectsForClass(sClass);
    const studentOverrides = gradeOverrides[student.id] || {};

    let numericSum = 0;
    let numericCount = 0;

    const rows: CertificatePdfRow[] = subjects.map((subject) => {
      const m1 = calculateMT(student.id, subject, '1º Trimestre', getGrade, level);
      const m2 = calculateMT(student.id, subject, '2º Trimestre', getGrade, level);
      const m3 = calculateMT(student.id, subject, '3º Trimestre', getGrade, level);
      const ex = isExam
        ? (getGrade(student.id, subject, 'Exame', 'Exame') || getGrade(student.id, subject, 'Exame', 'NPT') || 0)
        : 0;
      const rc = isExam
        ? (getGrade(student.id, subject, 'Recurso', 'REC') || getGrade(student.id, subject, 'Recurso', 'Exame') || getGrade(student.id, subject, 'Exame', 'REC') || 0)
        : 0;
      const mfd = calculateAnnual(student.id, subject, getGrade, level);

      const ov = studentOverrides[subject] || {};
      const finalGradeStr = ov.finalGrade !== undefined ? ov.finalGrade : formatGrade(mfd);
      const numericFinal = Number(finalGradeStr.replace(',', '.'));
      if (!isNaN(numericFinal)) {
        numericSum += numericFinal;
        numericCount += 1;
      }
      const computedExtenso = ov.extenso !== undefined
        ? ov.extenso
        : (!isNaN(numericFinal) ? gradeToWordsPT(numericFinal) : '---');
      const computedStatus = ov.status !== undefined
        ? ov.status
        : (!isNaN(numericFinal) ? (numericFinal >= threshold ? 'Apto' : 'N/Apto') : '---');

      return {
        subject,
        mt1: ov.mt1 !== undefined ? ov.mt1 : formatGrade(m1),
        mt2: ov.mt2 !== undefined ? ov.mt2 : formatGrade(m2),
        mt3: ov.mt3 !== undefined ? ov.mt3 : formatGrade(m3),
        exame: ov.exame !== undefined ? ov.exame : (ex > 0 ? formatGrade(ex) : '-'),
        rec: ov.rec !== undefined ? ov.rec : (rc > 0 ? formatGrade(rc) : '-'),
        finalGrade: finalGradeStr,
        extenso: computedExtenso,
        status: computedStatus,
      };
    });

    const avgVal = numericCount > 0 ? numericSum / numericCount : 0;
    const roundedAvg = Math.round(avgVal);
    const mediaFinal = `${avgVal.toFixed(1).replace('.', ',')} / ${maxScale}`;
    const mediaExtenso = gradeToWordsPT(roundedAvg);

    const isFemale = student.gender === 'F';
    const autoResultado = student.enrollmentStatus === 'Desistente'
      ? 'Desistente'
      : student.enrollmentStatus === 'Transferido'
      ? 'Transferido'
      : avgVal >= threshold
      ? (isFemale ? 'Apta' : 'Apto')
      : (isFemale ? 'Não Apta' : 'Não Apto');

    const resultado = (student.id === selectedStudentId && certInfo.resultadoOverride.trim())
      ? certInfo.resultadoOverride.trim()
      : autoResultado;

    const yearTag = (certInfo.anoLectivo || '2025').replace(/[^0-9]/g, '').slice(0, 4) || '2025';
    const seqTag = String(idxInBatch + 1).padStart(3, '0');
    const idTail = student.id.slice(-4).toUpperCase();

    return {
      student,
      sClass,
      certNumber: `${yearTag}-${seqTag}-${idTail}`,
      directorName: certInfo.directorName || schoolSettings.directorName || 'Director(a) Geral',
      subdirectorName: certInfo.subdirectorName || schoolSettings.subdirectorName || 'Subdirector(a) Pedagógico(a)',
      schoolName: certInfo.schoolName || schoolSettings.nomeEscola || 'Instituição de Ensino',
      schoolLocation: certInfo.schoolLocation,
      republica: schoolSettings.republica || 'República de Angola',
      direccaoMunicipal: schoolSettings.direccaoMunicipal || 'Ministério da Educação',
      naturalidade: certInfo.naturalidade,
      municipio: certInfo.municipio,
      provincia: certInfo.provincia,
      fatherName: certInfo.fatherName,
      motherName: certInfo.motherName,
      birthDate: student.birthDate || certInfo.birthDate,
      biIssuer: certInfo.biIssuer,
      biIssueDate: certInfo.biIssueDate,
      biValidDate: certInfo.biValidDate,
      anoLectivo: certInfo.anoLectivo || schoolSettings.anoLectivo || '2025/2026',
      termoPauta: certInfo.termoPauta,
      curso,
      subsystem,
      level,
      isExam,
      threshold,
      maxScale,
      rows,
      mediaFinal,
      mediaExtenso,
      resultado,
      dataEmissao: certInfo.dataEmissao,
    };
  }, [classes, getGrade, gradeOverrides, certInfo, schoolSettings, selectedStudentId]);

  const targetStudents = useMemo(() => {
    if (isBulkMode && bulkIds.length > 0) {
      return bulkIds.map((id) => students.find((s) => s.id === id)).filter((s): s is Student => !!s);
    }
    return selectedStudent ? [selectedStudent] : [];
  }, [isBulkMode, bulkIds, students, selectedStudent]);

  const certificateEntries = useMemo(
    () => targetStudents.map((st, idx) => buildCertificateEntry(st, idx)),
    [targetStudents, buildCertificateEntry]
  );

  const activeEntry = useMemo(
    () => (selectedStudent ? buildCertificateEntry(selectedStudent, 0) : null),
    [selectedStudent, buildCertificateEntry]
  );

  const updateSubjectGradeOverride = (subject: string, field: keyof CertificatePdfRow, val: string) => {
    if (!selectedStudent) return;
    setGradeOverrides((prev) => {
      const stuMap = prev[selectedStudent.id] || {};
      const currSub = stuMap[subject] || {};
      const nextSub: Partial<CertificatePdfRow> = { ...currSub, [field]: val };
      if (field === 'finalGrade') {
        const num = Number(val.replace(',', '.'));
        if (!isNaN(num)) {
          nextSub.extenso = gradeToWordsPT(num);
          const threshold = getGradeScale(selectedClass?.level || '').threshold;
          nextSub.status = num >= threshold ? 'Apto' : 'N/Apto';
        }
      }
      return {
        ...prev,
        [selectedStudent.id]: {
          ...stuMap,
          [subject]: nextSub,
        },
      };
    });
  };

  const resetGradesToSystem = () => {
    if (!selectedStudent) return;
    setGradeOverrides((prev) => {
      const next = { ...prev };
      delete next[selectedStudent.id];
      return next;
    });
    showToast?.('Notas sincronizadas diretamente com a pauta do aluno.', 'success');
  };

  const handleDownloadCertificatePdf = async () => {
    if (certificateEntries.length === 0) return;
    setIsExportingPdf(true);
    try {
      const insignia = await loadAngolaInsignia(schoolSettings?.logoBase64);
      const filename = certificateEntries.length > 1
        ? `Certificados_A4_${certificateEntries.length}_Alunos.pdf`
        : `Certificado_A4_${certificateEntries[0].student.name.replace(/\s+/g, '_')}.pdf`;
      generateCertificatesA4PDF(certificateEntries, insignia, filename);
      showToast?.('Certificado(s) em folha branca A4 exportado(s) em PDF!', 'success');
    } catch (err) {
      console.error(err);
      showToast?.('Erro ao gerar PDF do certificado.', 'error');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const resolveCustomFieldValue = (student: Student | undefined, sClass: Class | undefined, type: string, customText?: string) => {
    if (!student) return '';
    if (type === 'studentName') return student.name;
    if (type === 'className') return sClass?.name || '';
    if (type === 'level') return sClass?.level || '';
    if (type === 'date') return new Date().toLocaleDateString('pt-PT');
    if (type === 'custom') return customText || '';

    if (type === 'gradeSubject') {
      if (!sClass) return '---';
      const subjectName = customText || 'Matemática';
      const classSubjects = getSubjectsForClass(sClass);
      const dbSubject = classSubjects.find((s) =>
        s.toLowerCase() === subjectName.toLowerCase() ||
        s.toLowerCase().includes(subjectName.toLowerCase()) ||
        subjectName.toLowerCase().includes(s.toLowerCase())
      ) || subjectName;
      const annual = calculateAnnual(student.id, dbSubject, getGrade, sClass.level);
      return `${formatGrade(annual)} Valores`;
    }

    if (type === 'gradeAverage') {
      if (!sClass) return '---';
      const classSubjects = getSubjectsForClass(sClass);
      if (classSubjects.length === 0) return '---';
      const mfd_global = classSubjects.reduce((acc, sub) => acc + calculateAnnual(student.id, sub, getGrade, sClass.level), 0) / classSubjects.length;
      return `${mfd_global.toFixed(1)} Valores`;
    }

    if (type === 'gradeResult') {
      if (!sClass) return '---';
      const classSubjects = getSubjectsForClass(sClass);
      if (classSubjects.length === 0) return '---';
      const mfd_global = classSubjects.reduce((acc, sub) => acc + calculateAnnual(student.id, sub, getGrade, sClass.level), 0) / classSubjects.length;
      const threshold = getGradeScale(sClass.level || '').threshold;
      return mfd_global >= threshold ? 'Apto' : 'N/Apto';
    }

    return '';
  };

  const renderOfficialCertificate = (entry: CertificatePdfEntry, idx: number, total: number) => {
    const { student, isExam, threshold } = entry;
    const isFemale = student.gender === 'F';
    const nascido = isFemale ? 'nascida' : 'nascido';
    const filho = isFemale ? 'filha' : 'filho';
    const portador = isFemale ? 'portadora' : 'portador';

    return (
      <div
        key={student.id}
        id={`cert-${student.id}`}
        className={cn(
          'a4-white-sheet bg-white text-neutral-900 font-serif relative border-[6px] border-double border-neutral-800 p-8 sm:p-10 flex flex-col justify-between select-text',
          idx < total - 1 ? 'a4-page-break mb-8 print:mb-0' : ''
        )}
      >
        {/* Filete interior subtil + Registo */}
        <div className="border border-neutral-300 p-5 sm:p-6 flex-1 flex flex-col justify-between">
          <div>
            <div className="flex justify-end mb-1">
              <span className="font-sans text-[9px] font-bold uppercase tracking-widest text-neutral-500">
                Registo Nº: {entry.certNumber}
              </span>
            </div>

            {/* Cabeçalho Oficial de Angola */}
            <div className="flex flex-col items-center text-center space-y-0.5 mb-3">
              <img
                src={schoolSettings.logoBase64 || ANGOLA_INSIGNIA_URL}
                alt="Insígnia da República de Angola"
                className="w-14 h-14 object-contain mb-1"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = ANGOLA_INSIGNIA_FALLBACK;
                }}
              />
              <h2 contentEditable suppressContentEditableWarning className="text-[11px] font-bold uppercase tracking-widest text-neutral-900 outline-none focus:bg-amber-50 px-1 rounded">
                {entry.republica}
              </h2>
              <h3 contentEditable suppressContentEditableWarning className="text-[10px] font-medium text-neutral-700 outline-none focus:bg-amber-50 px-1 rounded">
                {entry.direccaoMunicipal}
              </h3>
              <h4 contentEditable suppressContentEditableWarning className="w-full text-center text-xs font-bold uppercase tracking-wider text-neutral-900 outline-none focus:bg-amber-50 px-1 rounded">
                {entry.schoolName}
              </h4>
            </div>

            {/* Título */}
            <div className="text-center my-3">
              <h1 contentEditable suppressContentEditableWarning className="text-xl font-black text-neutral-900 tracking-wider uppercase font-serif outline-none focus:bg-amber-50 inline-block border-b-2 border-neutral-800 pb-1 px-4">
                Certificado de Habilitações
              </h1>
            </div>

            {/* Corpo da Declaração */}
            <div className="text-[10.5px] leading-relaxed text-justify text-neutral-900 space-y-2 mb-3">
              <p contentEditable suppressContentEditableWarning className="outline-none focus:bg-amber-50/70 p-0.5 rounded">
                <span className="font-bold uppercase">{entry.directorName}</span>, Director(a) da{' '}
                <span className="font-bold">{entry.schoolName}</span> ({entry.schoolLocation}), certifica, em cumprimento do despacho exarado no requerimento arquivado nesta secretaria, que{' '}
                <span className="font-bold uppercase">{student.name}</span>, natural de{' '}
                <span className="font-bold">{entry.naturalidade}</span>, Município de{' '}
                <span className="font-bold">{entry.municipio}</span>, Província de{' '}
                <span className="font-bold">{entry.provincia}</span>, {filho} de{' '}
                <span className="font-bold">{entry.fatherName}</span> e de{' '}
                <span className="font-bold">{entry.motherName}</span>, {nascido} aos{' '}
                <span className="font-bold">{formatDatePT(entry.birthDate)}</span>, {portador} do B.I. nº{' '}
                <span className="font-bold">{student.bi || 'N/D'}</span>, passado pelo Arquivo de Identificação de{' '}
                <span className="font-bold">{entry.biIssuer}</span>, aos{' '}
                <span className="font-bold">{entry.biIssueDate}</span>, válido até{' '}
                <span className="font-bold">{entry.biValidDate}</span>,
              </p>
              <p contentEditable suppressContentEditableWarning className="outline-none focus:bg-amber-50/70 p-0.5 rounded">
                frequentou e concluiu neste estabelecimento de ensino, no Ano Lectivo de{' '}
                <span className="font-bold">{entry.anoLectivo}</span>, a{' '}
                <span className="font-bold">{entry.level}</span>
                {entry.curso && entry.curso !== 'Geral' ? (
                  <> no Curso de <span className="font-bold italic">{entry.curso}</span></>
                ) : null}{' '}
                (<span className="font-semibold">{entry.subsystem}</span>), conforme consta do Termo e Pauta nº{' '}
                <span className="font-bold">{entry.termoPauta}</span>, obtendo a média final de{' '}
                <span className="font-bold">{entry.mediaFinal}</span> ({entry.mediaExtenso}) e resultado final de{' '}
                <span className="font-bold uppercase">{entry.resultado}</span>, com as seguintes classificações por disciplina:
              </p>
            </div>

            {/* Tabela Dinâmica das Notas Reais do Aluno */}
            <div className="my-2 overflow-x-auto">
              <table className="w-full text-[9px] border-collapse border border-neutral-800 font-sans">
                <thead>
                  <tr className="bg-neutral-100 font-bold text-neutral-900">
                    <th className="border border-neutral-800 px-1.5 py-1.5 text-center w-7">Nº</th>
                    <th className="border border-neutral-800 px-2 py-1.5 text-left">Disciplina</th>
                    <th className="border border-neutral-800 px-1.5 py-1.5 text-center">1º T</th>
                    <th className="border border-neutral-800 px-1.5 py-1.5 text-center">2º T</th>
                    <th className="border border-neutral-800 px-1.5 py-1.5 text-center">3º T</th>
                    {isExam && (
                      <>
                        <th className="border border-neutral-800 px-1.5 py-1.5 text-center">Exame</th>
                        <th className="border border-neutral-800 px-1.5 py-1.5 text-center">REC</th>
                      </>
                    )}
                    <th className="border border-neutral-800 px-1.5 py-1.5 text-center bg-neutral-100">Nota Final</th>
                    <th className="border border-neutral-800 px-2 py-1.5 text-left">Classificação por Extenso</th>
                    <th className="border border-neutral-800 px-1.5 py-1.5 text-center">Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {entry.rows.map((r, rIdx) => {
                    const numFinal = Number(r.finalGrade.replace(',', '.'));
                    const pass = isNaN(numFinal) ? true : numFinal >= threshold;
                    return (
                      <tr key={`${r.subject}-${rIdx}`}>
                        <td className="border border-neutral-700 px-1.5 py-1 text-center text-neutral-600">{rIdx + 1}</td>
                        <td contentEditable suppressContentEditableWarning className="border border-neutral-700 px-2 py-1 font-bold text-neutral-900 outline-none focus:bg-amber-50">
                          {r.subject}
                        </td>
                        <td contentEditable suppressContentEditableWarning className="border border-neutral-700 px-1.5 py-1 text-center font-medium outline-none focus:bg-amber-50">
                          {r.mt1}
                        </td>
                        <td contentEditable suppressContentEditableWarning className="border border-neutral-700 px-1.5 py-1 text-center font-medium outline-none focus:bg-amber-50">
                          {r.mt2}
                        </td>
                        <td contentEditable suppressContentEditableWarning className="border border-neutral-700 px-1.5 py-1 text-center font-medium outline-none focus:bg-amber-50">
                          {r.mt3}
                        </td>
                        {isExam && (
                          <>
                            <td contentEditable suppressContentEditableWarning className="border border-neutral-700 px-1.5 py-1 text-center font-medium outline-none focus:bg-amber-50">
                              {r.exame || '-'}
                            </td>
                            <td contentEditable suppressContentEditableWarning className="border border-neutral-700 px-1.5 py-1 text-center font-medium outline-none focus:bg-amber-50">
                              {r.rec || '-'}
                            </td>
                          </>
                        )}
                        <td contentEditable suppressContentEditableWarning className={cn('border border-neutral-700 px-1.5 py-1 text-center font-black bg-neutral-50 outline-none focus:bg-amber-50', pass ? 'text-neutral-900' : 'text-rose-700')}>
                          {r.finalGrade}
                        </td>
                        <td contentEditable suppressContentEditableWarning className="border border-neutral-700 px-2 py-1 text-left font-medium text-neutral-800 outline-none focus:bg-amber-50">
                          {r.extenso}
                        </td>
                        <td className={cn('border border-neutral-700 px-1.5 py-1 text-center font-black uppercase text-[8px]', r.status === 'Apto' ? 'text-emerald-700' : 'text-rose-700')}>
                          {r.status}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-neutral-100 font-black text-neutral-900">
                    <td colSpan={isExam ? 7 : 5} className="border border-neutral-800 px-2 py-1.5 text-right uppercase tracking-wider text-[8.5px]">
                      Média Final Global do Aluno
                    </td>
                    <td className="border border-neutral-800 px-1.5 py-1.5 text-center">{entry.mediaFinal}</td>
                    <td className="border border-neutral-800 px-2 py-1.5 text-left">{entry.mediaExtenso}</td>
                    <td className="border border-neutral-800 px-1.5 py-1.5 text-center uppercase">{entry.resultado}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Fecho e Assinaturas */}
          <div className="pt-3">
            <div className="text-[10px] leading-relaxed text-justify text-neutral-900 mb-5">
              <p contentEditable suppressContentEditableWarning className="outline-none focus:bg-amber-50/70 p-0.5 rounded">
                Por ser verdade, mandei passar o presente Certificado de Habilitações que vai por mim assinado e autenticado com o selo branco em uso neste estabelecimento de ensino.{' '}
                <span className="font-bold">{entry.schoolName}</span> ({entry.schoolLocation}), aos{' '}
                <span className="font-bold">{entry.dataEmissao}</span>.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-4 text-center items-end relative">
              <div className="flex flex-col items-center">
                <span contentEditable suppressContentEditableWarning className="font-bold text-[9.5px] uppercase tracking-wider text-neutral-900 outline-none focus:bg-amber-50">
                  O(A) Subdirector(a) Pedagógico(a)
                </span>
                <div className="w-full max-w-[165px] border-b border-neutral-700 mt-10"></div>
                <span contentEditable suppressContentEditableWarning className="text-neutral-900 mt-1 text-[9px] font-bold uppercase outline-none focus:bg-amber-50">
                  {entry.subdirectorName}
                </span>
                <span className="text-neutral-500 text-[7.5px] italic">(Assinatura legível)</span>
              </div>

              <div className="flex flex-col items-center justify-center">
                <div className="w-20 h-20 border-2 border-neutral-400 rounded-full flex items-center justify-center text-neutral-500 font-sans text-[6.5px] uppercase tracking-tight select-none">
                  <div className="text-center leading-tight px-1">
                    <p className="font-black text-[6px]">REP. ANGOLA</p>
                    <p className="text-[5px] my-0.5">MIN. EDUCAÇÃO</p>
                    <p className="font-black text-[6px]">SELO BRANCO</p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-center">
                <span contentEditable suppressContentEditableWarning className="font-bold text-[9.5px] uppercase tracking-wider text-neutral-900 outline-none focus:bg-amber-50">
                  O(A) Director(a) Geral
                </span>
                <div className="w-full max-w-[165px] border-b border-neutral-700 mt-10"></div>
                <span contentEditable suppressContentEditableWarning className="text-neutral-900 mt-1 text-[9px] font-bold uppercase outline-none focus:bg-amber-50">
                  {entry.directorName}
                </span>
                <span className="text-neutral-500 text-[7.5px] italic">(Assinatura legível)</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-neutral-200 shadow-sm no-print">
        <div className="flex items-center gap-3">
          {template && (
            <button onClick={onBack} className="flex items-center gap-2 text-neutral-500 font-bold hover:text-neutral-900 transition-colors text-xs">
              <ChevronRight className="rotate-180" size={18} />
              Modelos
            </button>
          )}
          <div className="text-xs font-black uppercase tracking-wider text-neutral-700">
            {isBulkMode
              ? `Emissão em Lote (${certificateEntries.length} alunos)`
              : selectedStudent
              ? `Certificado A4 • ${selectedStudent.name}`
              : 'Seleccione um aluno'}
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {bulkIds.length > 0 && (
            <button
              onClick={() => setIsBulkMode(!isBulkMode)}
              className={cn(
                'px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 transition-all',
                isBulkMode ? 'bg-amber-600 text-white' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
              )}
            >
              <Award size={16} />
              {isBulkMode ? `Modo Lote Activo (${bulkIds.length})` : `Ver Lote (${bulkIds.length})`}
            </button>
          )}
          <button
            onClick={handleDownloadCertificatePdf}
            disabled={certificateEntries.length === 0 || isExportingPdf}
            className="bg-emerald-600 text-white px-5 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 hover:bg-emerald-700 transition-all shadow-sm disabled:opacity-50"
          >
            <FileDown size={16} />
            {isExportingPdf ? 'A gerar PDF...' : `Baixar PDF (A4 Branco${certificateEntries.length > 1 ? ` - ${certificateEntries.length}` : ''})`}
          </button>
          <button
            onClick={() => window.print()}
            disabled={certificateEntries.length === 0}
            className="bg-neutral-900 text-white px-6 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 hover:bg-neutral-800 transition-all shadow-sm disabled:opacity-50"
          >
            <Printer size={16} />
            Imprimir A4
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-[28px] border border-neutral-200 shadow-sm h-fit space-y-5 no-print">
          <div className="flex border-b border-neutral-100 pb-2">
            <button
              onClick={() => setSidebarTab('student')}
              className={cn(
                'flex-1 pb-2 text-xs font-black uppercase tracking-wider transition-colors',
                sidebarTab === 'student' ? 'text-emerald-600 border-b-2 border-emerald-600' : 'text-neutral-400 hover:text-neutral-600'
              )}
            >
              Aluno
            </button>
            <button
              onClick={() => setSidebarTab('details')}
              className={cn(
                'flex-1 pb-2 text-xs font-black uppercase tracking-wider transition-colors',
                sidebarTab === 'details' ? 'text-emerald-600 border-b-2 border-emerald-600' : 'text-neutral-400 hover:text-neutral-600'
              )}
            >
              Parâmetros
            </button>
            <button
              onClick={() => setSidebarTab('grades')}
              disabled={!selectedStudentId}
              className={cn(
                'flex-1 pb-2 text-xs font-black uppercase tracking-wider transition-colors disabled:opacity-40',
                sidebarTab === 'grades' ? 'text-emerald-600 border-b-2 border-emerald-600' : 'text-neutral-400 hover:text-neutral-600'
              )}
            >
              Notas Reais
            </button>
          </div>

          {sidebarTab === 'student' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2">
                <select
                  value={subsystemFilter}
                  onChange={(e) => {
                    setSubsystemFilter(e.target.value);
                    setClassFilter('Todas');
                  }}
                  className="w-full px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                >
                  <option value="Todos">Todos os Subsistemas</option>
                  {availableSubsystems.map((sub) => (
                    <option key={sub} value={sub}>{sub}</option>
                  ))}
                </select>
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                >
                  <option value="Todas">Todas as Turmas</option>
                  {filteredClassesList.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} • {c.level}</option>
                  ))}
                </select>
              </div>

              {classFilter !== 'Todas' && filteredStudents.length > 0 && (
                <button
                  onClick={() => {
                    setBulkIds(filteredStudents.map((s) => s.id));
                    setIsBulkMode(true);
                  }}
                  className="w-full py-2 px-3 bg-amber-50 text-amber-700 border border-amber-200 rounded-xl text-xs font-black hover:bg-amber-100 transition-all"
                >
                  Emitir Turma Toda em A4 ({filteredStudents.length} alunos)
                </button>
              )}

              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" size={16} />
                <input
                  type="text"
                  placeholder="Pesquisar aluno ou BI..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-3 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1">
                {filteredStudents.map((student) => {
                  const sCls = classes.find((c) => c.id === student.classId);
                  return (
                    <button
                      key={student.id}
                      onClick={() => {
                        setIsBulkMode(false);
                        setSelectedStudentId(student.id);
                      }}
                      className={cn(
                        'w-full p-3 flex items-center justify-between rounded-xl transition-all text-left border',
                        !isBulkMode && selectedStudentId === student.id
                          ? 'bg-emerald-50 border-emerald-200'
                          : 'bg-neutral-50 border-transparent hover:bg-neutral-100'
                      )}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-black text-neutral-900 truncate">{student.name}</p>
                        <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider truncate">
                          {student.bi} {sCls ? `• ${sCls.name}` : ''}
                        </p>
                      </div>
                      {!isBulkMode && selectedStudentId === student.id && <Check size={16} className="text-emerald-600 shrink-0" />}
                    </button>
                  );
                })}
                {filteredStudents.length === 0 && (
                  <p className="text-center py-6 text-xs text-neutral-400 font-bold">Nenhum aluno encontrado.</p>
                )}
              </div>
            </div>
          )}

          {sidebarTab === 'details' && (
            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
              <h4 className="text-xs font-black text-neutral-900 tracking-tight uppercase">Parâmetros do Certificado</h4>
              <div>
                <label className="text-[10px] font-black text-neutral-400 uppercase">Director(a) Geral</label>
                <input
                  type="text"
                  value={certInfo.directorName}
                  onChange={(e) => setCertInfo((p) => ({ ...p, directorName: e.target.value }))}
                  className="w-full px-3 py-2 mt-0.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-neutral-400 uppercase">Subdirector(a) Pedagógico(a)</label>
                <input
                  type="text"
                  value={certInfo.subdirectorName}
                  onChange={(e) => setCertInfo((p) => ({ ...p, subdirectorName: e.target.value }))}
                  className="w-full px-3 py-2 mt-0.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-neutral-400 uppercase">Nome da Instituição</label>
                <input
                  type="text"
                  value={certInfo.schoolName}
                  onChange={(e) => setCertInfo((p) => ({ ...p, schoolName: e.target.value }))}
                  className="w-full px-3 py-2 mt-0.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-black text-neutral-400 uppercase">Localização</label>
                  <input
                    type="text"
                    value={certInfo.schoolLocation}
                    onChange={(e) => setCertInfo((p) => ({ ...p, schoolLocation: e.target.value }))}
                    className="w-full px-3 py-2 mt-0.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-neutral-400 uppercase">Termo e Pauta Nº</label>
                  <input
                    type="text"
                    value={certInfo.termoPauta}
                    onChange={(e) => setCertInfo((p) => ({ ...p, termoPauta: e.target.value }))}
                    className="w-full px-3 py-2 mt-0.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-black text-neutral-400 uppercase">Curso / Área</label>
                  <input
                    type="text"
                    value={certInfo.curso}
                    onChange={(e) => setCertInfo((p) => ({ ...p, curso: e.target.value }))}
                    className="w-full px-3 py-2 mt-0.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-neutral-400 uppercase">Ano Lectivo</label>
                  <input
                    type="text"
                    value={certInfo.anoLectivo}
                    onChange={(e) => setCertInfo((p) => ({ ...p, anoLectivo: e.target.value }))}
                    className="w-full px-3 py-2 mt-0.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] font-black text-neutral-400 uppercase">Natural de</label>
                  <input
                    type="text"
                    value={certInfo.naturalidade}
                    onChange={(e) => setCertInfo((p) => ({ ...p, naturalidade: e.target.value }))}
                    className="w-full px-2.5 py-2 mt-0.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-neutral-400 uppercase">Município</label>
                  <input
                    type="text"
                    value={certInfo.municipio}
                    onChange={(e) => setCertInfo((p) => ({ ...p, municipio: e.target.value }))}
                    className="w-full px-2.5 py-2 mt-0.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-neutral-400 uppercase">Província</label>
                  <input
                    type="text"
                    value={certInfo.provincia}
                    onChange={(e) => setCertInfo((p) => ({ ...p, provincia: e.target.value }))}
                    className="w-full px-2.5 py-2 mt-0.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-black text-neutral-400 uppercase">Nome do Pai</label>
                  <input
                    type="text"
                    value={certInfo.fatherName}
                    onChange={(e) => setCertInfo((p) => ({ ...p, fatherName: e.target.value }))}
                    className="w-full px-3 py-2 mt-0.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-neutral-400 uppercase">Nome da Mãe</label>
                  <input
                    type="text"
                    value={certInfo.motherName}
                    onChange={(e) => setCertInfo((p) => ({ ...p, motherName: e.target.value }))}
                    className="w-full px-3 py-2 mt-0.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] font-black text-neutral-400 uppercase">BI Emitido</label>
                  <input
                    type="text"
                    value={certInfo.biIssuer}
                    onChange={(e) => setCertInfo((p) => ({ ...p, biIssuer: e.target.value }))}
                    className="w-full px-2.5 py-2 mt-0.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-neutral-400 uppercase">Aos</label>
                  <input
                    type="text"
                    value={certInfo.biIssueDate}
                    onChange={(e) => setCertInfo((p) => ({ ...p, biIssueDate: e.target.value }))}
                    className="w-full px-2.5 py-2 mt-0.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-neutral-400 uppercase">Válido até</label>
                  <input
                    type="text"
                    value={certInfo.biValidDate}
                    onChange={(e) => setCertInfo((p) => ({ ...p, biValidDate: e.target.value }))}
                    className="w-full px-2.5 py-2 mt-0.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-black text-neutral-400 uppercase">Resultado (Opcional)</label>
                  <input
                    type="text"
                    placeholder="Automático pela pauta"
                    value={certInfo.resultadoOverride}
                    onChange={(e) => setCertInfo((p) => ({ ...p, resultadoOverride: e.target.value }))}
                    className="w-full px-3 py-2 mt-0.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-neutral-400 uppercase">Data de Emissão</label>
                  <input
                    type="text"
                    value={certInfo.dataEmissao}
                    onChange={(e) => setCertInfo((p) => ({ ...p, dataEmissao: e.target.value }))}
                    className="w-full px-3 py-2 mt-0.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            </div>
          )}

          {sidebarTab === 'grades' && activeEntry && (
            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-black text-neutral-900 uppercase">Notas Reais ({activeEntry.level})</h4>
                <button
                  onClick={resetGradesToSystem}
                  className="text-[10px] font-black text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-lg transition-all"
                >
                  Sincronizar Pauta
                </button>
              </div>
              <p className="text-[10px] text-neutral-500 leading-relaxed">
                As classificações abaixo são carregadas automaticamente das notas lançadas para este aluno. Pode ajustar manualmente se necessário.
              </p>

              <div className="space-y-2.5 divide-y divide-neutral-100 pt-1">
                {activeEntry.rows.map((r, idx) => (
                  <div key={`${r.subject}-${idx}`} className="pt-2.5 first:pt-0 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-neutral-900">{r.subject}</span>
                      <span className="text-[10px] font-bold text-neutral-500">{r.extenso}</span>
                    </div>
                    <div className={cn('grid gap-1.5', activeEntry.isExam ? 'grid-cols-5' : 'grid-cols-4')}>
                      <div>
                        <label className="text-[8.5px] font-black text-neutral-400 uppercase">1ºT</label>
                        <input
                          type="text"
                          value={r.mt1}
                          onChange={(e) => updateSubjectGradeOverride(r.subject, 'mt1', e.target.value)}
                          className="w-full px-1.5 py-1 bg-neutral-50 border border-neutral-200 rounded-lg text-xs font-bold text-center"
                        />
                      </div>
                      <div>
                        <label className="text-[8.5px] font-black text-neutral-400 uppercase">2ºT</label>
                        <input
                          type="text"
                          value={r.mt2}
                          onChange={(e) => updateSubjectGradeOverride(r.subject, 'mt2', e.target.value)}
                          className="w-full px-1.5 py-1 bg-neutral-50 border border-neutral-200 rounded-lg text-xs font-bold text-center"
                        />
                      </div>
                      <div>
                        <label className="text-[8.5px] font-black text-neutral-400 uppercase">3ºT</label>
                        <input
                          type="text"
                          value={r.mt3}
                          onChange={(e) => updateSubjectGradeOverride(r.subject, 'mt3', e.target.value)}
                          className="w-full px-1.5 py-1 bg-neutral-50 border border-neutral-200 rounded-lg text-xs font-bold text-center"
                        />
                      </div>
                      {activeEntry.isExam && (
                        <div>
                          <label className="text-[8.5px] font-black text-neutral-400 uppercase">Exame</label>
                          <input
                            type="text"
                            value={r.exame || '-'}
                            onChange={(e) => updateSubjectGradeOverride(r.subject, 'exame', e.target.value)}
                            className="w-full px-1.5 py-1 bg-neutral-50 border border-neutral-200 rounded-lg text-xs font-bold text-center"
                          />
                        </div>
                      )}
                      <div>
                        <label className="text-[8.5px] font-black text-emerald-700 uppercase">Final</label>
                        <input
                          type="text"
                          value={r.finalGrade}
                          onChange={(e) => updateSubjectGradeOverride(r.subject, 'finalGrade', e.target.value)}
                          className="w-full px-1.5 py-1 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-black text-center text-emerald-900"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-2 space-y-5">
          {template && (
            <div className="flex items-center justify-between bg-white p-3.5 rounded-2xl border border-neutral-200 no-print">
              <span className="text-xs font-black text-neutral-500 uppercase tracking-widest">Formato do Documento:</span>
              <div className="flex gap-2">
                <button
                  onClick={() => setCertificateStyle('official')}
                  className={cn(
                    'px-4 py-2 rounded-xl text-xs font-black transition-all',
                    certificateStyle === 'official' ? 'bg-neutral-900 text-white shadow-sm' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                  )}
                >
                  Folha Branca A4 Oficial
                </button>
                <button
                  onClick={() => setCertificateStyle('custom')}
                  className={cn(
                    'px-4 py-2 rounded-xl text-xs font-black transition-all',
                    certificateStyle === 'custom' ? 'bg-neutral-900 text-white shadow-sm' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                  )}
                >
                  Modelo Customizado ({template.name})
                </button>
              </div>
            </div>
          )}

          <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-3.5 flex items-start gap-3 no-print">
            <div className="p-2 bg-emerald-600 text-white rounded-xl shrink-0">
              <Sparkles size={15} />
            </div>
            <p className="text-[11px] text-emerald-900 leading-relaxed">
              <span className="font-black uppercase">Certificado Real em Folha Branca A4:</span> preenchido automaticamente com as disciplinas e notas reais da pauta de cada aluno. Pode clicar directamente em qualquer campo da folha branca para editar antes de imprimir ou baixar em PDF.
            </p>
          </div>

          {certificateEntries.length > 0 ? (
            <div className="overflow-x-auto pb-6 print:overflow-visible print:pb-0">
              {certificateStyle === 'custom' && template ? (
                certificateEntries.map((entry, idx) => (
                  <div
                    key={entry.student.id}
                    className={cn(
                      'bg-white p-4 rounded-2xl border border-neutral-200 shadow-sm overflow-hidden print:p-0 print:border-none print:shadow-none',
                      idx < certificateEntries.length - 1 ? 'a4-page-break mb-6 print:mb-0' : ''
                    )}
                  >
                    <div
                      className="relative mx-auto"
                      style={{
                        width: '100%',
                        aspectRatio: '1.414/1',
                        backgroundImage: `url(${template.backgroundImage})`,
                        backgroundSize: 'contain',
                        backgroundRepeat: 'no-repeat',
                        backgroundPosition: 'center',
                      }}
                    >
                      {template.fields.map((field) => (
                        <div
                          key={field.id}
                          className="absolute whitespace-nowrap"
                          style={{
                            left: `${field.x}%`,
                            top: `${field.y}%`,
                            transform: 'translate(-50%, -50%)',
                            fontSize: `${field.fontSize}px`,
                            fontWeight: field.fontWeight,
                            color: field.color,
                            fontFamily: 'serif',
                          }}
                        >
                          {resolveCustomFieldValue(entry.student, entry.sClass, field.type, field.text)}
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                certificateEntries.map((entry, idx) => renderOfficialCertificate(entry, idx, certificateEntries.length))
              )}
            </div>
          ) : (
            <div className="p-12 text-center bg-white rounded-[32px] border border-dashed border-neutral-200 no-print">
              <p className="text-neutral-400 font-bold uppercase tracking-widest text-xs">
                Seleccione um aluno na barra lateral para gerar o certificado em folha branca A4.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TeacherPortalView({ 
  teacher, 
  students, 
  classes, 
  grades, 
  onUpdateGrades,
  getGrade,
  schoolSettings,
  setSchoolSettings,
  showToast,
  onLogout,
  onExportPDF,
  currentUser,
  absences,
  onSaveAbsence,
  onDeleteAbsence
}: { 
  teacher: Teacher, 
  students: Student[], 
  classes: Class[], 
  grades: Grade[],
  onUpdateGrades: (g: Grade[]) => void,
  getGrade: (studentId: string, subjectId: string, period: string, type?: 'MAC' | 'NPT' | 'AC1' | 'AC2' | 'AC3') => number,
  schoolSettings: any,
  setSchoolSettings: (s: any) => void,
  showToast: (m: string, t?: 'success' | 'error' | 'info' | 'warning') => void,
  onLogout: () => void,
  onExportPDF?: (cls: Class, paperSize?: 'A4' | 'A3' | 'A5') => void,
  currentUser: any,
  schoolName?: string,
  absences: AbsenceRecord[],
  onSaveAbsence: (record: AbsenceRecord) => void,
  onDeleteAbsence: (id: string) => void
}) {
  const [activeTab, setActiveTab] = useState<'notas' | 'faltas' | 'listas' | 'mini-pauta' | 'pauta'>('notas');
  const [selectedAssignment, setSelectedAssignment] = useState<TeacherAssignment | null>(teacher.assignments[0] || null);
  const [selectedPeriod, setSelectedPeriod] = useState<Grade['period']>('1º Trimestre');
  
  const currentClass = classes.find(c => c.id === selectedAssignment?.classId);
  const classStudents = students.filter(s => s.classId === selectedAssignment?.classId);
  const teacherClasses = classes.filter(c => teacher.assignments.some(a => a.classId === c.id));

  const handleGradeChange = (studentId: string, type: 'AC1' | 'AC2' | 'AC3' | 'MAC' | 'NPT' | 'Exame', value: number) => {
    if (!selectedAssignment) return;
    
    const safeVal = Number.isFinite(value) ? value : 0;
    const newValue = Math.min(getGradeScale(currentClass?.level || '').max, Math.max(0, safeVal));
    const updatedSlice: Grade[] = [
      {
        studentId,
        subjectId: selectedAssignment.subject,
        period: selectedPeriod,
        type,
        value: newValue,
        schoolId: currentClass?.schoolId,
        ...(type === 'Exame' ? { notaExame: newValue } : {})
      }
    ];

    if (['AC1', 'AC2', 'AC3'].includes(type)) {
      const getVal = (t: 'AC1' | 'AC2' | 'AC3') => {
        if (t === type) return newValue;
        return getGrade(studentId, selectedAssignment.subject, selectedPeriod, t) || 0;
      };
      const ac1 = getVal('AC1');
      const ac2 = getVal('AC2');
      const ac3 = getVal('AC3');
      const macVal = Number(((ac1 + ac2 + ac3) / 3).toFixed(1));
      updatedSlice.push({
        studentId,
        subjectId: selectedAssignment.subject,
        period: selectedPeriod,
        type: 'MAC',
        value: macVal,
        schoolId: currentClass?.schoolId
      });
    }

    onUpdateGrades(updatedSlice);
  };

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col">
      <header className="bg-white border-b border-neutral-200 px-8 py-6 flex items-center justify-between sticky top-0 z-30 shadow-sm flex-wrap gap-4">
        <div className="flex items-center gap-6">
          <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-black text-xl shadow-lg shadow-emerald-200 shrink-0">
            {teacher.name.charAt(0)}
          </div>
          <div>
            <h1 className="text-2xl font-black text-neutral-900 tracking-tight">Portal do Professor</h1>
            <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest mt-1">Bem-vindo, Prof. {teacher.name}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-2 sm:pb-0 hide-scrollbar">
          {(['notas', 'faltas', 'listas', 'mini-pauta', 'pauta'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                "px-5 py-2.5 rounded-xl font-bold transition-all whitespace-nowrap",
                activeTab === tab
                  ? "bg-neutral-900 text-white shadow-md shadow-neutral-200"
                  : "bg-neutral-50 text-neutral-600 hover:bg-neutral-100"
              )}
            >
              {tab === 'notas' ? 'Lançar Notas' :
               tab === 'faltas' ? 'Faltas Diárias' :
               tab === 'listas' ? 'Listas da Turma' :
               tab === 'mini-pauta' ? 'Mini Pautas' : 'Pautas'}
            </button>
          ))}
        </div>

        <button 
          onClick={onLogout}
          className="flex items-center gap-2 px-6 py-3 bg-neutral-100 text-neutral-600 rounded-2xl font-black hover:bg-neutral-200 transition-all active:scale-95 shrink-0"
        >
          <LogOut size={18} />
          <span className="hidden sm:inline">Sair do Portal</span>
        </button>
      </header>

      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-8">
        {activeTab === 'faltas' && (
          <AttendanceView
            classes={teacherClasses}
            students={students}
            absences={absences}
            onSaveAbsence={onSaveAbsence}
            onDeleteAbsence={onDeleteAbsence}
            schoolSettings={schoolSettings}
            currentUser={currentUser}
            portalTeacher={teacher}
            showToast={showToast}
          />
        )}

        {activeTab === 'listas' && (
          <ListsView 
            classes={teacherClasses} 
            students={students} 
            selectedClassId={teacherClasses[0]?.id || ''} 
            onClassChange={() => {}} 
            setActiveView={() => {}} 
            schoolSettings={schoolSettings} 
            setSchoolSettings={setSchoolSettings} 
            onExportPDF={onExportPDF}
          />
        )}

        {activeTab === 'mini-pauta' && (
          <MiniPautasView 
            classes={teacherClasses} 
            students={students} 
            grades={grades} 
            onUpdateGrades={onUpdateGrades} 
            getGrade={getGrade} 
            schoolSettings={schoolSettings} 
            setSchoolSettings={setSchoolSettings}
            currentUser={currentUser}
            showToast={showToast}
          />
        )}

        {activeTab === 'pauta' && (
          <PautaFinalView 
            classes={teacherClasses} 
            students={students} 
            grades={grades} 
            getGrade={getGrade} 
            schoolSettings={schoolSettings} 
            setSchoolSettings={setSchoolSettings} 
            onIssueCertificate={() => {}} 
            showToast={showToast} 
            currentUser={currentUser}
          />
        )}

        {activeTab === 'notas' && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-3">
                <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Seleccionar Turma e Disciplina</label>
                <div className="grid grid-cols-1 gap-3">
                  {teacher.assignments.map((assignment, idx) => {
                    const cls = classes.find(c => c.id === assignment.classId);
                    const isActive = selectedAssignment === assignment;
                    return (
                      <button
                        key={idx}
                        onClick={() => setSelectedAssignment(assignment)}
                        className={cn(
                          "p-6 rounded-[24px] border text-left transition-all group relative overflow-hidden",
                          isActive 
                            ? "bg-emerald-600 border-emerald-600 text-white shadow-xl shadow-emerald-100" 
                            : "bg-white border-neutral-200 text-neutral-600 hover:border-emerald-200 hover:bg-emerald-50/30"
                        )}
                      >
                        <div className="relative z-10">
                          <p className={cn("text-[10px] font-black uppercase tracking-widest mb-1", isActive ? "text-emerald-100" : "text-neutral-400")}>
                            {cls?.level} - {cls?.shift}
                          </p>
                          <h4 className="text-xl font-black tracking-tight">{assignment.subject}</h4>
                          <p className={cn("text-sm font-bold mt-1", isActive ? "text-emerald-50" : "text-neutral-500")}>
                            {cls?.name} • Sala {cls?.room}
                          </p>
                        </div>
                        {isActive && (
                          <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-bl-full -mr-8 -mt-8" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3">
                <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Seleccionar Período</label>
                <div className="grid grid-cols-2 gap-3">
                  {(['1º Trimestre', '2º Trimestre', '3º Trimestre', 'Exame'] as const).map((period) => (
                    <button
                      key={period}
                      onClick={() => setSelectedPeriod(period)}
                      className={cn(
                        "p-6 rounded-[24px] border font-black transition-all",
                        selectedPeriod === period 
                          ? "bg-neutral-900 border-neutral-900 text-white shadow-xl shadow-neutral-200" 
                          : "bg-white border-neutral-200 text-neutral-600 hover:bg-neutral-50"
                      )}
                    >
                      {period}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {selectedAssignment ? (
              <div className="bg-white rounded-[32px] border border-neutral-200 shadow-sm overflow-hidden">
                <div className="p-6 sm:p-8 border-b border-neutral-100 bg-neutral-50/50 flex items-center justify-between">
                  <div>
                    <h3 className="text-xl font-black text-neutral-900 tracking-tight">Lançamento de Notas</h3>
                    <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest mt-1">
                      {selectedAssignment.subject} | {currentClass?.name} | {selectedPeriod}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="px-4 py-2 bg-emerald-50 text-emerald-700 rounded-xl text-xs font-black uppercase tracking-widest border border-emerald-100">
                      Escala: 0 - {getGradeScale(currentClass?.level || '').max}
                    </div>
                  </div>
                </div>
                
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[600px]">
                    <thead>
                      <tr className="border-b border-neutral-100">
                        <th className="px-3 py-3 text-center">Nº</th>
                        <th className="px-4 py-3">Estudante</th>
                        <th className="px-2 py-3 text-center">AC1</th>
                        <th className="px-2 py-3 text-center">AC2</th>
                        <th className="px-2 py-3 text-center">AC3</th>
                        <th className="px-3 py-3 text-center bg-emerald-50/50 text-emerald-800">MAC</th>
                        <th className="px-3 py-3 text-center">NPT</th>
                        {isExamClass(currentClass?.level) && <th className="px-3 py-3 text-center">Exame</th>}
                        <th className="px-3 py-3 text-center bg-blue-50/50 text-blue-800">Média</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-50">
                      {classStudents.sort((a, b) => a.name.localeCompare(b.name)).map((student, idx) => {
                        const getVal = (type: 'AC1' | 'AC2' | 'AC3' | 'MAC' | 'NPT' | 'Exame') => {
                          const found = grades.find(g => g.studentId === student.id && g.subjectId === selectedAssignment.subject && g.period === selectedPeriod && g.type === type);
                          if (found) return found.value;
                          if (type === 'MAC') {
                            const ac1 = grades.find(g => g.studentId === student.id && g.subjectId === selectedAssignment.subject && g.period === selectedPeriod && g.type === 'AC1')?.value ?? 0;
                            const ac2 = grades.find(g => g.studentId === student.id && g.subjectId === selectedAssignment.subject && g.period === selectedPeriod && g.type === 'AC2')?.value ?? 0;
                            const ac3 = grades.find(g => g.studentId === student.id && g.subjectId === selectedAssignment.subject && g.period === selectedPeriod && g.type === 'AC3')?.value ?? 0;
                            if (ac1 || ac2 || ac3) return Number(((ac1 + ac2 + ac3) / 3).toFixed(1));
                          }
                          return 0;
                        };

                        const ac1 = getVal('AC1');
                        const ac2 = getVal('AC2');
                        const ac3 = getVal('AC3');
                        const mac = getVal('MAC');
                        const npt = getVal('NPT');
                        const exame = getVal('Exame');
                        const media = isExamClass(currentClass?.level) ? (mac + npt + exame) / 3 : (mac + npt) / 2;
                        const threshold = getGradeScale(currentClass?.level || '').threshold;
                        const maxVal = getGradeScale(currentClass?.level || '').max;

                        return (
                          <tr key={student.id} className="hover:bg-neutral-50/30 transition-colors">
                            <td className="px-3 py-3 text-center text-sm font-bold text-neutral-400">{idx + 1}</td>
                            <td className="px-4 py-3">
                              <p className="font-bold text-neutral-900 tracking-tight text-sm">{student.name}</p>
                              <p className="text-[10px] font-bold text-neutral-400 uppercase">{student.bi}</p>
                            </td>
                            <td className="px-2 py-3 text-center">
                              <input 
                                type="number" 
                                min="0" max={maxVal} step="0.1"
                                value={ac1}
                                onChange={(e) => handleGradeChange(student.id, 'AC1', Number(e.target.value))}
                                className={cn("w-14 text-center py-2 bg-neutral-50 border border-neutral-200 rounded-xl font-bold text-sm focus:ring-2 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none transition-all", ac1 >= threshold ? "text-neutral-900" : "text-rose-600")}
                                title="Avaliação Contínua 1"
                              />
                            </td>
                            <td className="px-2 py-3 text-center">
                              <input 
                                type="number" 
                                min="0" max={maxVal} step="0.1"
                                value={ac2}
                                onChange={(e) => handleGradeChange(student.id, 'AC2', Number(e.target.value))}
                                className={cn("w-14 text-center py-2 bg-neutral-50 border border-neutral-200 rounded-xl font-bold text-sm focus:ring-2 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none transition-all", ac2 >= threshold ? "text-neutral-900" : "text-rose-600")}
                                title="Avaliação Contínua 2"
                              />
                            </td>
                            <td className="px-2 py-3 text-center">
                              <input 
                                type="number" 
                                min="0" max={maxVal} step="0.1"
                                value={ac3}
                                onChange={(e) => handleGradeChange(student.id, 'AC3', Number(e.target.value))}
                                className={cn("w-14 text-center py-2 bg-neutral-50 border border-neutral-200 rounded-xl font-bold text-sm focus:ring-2 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none transition-all", ac3 >= threshold ? "text-neutral-900" : "text-rose-600")}
                                title="Avaliação Contínua 3"
                              />
                            </td>
                            <td className="px-2 py-3 text-center bg-emerald-50/20">
                              <input 
                                type="number" 
                                min="0" max={maxVal} step="0.1"
                                value={mac}
                                onChange={(e) => handleGradeChange(student.id, 'MAC', Number(e.target.value))}
                                className={cn("w-16 text-center py-2 bg-emerald-100/50 border border-emerald-300 rounded-xl font-black text-sm focus:ring-2 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none transition-all", mac >= threshold ? "text-emerald-950 font-black" : "text-rose-600 font-black")}
                                title="Média de Avaliação Contínua"
                              />
                            </td>
                            <td className="px-2 py-3 text-center">
                              <input 
                                type="number" 
                                min="0" max={maxVal} step="0.1"
                                value={npt}
                                onChange={(e) => handleGradeChange(student.id, 'NPT', Number(e.target.value))}
                                className={cn("w-16 text-center py-2 bg-neutral-50 border border-neutral-200 rounded-xl font-black text-sm focus:ring-2 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none transition-all", npt >= threshold ? "text-neutral-900" : "text-rose-600")}
                              />
                            </td>
                            {isExamClass(currentClass?.level) && (
                              <td className="px-2 py-3 text-center">
                                <input 
                                  type="number" 
                                  min="0" max={maxVal} step="0.1"
                                  value={exame}
                                  onChange={(e) => handleGradeChange(student.id, 'Exame', Number(e.target.value))}
                                  className={cn("w-16 text-center py-2 bg-neutral-50 border border-neutral-200 rounded-xl font-black text-sm focus:ring-2 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none transition-all", exame >= threshold ? "text-neutral-900" : "text-rose-600")}
                                />
                              </td>
                            )}
                            <td className="px-3 py-3 text-center bg-blue-50/20">
                              <div className={cn(
                                "w-12 h-10 mx-auto rounded-xl flex items-center justify-center font-black text-sm",
                                media >= threshold ? "bg-blue-100/60 text-blue-950" : "bg-rose-100/60 text-rose-700"
                              )}>
                                {media.toFixed(1)}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                
                <div className="p-6 sm:p-8 bg-neutral-50/50 border-t border-neutral-100 flex items-center justify-between">
                  <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest">
                    As notas são guardadas automaticamente no sistema central.
                  </p>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 text-emerald-600">
                      <Check size={18} />
                      <span className="text-sm font-black">Sincronizado</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-20 text-center bg-white rounded-[32px] border border-dashed border-neutral-200">
                <div className="w-16 h-16 bg-neutral-50 rounded-full flex items-center justify-center mx-auto mb-4">
                  <GraduationCap size={24} className="text-neutral-300" />
                </div>
                <p className="text-neutral-500 font-bold">Nenhuma atribuição seleccionada</p>
                <p className="text-xs text-neutral-400 mt-1">Seleccione uma turma e disciplina acima para começar a lançar notas.</p>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
