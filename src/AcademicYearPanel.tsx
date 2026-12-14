import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Lock,
  Plus,
  ArrowRight,
  GraduationCap,
  RotateCcw,
  Award,
  AlertTriangle,
  Layers,
  Users,
  X,
  Eye,
  Sparkles,
} from 'lucide-react';
import { AcademicYearRecord, Class, School, Student } from './types';
import {
  YearRolloverPreview,
  computeYearRolloverPreview,
  getNextYearLabel,
} from './academicYears';

interface AcademicYearPanelProps {
  school: School | undefined;
  activeAcademicYear: string;
  academicYears: AcademicYearRecord[];
  allClasses: Class[];
  allStudents: Student[];
  resolveClassYear: (c: Class) => string;
  resolveStudentYear: (s: Student) => string;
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
  onSelectAcademicYear: (year: string) => void;
  onCreateAcademicYear: (newYear: string, activateImmediately: boolean) => void;
  onConfirmRollover: (preview: YearRolloverPreview) => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export function AcademicYearManagerPanel({
  school,
  activeAcademicYear,
  academicYears,
  allClasses,
  allStudents,
  resolveClassYear,
  resolveStudentYear,
  getGrade,
  getSubjectsForClass,
  calculateAnnual,
  getGradeScale,
  onSelectAcademicYear,
  onCreateAcademicYear,
  onConfirmRollover,
  showToast,
}: AcademicYearPanelProps) {
  const schoolId = school?.id || 's1';
  const [newYearInput, setNewYearInput] = useState(() => getNextYearLabel(activeAcademicYear));
  const [showNewYearForm, setShowNewYearForm] = useState(false);

  const [closingYear, setClosingYear] = useState(activeAcademicYear);
  const [targetNextYear, setTargetNextYear] = useState(() => getNextYearLabel(activeAcademicYear));
  const [preview, setPreview] = useState<YearRolloverPreview | null>(null);
  const [previewFilter, setPreviewFilter] = useState<'all' | 'promote' | 'retain' | 'graduate' | 'classes'>('all');

  const activeRecord = useMemo(
    () => academicYears.find((y) => y.year === activeAcademicYear),
    [academicYears, activeAcademicYear]
  );

  const openYears = useMemo(
    () => academicYears.filter((y) => y.status !== 'Encerrado'),
    [academicYears]
  );

  const yearStats = useMemo(() => {
    const stats = new Map<string, { classesCount: number; studentsCount: number }>();
    academicYears.forEach((y) => stats.set(y.year, { classesCount: 0, studentsCount: 0 }));

    allClasses.forEach((c) => {
      if ((c.schoolId || 's1') !== schoolId) return;
      const yr = resolveClassYear(c);
      const curr = stats.get(yr) || { classesCount: 0, studentsCount: 0 };
      curr.classesCount += 1;
      stats.set(yr, curr);
    });

    allStudents.forEach((s) => {
      if ((s.schoolId || 's1') !== schoolId) return;
      const yr = resolveStudentYear(s);
      const curr = stats.get(yr) || { classesCount: 0, studentsCount: 0 };
      curr.studentsCount += 1;
      stats.set(yr, curr);
    });

    return stats;
  }, [academicYears, allClasses, allStudents, schoolId, resolveClassYear, resolveStudentYear]);

  const handleOpenPreview = () => {
    if (!school) {
      showToast?.('Seleccione uma escola específica antes de encerrar o ano lectivo.', 'error');
      return;
    }
    const sourceYr = (closingYear || activeAcademicYear).trim();
    const destYr = (targetNextYear || getNextYearLabel(sourceYr)).trim();

    if (!destYr) {
      showToast?.('Informe o ano lectivo seguinte (ex: 2026/2027).', 'error');
      return;
    }
    if (destYr === sourceYr) {
      showToast?.('O ano lectivo seguinte deve ser diferente do ano a encerrar.', 'error');
      return;
    }

    const closingRecord = academicYears.find((y) => y.year === sourceYr);
    if (closingRecord?.status === 'Encerrado') {
      showToast?.(`O ano lectivo ${sourceYr} já foi encerrado anteriormente.`, 'warning');
      return;
    }

    const schoolClosingClasses = allClasses.filter(
      (c) => (c.schoolId || 's1') === school.id && resolveClassYear(c) === sourceYr
    );
    const schoolClosingStudents = allStudents.filter(
      (s) => (s.schoolId || 's1') === school.id && resolveStudentYear(s) === sourceYr
    );
    const existingNextYearClasses = allClasses.filter(
      (c) => (c.schoolId || 's1') === school.id && resolveClassYear(c) === destYr
    );
    const existingNextYearStudents = allStudents.filter(
      (s) => (s.schoolId || 's1') === school.id && resolveStudentYear(s) === destYr
    );

    const computed = computeYearRolloverPreview({
      school,
      closingYear: sourceYr,
      targetNextYear: destYr,
      schoolClosingClasses,
      schoolClosingStudents,
      existingNextYearClasses,
      existingNextYearStudents,
      getGrade,
      getSubjectsForClass,
      calculateAnnual,
      getGradeScale,
    });

    setPreviewFilter('all');
    setPreview(computed);
  };

  const filteredPreviewItems = useMemo(() => {
    if (!preview) return [];
    if (previewFilter === 'promote') return preview.items.filter((i) => i.action === 'promote');
    if (previewFilter === 'retain') return preview.items.filter((i) => i.action === 'retain');
    if (previewFilter === 'graduate') return preview.items.filter((i) => i.action === 'graduate');
    return preview.items;
  }, [preview, previewFilter]);

  return (
    <div className="bg-white p-6 sm:p-8 rounded-[40px] border border-neutral-200 shadow-sm space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-emerald-600 rounded-2xl flex items-center justify-center text-white shrink-0">
            <CalendarDays size={24} />
          </div>
          <div>
            <h3 className="text-2xl font-black text-neutral-900 tracking-tight">
              Anos Lectivos & Transição de Classes
            </h3>
            <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest">
              Cada ano lectivo mantém turmas, alunos, notas, faltas e finanças isolados
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setNewYearInput(getNextYearLabel(activeAcademicYear));
            setShowNewYearForm((v) => !v);
          }}
          className="px-4 py-2.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-2xl text-xs font-black flex items-center gap-2 transition-all self-start md:self-auto cursor-pointer"
        >
          <Plus size={15} />
          <span>Criar Ano Lectivo</span>
        </button>
      </div>

