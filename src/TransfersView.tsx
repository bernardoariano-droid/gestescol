import React, { useMemo, useState } from 'react';
import { Plus, RotateCcw, X, Search } from 'lucide-react';
import { Student, Class } from './types';

interface TransferRecord {
  id: string;
  studentId: string;
  studentName: string;
  className: string;
  date: string;
  destination: string;
  reason?: string;
}

interface TransfersViewProps {
  students: Student[];
  classes?: Class[];
  onUpdateStudent?: (student: Student) => void;
  showToast?: (message: string, type: 'success' | 'error' | 'info' | 'warning') => void;
}

const STORAGE_KEY = 'edugest_transfers_records';

export function TransfersView({ students, classes = [], onUpdateStudent, showToast }: TransfersViewProps) {
  const [records, setRecords] = useState<TransferRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [destination, setDestination] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState('');
  const [search, setSearch] = useState('');

  const classMap = useMemo(() => {
    const m = new Map<string, Class>();
    classes.forEach((c) => m.set(c.id, c));
    return m;
  }, [classes]);

  const recordByStudent = useMemo(() => {
    const m = new Map<string, TransferRecord>();
    records.forEach((r) => m.set(r.studentId, r));
    return m;
  }, [records]);

  const transferredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => s.enrollmentStatus === 'Transferido')
      .filter((s) => {
        if (!q) return true;
        const rec = recordByStudent.get(s.id);
        return (
          s.name.toLowerCase().includes(q) ||
          (rec?.destination || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'pt'));
  }, [students, search, recordByStudent]);

  const eligibleStudents = useMemo(
    () =>
      students
        .filter((s) => s.enrollmentStatus !== 'Transferido')
        .sort((a, b) => a.name.localeCompare(b.name, 'pt')),
    [students]
  );

  const saveRecords = (next: TransferRecord[]) => {
    setRecords(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const handleCreateTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    const st = students.find((s) => s.id === selectedStudentId);
    if (!st) return;

    const cls = classMap.get(st.classId);
    const newRec: TransferRecord = {
      id: `tr_${Date.now()}`,
      studentId: st.id,
      studentName: st.name,
      className: cls?.name || 'Sem Turma',
      date: date || new Date().toISOString().slice(0, 10),
      destination: destination.trim() || 'Não especificada',
      reason: reason.trim()
    };

    saveRecords([newRec, ...records.filter((r) => r.studentId !== st.id)]);
    onUpdateStudent?.({ ...st, enrollmentStatus: 'Transferido' });
    showToast?.(`Transferência registada para ${st.name}.`, 'success');
    setIsModalOpen(false);
    setSelectedStudentId('');
    setDestination('');
    setReason('');
  };

  const handleRevertTransfer = (st: Student) => {
    onUpdateStudent?.({ ...st, enrollmentStatus: 'Matriculado' });
    saveRecords(records.filter((r) => r.studentId !== st.id));
    showToast?.(`${st.name} revertido para o estado Matriculado.`, 'info');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar aluno ou escola de destino..."
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-neutral-200 rounded-xl text-sm outline-none focus:border-emerald-600"
          />
        </div>
        {onUpdateStudent && (
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 bg-emerald-600 text-white px-5 py-2.5 rounded-xl hover:bg-emerald-700 text-sm font-semibold transition-colors cursor-pointer"
          >
            <Plus size={18} />
            Registar Transferência
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-neutral-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-neutral-100 flex items-center justify-between text-xs text-neutral-500">
          <span className="font-semibold text-neutral-800">Alunos Transferidos</span>
          <span className="font-mono tabular-nums">{transferredStudents.length} registos</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                <th className="px-5 py-3.5">Aluno</th>
                <th className="px-4 py-3.5">Turma</th>
                <th className="px-4 py-3.5">Data</th>
                <th className="px-4 py-3.5">Escola de Destino</th>
                <th className="px-4 py-3.5">Estado</th>
                {onUpdateStudent && <th className="px-5 py-3.5 text-right">Acção</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 text-sm">
              {transferredStudents.map((st) => {
                const rec = recordByStudent.get(st.id);
                const cls = classMap.get(st.classId);
                return (
                  <tr key={st.id} className="hover:bg-neutral-50 transition-colors">
                    <td className="px-5 py-3.5 font-semibold text-neutral-900">{st.name}</td>
                    <td className="px-4 py-3.5 text-neutral-600">{cls?.name || rec?.className || '—'}</td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-xs text-neutral-600">
                      {rec?.date || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-neutral-600">{rec?.destination || 'Não especificada'}</td>
                    <td className="px-4 py-3.5 text-xs font-semibold text-indigo-700">Transferido</td>
                    {onUpdateStudent && (
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleRevertTransfer(st)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-900 px-3 py-1.5 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer"
                          title="Reverter para Matriculado"
                        >
                          <RotateCcw size={13} />
                          Reverter
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
              {transferredStudents.length === 0 && (
                <tr>
                  <td colSpan={onUpdateStudent ? 6 : 5} className="px-6 py-12 text-center text-sm text-neutral-500">
                    Nenhum aluno transferido registado. Os alunos marcados como &ldquo;Transferido&rdquo; são contabilizados automaticamente no Aproveitamento Escolar.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="bg-white border border-neutral-200 rounded-2xl w-full max-w-md p-6 space-y-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-neutral-900">Registar Transferência</h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateTransfer} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-600 mb-1.5">Aluno</label>
                <select
                  required
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-sm font-medium outline-none focus:border-emerald-600"
                >
                  <option value="">Seleccionar aluno...</option>
                  {eligibleStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({classMap.get(s.classId)?.name || 'Sem Turma'})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-600 mb-1.5">Escola de Destino</label>
                <input
                  type="text"
                  required
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="Ex: Escola Primária Nº 104"
                  className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-sm outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-600 mb-1.5">Data da Transferência</label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-sm outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-600 mb-1.5">Observações (opcional)</label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ex: Mudança de residência"
                  className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-sm outline-none focus:border-emerald-600"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-600 hover:bg-neutral-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white cursor-pointer"
                >
                  Confirmar Transferência
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
