import { Grade } from './types';

export const GRADES_STORAGE_KEY = 'edugest_grades';
const GRADES_IDB_FLAG_KEY = 'edugest_grades_in_idb';
const IDB_NAME = 'edugest_db';
const IDB_STORE = 'kv';
const IDB_VERSION = 1;

type CompactGradeTuple = [
  string, // 0: studentId
  string, // 1: subjectId
  Grade['period'], // 2: period
  Grade['type'], // 3: type
  number, // 4: value
  (string | undefined)?, // 5: schoolId
  (string | undefined)?, // 6: academicYear
  (number | undefined)?, // 7: notaExame
  (number | undefined)? // 8: notaRecurso
];

type CompactGradesPayload = {
  v: 2;
  r: CompactGradeTuple[];
};

export function getGradeKey(g: Pick<Grade, 'studentId' | 'subjectId' | 'period' | 'type'>): string {
  return `${g.studentId}\0${g.subjectId}\0${g.period}\0${g.type}`;
}

export function isMeaningfulGrade(g: Grade): boolean {
  if (Number(g.value) > 0) return true;
  if (g.notaExame !== undefined && g.notaExame !== null && Number(g.notaExame) > 0) return true;
  if (g.notaRecurso !== undefined && g.notaRecurso !== null && Number(g.notaRecurso) > 0) return true;
  return false;
}

export function compactGrades(grades: Grade[]): Grade[] {
  if (!Array.isArray(grades) || grades.length === 0) return [];
  const map = new Map<string, Grade>();
  for (let i = 0; i < grades.length; i++) {
    const g = grades[i];
    if (!g || !g.studentId || !g.subjectId) continue;
    const key = getGradeKey(g);
    if (isMeaningfulGrade(g)) {
      map.set(key, g);
    } else {
      map.delete(key);
    }
  }
  return Array.from(map.values());
}

function toCompactTuple(g: Grade): CompactGradeTuple {
  const tuple: CompactGradeTuple = [
    g.studentId,
    g.subjectId,
    g.period,
    g.type,
    Number(g.value) || 0,
  ];
  const hasSchool = g.schoolId !== undefined && g.schoolId !== '';
  const hasYear = g.academicYear !== undefined && g.academicYear !== '';
  const hasExame = g.notaExame !== undefined && g.notaExame !== null;
  const hasRecurso = g.notaRecurso !== undefined && g.notaRecurso !== null;

  if (hasSchool || hasYear || hasExame || hasRecurso) {
    tuple[5] = hasSchool ? g.schoolId : undefined;
  }
  if (hasYear || hasExame || hasRecurso) {
    tuple[6] = hasYear ? g.academicYear : undefined;
  }
  if (hasExame || hasRecurso) {
    tuple[7] = hasExame ? Number(g.notaExame) : undefined;
  }
  if (hasRecurso) {
    tuple[8] = Number(g.notaRecurso);
  }
  return tuple;
}

function fromCompactTuple(t: CompactGradeTuple): Grade | null {
  if (!Array.isArray(t) || t.length < 5) return null;
  const g: Grade = {
    studentId: String(t[0]),
    subjectId: String(t[1]),
    period: t[2],
    type: t[3],
    value: Number(t[4]) || 0,
  };
  if (t[5] !== undefined && t[5] !== null && t[5] !== '') g.schoolId = String(t[5]);
  if (t[6] !== undefined && t[6] !== null && t[6] !== '') g.academicYear = String(t[6]);
  if (t[7] !== undefined && t[7] !== null) g.notaExame = Number(t[7]);
  if (t[8] !== undefined && t[8] !== null) g.notaRecurso = Number(t[8]);
  return g;
}

export function encodeGradesCompact(grades: Grade[]): string {
  const compacted = compactGrades(grades);
  if (compacted.length === 0) return '[]';
  const payload: CompactGradesPayload = {
    v: 2,
    r: compacted.map(toCompactTuple),
  };
  return JSON.stringify(payload);
}