      {showNewYearForm && (
        <div className="p-4 bg-neutral-50 border border-neutral-200 rounded-2xl flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
          <div className="flex-1 space-y-1">
            <label className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">
              Designação do Novo Ano Lectivo
            </label>
            <input
              type="text"
              value={newYearInput}
              onChange={(e) => setNewYearInput(e.target.value)}
              placeholder="Ex: 2026/2027"
              className="w-full px-4 py-2.5 bg-white border border-neutral-200 rounded-xl text-sm font-bold outline-none focus:border-emerald-500"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                const trimmed = newYearInput.trim();
                if (!trimmed) {
                  showToast?.('Digite o ano lectivo (ex: 2026/2027).', 'error');
                  return;
                }
                onCreateAcademicYear(trimmed, true);
                setShowNewYearForm(false);
              }}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black transition-all cursor-pointer"
            >
              Criar e Activar
            </button>
            <button
              type="button"
              onClick={() => setShowNewYearForm(false)}
              className="px-3 py-2.5 bg-white border border-neutral-200 text-neutral-600 rounded-xl text-xs font-bold hover:bg-neutral-100 cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Lista de Anos Lectivos da Escola */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {academicYears.map((yr) => {
          const isSelected = yr.year === activeAcademicYear;
          const st = yearStats.get(yr.year) || { classesCount: 0, studentsCount: 0 };
          const isClosed = yr.status === 'Encerrado';

          return (
            <div
              key={yr.id}
              className={`p-5 rounded-3xl border transition-all flex flex-col justify-between gap-4 ${
                isSelected
                  ? 'border-emerald-500 bg-emerald-50/40 shadow-sm'
                  : 'border-neutral-200 bg-neutral-50/50 hover:border-neutral-300'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-lg font-black text-neutral-900 tracking-tight">
                    {yr.year}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1 ${
                      isClosed
                        ? 'bg-neutral-200 text-neutral-700'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {isClosed ? <Lock size={11} /> : <CheckCircle2 size={11} />}
                    {yr.status}
                  </span>
                </div>

                <div className="flex items-center gap-4 text-xs font-bold text-neutral-600">
                  <span className="inline-flex items-center gap-1.5">
                    <Layers size={14} className="text-neutral-400" />
                    {st.classesCount} turmas
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Users size={14} className="text-neutral-400" />
                    {st.studentsCount} alunos
                  </span>
                </div>

                {yr.summary && (
                  <div className="p-2.5 bg-white rounded-xl border border-neutral-200/80 text-[11px] space-y-1">
                    <p className="font-black text-neutral-700">
                      Transição para {yr.summary.targetNextYear}:
                    </p>
                    <p className="text-neutral-600 font-semibold">
                      <span className="text-emerald-700 font-black">{yr.summary.approvedCount} aprovados</span>
                      {' · '}
                      <span className="text-rose-600 font-black">{yr.summary.failedCount} reprovados</span>
                      {yr.summary.graduatedCount > 0 && (
                        <>
                          {' · '}
                          <span className="text-indigo-700 font-black">{yr.summary.graduatedCount} concluintes</span>
                        </>
                      )}
                    </p>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => onSelectAcademicYear(yr.year)}
                className={`w-full py-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-white border border-neutral-200 text-neutral-800 hover:bg-neutral-100'
                }`}
              >
                <Eye size={14} />
                <span>{isSelected ? 'Ano em Visualização' : isClosed ? 'Consultar Histórico' : 'Activar este Ano'}</span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Painel de Encerramento e Promoção Automática */}
      <div className="p-6 rounded-3xl border border-amber-200 bg-amber-50/50 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2 text-amber-900">
              <GraduationCap size={20} />
              <h4 className="text-base font-black tracking-tight">
                Encerramento do Ano Lectivo & Transição Automática
              </h4>
            </div>
            <p className="text-xs font-medium text-amber-900/80 leading-relaxed">
              Ao encerrar o ano lectivo, o sistema calcula a pauta final de cada estudante: os alunos{' '}
              <strong className="font-black">Aprovados</strong> sobem automaticamente para a{' '}
              <strong className="font-black">classe posterior</strong> no novo ano lectivo, os alunos{' '}
              <strong className="font-black">Reprovados permanecem nas mesmas classes</strong> para repetência e os registos do ano encerrado ficam preservados em separado.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div className="space-y-1.5">
            <label className="text-[10px] font-black text-amber-900/70 uppercase tracking-widest ml-1">
              Ano a Encerrar
            </label>
            <select
              value={openYears.some((y) => y.year === closingYear) ? closingYear : (openYears[0]?.year || activeAcademicYear)}
              onChange={(e) => {
                setClosingYear(e.target.value);
                setTargetNextYear(getNextYearLabel(e.target.value));
              }}
              className="w-full px-4 py-3 bg-white border border-amber-200 rounded-2xl text-sm font-black text-neutral-900 outline-none focus:border-amber-500"
            >
              {academicYears.map((yr) => (
                <option key={yr.year} value={yr.year} disabled={yr.status === 'Encerrado'}>
                  {yr.year} ({yr.status})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] font-black text-amber-900/70 uppercase tracking-widest ml-1">
              Novo Ano Lectivo (Destino)
            </label>
            <input
              type="text"
              value={targetNextYear}
              onChange={(e) => setTargetNextYear(e.target.value)}
              placeholder="Ex: 2026/2027"
              className="w-full px-4 py-3 bg-white border border-amber-200 rounded-2xl text-sm font-black text-neutral-900 outline-none focus:border-amber-500"
            />
          </div>

          <button
            type="button"
            disabled={activeRecord?.status === 'Encerrado' && openYears.length === 0}
            onClick={handleOpenPreview}
            className="px-5 py-3.5 bg-neutral-900 hover:bg-neutral-800 disabled:opacity-50 text-white rounded-2xl text-xs font-black transition-all active:scale-95 flex items-center justify-center gap-2 shadow-md cursor-pointer"
          >
            <Sparkles size={15} />
            <span>Encerrar Ano & Calcular Transições</span>
            <ArrowRight size={15} />
          </button>
        </div>
      </div>

      {/* Modal de Pré-Visualização do Encerramento */}
      {preview && (
        <div className="fixed inset-0 bg-neutral-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-[32px] border border-neutral-200 shadow-2xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-5 border-b border-neutral-100 flex items-center justify-between gap-4 bg-neutral-50/70">
              <div>
                <h3 className="text-xl font-black text-neutral-900 tracking-tight">
                  Pré-visualização do Encerramento: {preview.closingYear} → {preview.targetNextYear}
                </h3>
                <p className="text-xs font-bold text-neutral-500">
                  Verifique a transição de classe de cada aluno antes de confirmar o encerramento definitivo
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="p-2 rounded-xl bg-white border border-neutral-200 text-neutral-500 hover:text-neutral-900 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* KPIs do Rollover */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="p-3.5 rounded-2xl bg-neutral-50 border border-neutral-200">
                  <p className="text-[10px] font-black uppercase text-neutral-400">Total Alunos</p>
                  <p className="text-2xl font-black text-neutral-900">{preview.counts.totalStudents}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                  <p className="text-[10px] font-black uppercase text-emerald-700">Aprovados (Sobem)</p>
                  <p className="text-2xl font-black text-emerald-800">{preview.counts.approvedCount}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200">
                  <p className="text-[10px] font-black uppercase text-rose-700">Reprovados (Repetência)</p>
                  <p className="text-2xl font-black text-rose-700">{preview.counts.failedCount}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200">
                  <p className="text-[10px] font-black uppercase text-indigo-700">Concluintes</p>
                  <p className="text-2xl font-black text-indigo-800">{preview.counts.graduatedCount}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200">
                  <p className="text-[10px] font-black uppercase text-amber-800">Novas Turmas</p>
                  <p className="text-2xl font-black text-amber-900">{preview.counts.classesCreatedCount}</p>
                </div>
              </div>

              {typeof school?.maxClasses === 'number' &&
                school.maxClasses > 0 &&
                preview.counts.classesCreatedCount > school.maxClasses && (
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 flex items-start gap-3 text-xs text-amber-900">
                    <AlertTriangle size={18} className="shrink-0 text-amber-600 mt-0.5" />
                    <p className="font-semibold">
                      Nota: a transição automática criará {preview.counts.classesCreatedCount} turmas no novo ano lectivo{' '}
                      {preview.targetNextYear}, acima do limite configurado de {school.maxClasses} turmas da escola. As turmas necessárias serão criadas para não perder matrículas.
                    </p>
                  </div>
                )}

              {/* Abas de filtro da pré-visualização */}
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'all', label: `Todos os Alunos (${preview.items.length})` },
                  { id: 'promote', label: `Aprovados → Classe Seguinte (${preview.counts.approvedCount})` },
                  { id: 'retain', label: `Reprovados → Mesma Classe (${preview.counts.failedCount})` },
                  { id: 'graduate', label: `Concluintes (${preview.counts.graduatedCount})` },
                  { id: 'classes', label: `Turmas a Criar (${preview.classesToCreate.length})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPreviewFilter(tab.id as any)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                      previewFilter === tab.id
                        ? 'bg-neutral-900 text-white'
                        : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {previewFilter === 'classes' ? (
                <div className="border border-neutral-200 rounded-2xl overflow-hidden">
                  {preview.classesToCreate.length === 0 ? (
                    <p className="p-8 text-center text-xs font-bold text-neutral-400">
                      Todas as turmas de destino já existem em {preview.targetNextYear}.
                    </p>
                  ) : (
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-neutral-50 border-b border-neutral-200 text-[10px] font-black uppercase text-neutral-500">
                        <tr>
                          <th className="p-3">Turma Nova ({preview.targetNextYear})</th>
                          <th className="p-3">Classe / Nível</th>
                          <th className="p-3">Subsistema</th>
                          <th className="p-3">Turno</th>
                          <th className="p-3">Lotação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100 font-semibold">
                        {preview.classesToCreate.map((c) => (
                          <tr key={c.id} className="hover:bg-neutral-50">
                            <td className="p-3 font-black text-neutral-900">{c.name}</td>
                            <td className="p-3">{c.level}</td>
                            <td className="p-3 text-neutral-600">{c.subsystem || 'Ensino Geral'}</td>
                            <td className="p-3">{c.shift}</td>
                            <td className="p-3">{c.capacity} lugares</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              ) : (
                <div className="border border-neutral-200 rounded-2xl overflow-x-auto">
                  {filteredPreviewItems.length === 0 ? (
                    <p className="p-8 text-center text-xs font-bold text-neutral-400">
                      Nenhum aluno nesta categoria para o ano lectivo {preview.closingYear}.
                    </p>
                  ) : (
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-neutral-50 border-b border-neutral-200 text-[10px] font-black uppercase text-neutral-500">
                        <tr>
                          <th className="p-3">Aluno</th>
                          <th className="p-3">Turma em {preview.closingYear}</th>
                          <th className="p-3 text-center">Média Anual</th>
                          <th className="p-3 text-center">Resultado</th>
                          <th className="p-3">Destino em {preview.targetNextYear}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100">
                        {filteredPreviewItems.map((item) => (
                          <tr key={item.student.id} className="hover:bg-neutral-50/70">
                            <td className="p-3">
                              <p className="font-black text-neutral-900">{item.student.name}</p>
                              <p className="text-[10px] font-bold text-neutral-400">{item.student.bi}</p>
                            </td>
                            <td className="p-3 font-bold text-neutral-700">
                              {item.sourceClass ? `${item.sourceClass.name} (${item.sourceClass.level})` : 'Sem turma'}
                            </td>
                            <td className="p-3 text-center font-black">
                              <span className={item.average >= item.threshold ? 'text-emerald-700' : 'text-rose-600'}>
                                {item.average.toFixed(1)}
                              </span>
                            </td>
                            <td className="p-3 text-center">
                              <span
                                className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase inline-flex items-center gap-1 ${
                                  item.result === 'Aprovado'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : item.result === 'Reprovado'
                                    ? 'bg-rose-100 text-rose-700'
                                    : item.result === 'Concluído'
                                    ? 'bg-indigo-100 text-indigo-800'
                                    : 'bg-neutral-100 text-neutral-600'
                                }`}
                              >
                                {item.result === 'Concluído' && <Award size={11} />}
                                {item.result === 'Reprovado' && <RotateCcw size={11} />}
                                {item.result}
                              </span>
                            </td>
                            <td className="p-3 font-bold text-neutral-800">
                              {item.targetClassName}
                              {item.willCreateTargetClass && (
                                <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-black uppercase">
                                  Nova Turma
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-neutral-100 bg-neutral-50/70 flex flex-col sm:flex-row items-center justify-between gap-3">
              <p className="text-[11px] font-bold text-neutral-500">
                Os dados de {preview.closingYear} ficam guardados intactos. O sistema mudará automaticamente para {preview.targetNextYear}.
              </p>
              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="px-5 py-2.5 rounded-xl bg-white border border-neutral-200 text-xs font-bold text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onConfirmRollover(preview);
                    setPreview(null);
                  }}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-md shadow-emerald-600/20 flex items-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 size={15} />
                  <span>Confirmar Encerramento & Transição</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