export function decodeGrades(raw: string | null): Grade[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return compactGrades(parsed as Grade[]);
    }
    if (parsed && parsed.v === 2 && Array.isArray(parsed.r)) {
      const rows: Grade[] = [];
      for (let i = 0; i < parsed.r.length; i++) {
        const g = fromCompactTuple(parsed.r[i]);
        if (g) rows.push(g);
      }
      return compactGrades(rows);
    }
    return [];
  } catch {
    return [];
  }
}

export function safeLocalStorageSetItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    console.warn(`[Storage] Não foi possível gravar '${key}' no localStorage:`, err);
    return false;
  }
}

export function safeLocalStorageRemoveItem(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore storage access errors
  }
}

function openGradesDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Falha ao abrir IndexedDB'));
  });
}

async function saveGradesToIndexedDB(grades: Grade[]): Promise<void> {
  try {
    const db = await openGradesDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(encodeGradesCompact(grades), GRADES_STORAGE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (err) {
    console.warn('[Storage] Falha ao gravar notas no IndexedDB:', err);
  }
}

export async function loadGradesFromIndexedDB(): Promise<Grade[] | null> {
  try {
    const db = await openGradesDB();
    const raw = await new Promise<string | undefined>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(GRADES_STORAGE_KEY);
      req.onsuccess = () => resolve(req.result as string | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (typeof raw !== 'string') return null;
    return decodeGrades(raw);
  } catch (err) {
    console.warn('[Storage] Falha ao ler notas do IndexedDB:', err);
    return null;
  }
}

export async function clearGradesIndexedDB(): Promise<void> {
  try {
    const db = await openGradesDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.delete(GRADES_STORAGE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore cleanup failures
  }
}

export function isGradesStoredInIndexedDB(): boolean {
  try {
    return localStorage.getItem(GRADES_IDB_FLAG_KEY) === '1';
  } catch {
    return false;
  }
}

function tryTrimAuditLogs(): void {
  try {
    const raw = localStorage.getItem('edugest_audit_logs');
    if (!raw || raw.length < 20000) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 60) {
      localStorage.setItem('edugest_audit_logs', JSON.stringify(parsed.slice(0, 60)));
    }
  } catch {
    // ignore
  }
}

export function loadGradesFromLocalStorage(): Grade[] {
  try {
    const raw = localStorage.getItem(GRADES_STORAGE_KEY);
    if (!raw) return [];
    const loaded = decodeGrades(raw);
    // If legacy verbose format was stored, opportunistically compact it right away to free quota.
    if (!raw.startsWith('{"v":2,')) {
      saveGradesToStorage(loaded);
    }
    return loaded;
  } catch {
    return [];
  }
}

export function saveGradesToStorage(grades: Grade[]): void {
  const compacted = compactGrades(grades);
  if (compacted.length === 0) {
    safeLocalStorageSetItem(GRADES_STORAGE_KEY, '[]');
    safeLocalStorageRemoveItem(GRADES_IDB_FLAG_KEY);
    void clearGradesIndexedDB();
    return;
  }

  const encoded = encodeGradesCompact(compacted);
  if (safeLocalStorageSetItem(GRADES_STORAGE_KEY, encoded)) {
    if (isGradesStoredInIndexedDB()) {
      safeLocalStorageRemoveItem(GRADES_IDB_FLAG_KEY);
      void clearGradesIndexedDB();
    }
    return;
  }

  // Quota exceeded: trim verbose audit logs and clear previous oversized value before retrying.
  // Some mobile browsers check quota before releasing the replaced key's storage.
  tryTrimAuditLogs();
  safeLocalStorageRemoveItem(GRADES_STORAGE_KEY);
  if (safeLocalStorageSetItem(GRADES_STORAGE_KEY, encoded)) {
    if (isGradesStoredInIndexedDB()) {
      safeLocalStorageRemoveItem(GRADES_IDB_FLAG_KEY);
      void clearGradesIndexedDB();
    }
    return;
  }

  // Still over localStorage quota: persist safely in IndexedDB.
  safeLocalStorageSetItem(GRADES_IDB_FLAG_KEY, '1');
  void saveGradesToIndexedDB(compacted);
}
