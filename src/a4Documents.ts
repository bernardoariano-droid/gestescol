import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AbsenceRecord, Class, SchoolSettings, Student } from './types';

export function formatDatePT(dateStr?: string): string {
  if (!dateStr || !dateStr.trim()) return 'N/D';
  const trimmed = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const [y, m, d] = trimmed.slice(0, 10).split('-');
    return `${d}/${m}/${y}`;
  }
  return trimmed;
}

export function formatLongDatePT(date: Date = new Date()): string {
  const months = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];
  const day = String(date.getDate()).padStart(2, '0');
  return `${day} de ${months[date.getMonth()]} de ${date.getFullYear()}`;
}

const NUMBER_WORDS_PT: Record<number, string> = {
  0: 'Zero',
  1: 'Um',
  2: 'Dois',
  3: 'Três',
  4: 'Quatro',
  5: 'Cinco',
  6: 'Seis',
  7: 'Sete',
  8: 'Oito',
  9: 'Nove',
  10: 'Dez',
  11: 'Onze',
  12: 'Doze',
  13: 'Treze',
  14: 'Catorze',
  15: 'Quinze',
  16: 'Dezasseis',
  17: 'Dezassete',
  18: 'Dezoito',
  19: 'Dezanove',
  20: 'Vinte',
};

export function gradeToWordsPT(val: number | string, includeUnit = true): string {
  if (val === null || val === undefined) return '---';
  const raw = typeof val === 'string' ? val.replace(',', '.').replace(/[^0-9.-]/g, '') : String(val);
  if (!raw) return '---';
  const num = Number(raw);
  if (isNaN(num)) return '---';

  const rounded = Math.round(num * 10) / 10;
  const intPart = Math.floor(rounded);
  const decPart = Math.round((rounded - intPart) * 10);

  const intWord = NUMBER_WORDS_PT[intPart] ?? String(intPart);
  if (decPart === 0) {
    if (!includeUnit) return intWord;
    return `${intWord} ${intPart === 1 ? 'valor' : 'valores'}`;
  }
  const decWord = (NUMBER_WORDS_PT[decPart] ?? String(decPart)).toLowerCase();
  if (!includeUnit) return `${intWord} vírgula ${decWord}`;
  return `${intWord} vírgula ${decWord} valores`;
}

export function computeStudentAttendanceSummary(studentId: string, absences?: AbsenceRecord[]) {
  const records = (absences || []).filter((a) => a.studentId === studentId);
  const unjustifiedLessons = records
    .filter((a) => a.status === 'Injustificada')
    .reduce((acc, a) => acc + (Number(a.lessonsCount) || 1), 0);
  const justifiedLessons = records
    .filter((a) => a.status === 'Justificada')
    .reduce((acc, a) => acc + (Number(a.lessonsCount) || 1), 0);
  const totalLessonsMissed = unjustifiedLessons + justifiedLessons;
  const referenceAnnualLessons = 200;
  const percentage = totalLessonsMissed === 0
    ? 100
    : Math.max(0, Math.min(100, Math.round(((referenceAnnualLessons - unjustifiedLessons) / referenceAnnualLessons) * 100)));

  const detail = totalLessonsMissed === 0
    ? 'Sem faltas registadas'
    : `${unjustifiedLessons} injust. / ${justifiedLessons} just.`;

  return {
    percentage,
    unjustifiedLessons,
    justifiedLessons,
    totalLessonsMissed,
    detail,
    label: `${percentage}%`,
  };
}

export interface BoletimGradeRow {
  subject: string;
  mt1: number;
  mt2: number;
  mt3: number;
  exame?: number;
  rec?: number;
  mfd: number;
  status: string;
}

export interface BoletimPdfEntry {
  student: Student;
  sClass?: Class;
  subsystem: string;
  isExam: boolean;
  threshold: number;
  maxScale: number;
  rows: BoletimGradeRow[];
  mfdGlobal: number;
  passedCount: number;
  finalResult: string;
  attendanceLabel: string;
  attendanceDetail: string;
  behavior: string;
}

function getImgFormat(dataUrl: string | null): 'PNG' | 'JPEG' | 'WEBP' {
  if (!dataUrl) return 'PNG';
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) return 'JPEG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'PNG';
}

function drawCenteredSchoolName(
  doc: jsPDF,
  schoolName: string | undefined,
  pageWidth: number,
  startY: number,
  lineHeight = 4.4,
  horizontalMargin = 18
): number {
  const text = (schoolName || 'INSTITUIÇÃO DE ENSINO').trim().toUpperCase();
  const lines = doc.splitTextToSize(text, pageWidth - horizontalMargin * 2) as string[];
  let y = startY;
  lines.forEach((line, idx) => {
    doc.text(line, pageWidth / 2, y, { align: 'center' });
    if (idx < lines.length - 1) {
      y += lineHeight;
    }
  });
  return y;
}

export function generateBoletinsA4PDF(
  entries: BoletimPdfEntry[],
  schoolSettings: SchoolSettings,
  insignia: string | null,
  filename: string
) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const pageHeight = doc.internal.pageSize.getHeight(); // 297
  const todayStr = formatLongDatePT(new Date());

  entries.forEach((entry, idx) => {
    if (idx > 0) doc.addPage();

    // Papel A4 Branco
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');

    // Moldura fina institucional
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.rect(8, 8, pageWidth - 16, pageHeight - 16);

    // Insígnia
    let y = 13;
    if (insignia) {
      try {
        doc.addImage(insignia, getImgFormat(insignia), pageWidth / 2 - 6.5, y, 13, 13);
        y += 16;
      } catch {
        y += 2;
      }
    }

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(31, 41, 55);
    doc.text((schoolSettings.republica || 'REPÚBLICA DE ANGOLA').toUpperCase(), pageWidth / 2, y, { align: 'center' });
    y += 3.8;

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(75, 85, 99);
    doc.text(schoolSettings.direccaoMunicipal || 'Ministério da Educação', pageWidth / 2, y, { align: 'center' });
    y += 4.2;

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(17, 24, 39);
    y = drawCenteredSchoolName(doc, schoolSettings.nomeEscola, pageWidth, y, 4.4);
    y += 5;

    doc.setDrawColor(17, 24, 39);
    doc.setLineWidth(0.5);
    doc.line(14, y, pageWidth - 14, y);
    y += 5;

    doc.setFontSize(11);
    doc.setFont('Helvetica', 'bold');
    doc.setTextColor(17, 24, 39);
    doc.text(`BOLETIM DE NOTAS INDIVIDUAL • ANO LECTIVO ${schoolSettings.anoLectivo}`, pageWidth / 2, y, { align: 'center' });
    y += 5;

    // Ficha do Aluno
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.rect(14, y, pageWidth - 28, 28, 'FD');

    doc.setFontSize(8);
    doc.setFont('Helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('ALUNO(A):', 17, y + 5.5);
    doc.setFontSize(9.5);
    doc.setTextColor(17, 24, 39);
    doc.text(entry.student.name.toUpperCase(), 35, y + 5.5);

    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text('B.I. Nº:', 138, y + 5.5);
    doc.setTextColor(17, 24, 39);
    doc.text(entry.student.bi || 'N/D', 150, y + 5.5);

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(55, 65, 81);
    doc.text(`Turma: ${entry.sClass?.name || 'N/D'}  |  Classe: ${entry.sClass?.level || 'N/D'}  |  Turno: ${entry.sClass?.shift || 'N/D'}`, 17, y + 11.5);
    doc.text(`Subsistema: ${entry.subsystem}${entry.sClass?.course ? `  |  Curso: ${entry.sClass.course}` : ''}`, 17, y + 16.8);
    doc.text(`Nascimento: ${formatDatePT(entry.student.birthDate)}  |  Género: ${entry.student.gender === 'M' ? 'Masculino' : 'Feminino'}  |  Situação: ${entry.student.enrollmentStatus}`, 17, y + 22.1);
    doc.text(`Encarregado: ${entry.student.guardianName || 'N/D'} (${entry.student.guardianPhone || 'N/D'})`, 17, y + 26.2);

    y += 32;

    const headRow = entry.isExam
      ? ['Nº', 'Disciplina', '1º Trim', '2º Trim', '3º Trim', 'Exame', 'REC', 'MFD', 'Situação']
      : ['Nº', 'Disciplina', '1º Trim', '2º Trim', '3º Trim', 'MFD', 'Situação'];

    const bodyRows = entry.rows.map((r, i) => {
      if (entry.isExam) {
        return [
          String(i + 1),
          r.subject,
          String(r.mt1),
          String(r.mt2),
          String(r.mt3),
          r.exame && r.exame > 0 ? String(r.exame) : '-',
          r.rec && r.rec > 0 ? String(r.rec) : '-',
          String(r.mfd),
          r.status,
        ];
      }
      return [
        String(i + 1),
        r.subject,
        String(r.mt1),
        String(r.mt2),
        String(r.mt3),
        String(r.mfd),
        r.status,
      ];
    });

    autoTable(doc, {
      startY: y,
      head: [headRow],
      body: bodyRows,
      theme: 'grid',
      margin: { left: 14, right: 14 },
      styles: {
        font: 'Helvetica',
        fontSize: 8.2,
        cellPadding: 2.3,
        textColor: [17, 24, 39],
        fillColor: [255, 255, 255],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
        halign: 'center',
        valign: 'middle',
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [17, 24, 39],
        fontStyle: 'bold',
        fontSize: 8,
      },
      columnStyles: {
        0: { cellWidth: 9 },
        1: { halign: 'left', fontStyle: 'bold' },
      },
      didParseCell: (data) => {
        if (data.section === 'body') {
          const valStr = String(data.cell.raw || '');
          if (data.column.index >= 2 && data.column.index < headRow.length - 1) {
            const num = Number(valStr);
            if (!isNaN(num) && valStr !== '-' && num < entry.threshold) {
              data.cell.styles.textColor = [190, 18, 60];
              data.cell.styles.fontStyle = 'bold';
            }
          }
          if (data.column.index === headRow.length - 1) {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.textColor = valStr === 'Apto' ? [4, 120, 87] : [190, 18, 60];
          }
        }
      },
    });

    const finalTableY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 90;
    const summaryY = Math.min(finalTableY + 6, pageHeight - 68);

    // Caixas de resumo (4 colunas)
    const boxGap = 3;
    const boxWidth = (pageWidth - 28 - boxGap * 3) / 4;
    const summaryItems = [
      { label: 'MÉDIA GERAL ANUAL', value: `${entry.mfdGlobal.toFixed(1)} / ${entry.maxScale}`, sub: `${entry.passedCount}/${entry.rows.length} positivas` },
      { label: 'RESULTADO FINAL', value: entry.finalResult.toUpperCase(), sub: `Mínimo: ${entry.threshold} val.` },
      { label: 'ASSIDUIDADE', value: entry.attendanceLabel, sub: entry.attendanceDetail },
      { label: 'COMPORTAMENTO', value: entry.behavior, sub: 'Avaliação de Conduta' },
    ];

    summaryItems.forEach((item, sIdx) => {
      const bx = 14 + sIdx * (boxWidth + boxGap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.rect(bx, summaryY, boxWidth, 18, 'FD');

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.text(item.label, bx + boxWidth / 2, summaryY + 4.8, { align: 'center' });

      doc.setFontSize(9.5);
      doc.setTextColor(17, 24, 39);
      doc.text(item.value, bx + boxWidth / 2, summaryY + 11, { align: 'center' });

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(71, 85, 105);
      doc.text(item.sub, bx + boxWidth / 2, summaryY + 15.6, { align: 'center' });
    });

    // Data & Assinaturas
    const sigTop = Math.max(summaryY + 28, pageHeight - 44);
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(55, 65, 81);
    doc.text(`Emitido em ${todayStr}`, pageWidth - 14, sigTop - 8, { align: 'right' });

    const sigCols = [
      { title: 'O Director de Turma / Professor', name: '' },
      { title: 'O Subdirector Pedagógico', name: schoolSettings.subdirectorName || '' },
      { title: 'O Director da Escola', name: schoolSettings.directorName || '' },
    ];
    const colW = (pageWidth - 28) / 3;
    sigCols.forEach((sig, cIdx) => {
      const cx = 14 + cIdx * colW + colW / 2;
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(17, 24, 39);
      doc.text(sig.title, cx, sigTop, { align: 'center' });
      doc.setDrawColor(148, 163, 184);
      doc.line(cx - 23, sigTop + 13, cx + 23, sigTop + 13);
      if (sig.name) {
        doc.setFontSize(7.5);
        doc.text(sig.name.toUpperCase(), cx, sigTop + 17, { align: 'center' });
      }
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.text('(Assinatura e carimbo)', cx, sigTop + (sig.name ? 21 : 17), { align: 'center' });
    });
  });

  doc.save(filename);
}

export interface CertificatePdfRow {
  subject: string;
  mt1: string;
  mt2: string;
  mt3: string;
  exame?: string;
  rec?: string;
  finalGrade: string;
  extenso: string;
  status: string;
}

export interface CertificatePdfEntry {
  student: Student;
  sClass?: Class;
  certNumber: string;
  directorName: string;
  subdirectorName: string;
  schoolName: string;
  schoolLocation: string;
  republica: string;
  direccaoMunicipal: string;
  naturalidade: string;
  municipio: string;
  provincia: string;
  fatherName: string;
  motherName: string;
  birthDate: string;
  biIssuer: string;
  biIssueDate: string;
  biValidDate: string;
  anoLectivo: string;
  termoPauta: string;
  curso: string;
  subsystem: string;
  level: string;
  isExam: boolean;
  threshold: number;
  maxScale: number;
  rows: CertificatePdfRow[];
  mediaFinal: string;
  mediaExtenso: string;
  resultado: string;
  dataEmissao: string;
}

export function generateCertificatesA4PDF(
  entries: CertificatePdfEntry[],
  insignia: string | null,
  filename: string
) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const pageHeight = doc.internal.pageSize.getHeight(); // 297

  entries.forEach((entry, idx) => {
    if (idx > 0) doc.addPage();

    // Folha A4 Branca pura
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');

    // Moldura dupla oficial sobria (preto/grafite institucional)
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.9);
    doc.rect(9, 9, pageWidth - 18, pageHeight - 18);
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.3);
    doc.rect(11.5, 11.5, pageWidth - 23, pageHeight - 23);

    // Número de Registo no canto superior direito
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(71, 85, 105);
    doc.text(`REGISTO Nº: ${entry.certNumber}`, pageWidth - 15, 16.5, { align: 'right' });

    let y = 16;
    if (insignia) {
      try {
        doc.addImage(insignia, getImgFormat(insignia), pageWidth / 2 - 7, y, 14, 14);
        y += 17;
      } catch {
        y += 2;
      }
    }

    doc.setFont('Times', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(17, 24, 39);
    doc.text((entry.republica || 'REPÚBLICA DE ANGOLA').toUpperCase(), pageWidth / 2, y, { align: 'center' });
    y += 4;

    doc.setFont('Times', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(55, 65, 81);
    doc.text(entry.direccaoMunicipal || 'Ministério da Educação', pageWidth / 2, y, { align: 'center' });
    y += 4.3;

    doc.setFont('Times', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(17, 24, 39);
    y = drawCenteredSchoolName(doc, entry.schoolName, pageWidth, y, 4.4);
    y += 7;

    doc.setFont('Times', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(15, 23, 42);
    doc.text('CERTIFICADO DE HABILITAÇÕES', pageWidth / 2, y, { align: 'center' });
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.45);
    doc.line(58, y + 1.8, pageWidth - 58, y + 1.8);
    y += 8;

    const isFemale = entry.student.gender === 'F';
    const nascido = isFemale ? 'nascida' : 'nascido';
    const filho = isFemale ? 'filha' : 'filho';
    const portador = isFemale ? 'portadora' : 'portador';

    const p1 = `${(entry.directorName || 'O(A) Director(a)').toUpperCase()}, Director(a) da ${entry.schoolName} ${entry.schoolLocation}, certifica em cumprimento do despacho exarado no requerimento arquivado nesta secretaria que ${entry.student.name.toUpperCase()}, natural de ${entry.naturalidade}, Município de ${entry.municipio}, Província de ${entry.provincia}, ${filho} de ${entry.fatherName} e de ${entry.motherName}, ${nascido} aos ${formatDatePT(entry.birthDate)}, ${portador} do B.I. nº ${entry.student.bi || 'N/D'}, passado pelo Arquivo de Identificação de ${entry.biIssuer}, aos ${entry.biIssueDate}, válido até ${entry.biValidDate},`;
    const p2 = `frequentou e concluiu neste estabelecimento de ensino, no Ano Lectivo de ${entry.anoLectivo}, a ${entry.level}${entry.curso && entry.curso !== 'Geral' ? ` no Curso de ${entry.curso}` : ''} (${entry.subsystem}), conforme consta do Termo e Pauta nº ${entry.termoPauta}, obtendo a Média Final de ${entry.mediaFinal} (${entry.mediaExtenso}) e resultado final "${entry.resultado}", com as seguintes classificações discriminadas por disciplina:`;

    doc.setFont('Times', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(17, 24, 39);
    const lines1 = doc.splitTextToSize(p1, pageWidth - 32);
    doc.text(lines1, 16, y);
    y += lines1.length * 4.2 + 2.5;

    const lines2 = doc.splitTextToSize(p2, pageWidth - 32);
    doc.text(lines2, 16, y);
    y += lines2.length * 4.2 + 3.5;

    const headRow = entry.isExam
      ? ['Nº', 'Disciplinas', '1º T', '2º T', '3º T', 'Exame', 'REC', 'Nota Final', 'Classificação por Extenso', 'Situação']
      : ['Nº', 'Disciplinas', '1º T', '2º T', '3º T', 'Nota Final', 'Classificação por Extenso', 'Situação'];

    const bodyRows = entry.rows.map((r, i) => {
      if (entry.isExam) {
        return [
          String(i + 1),
          r.subject,
          r.mt1,
          r.mt2,
          r.mt3,
          r.exame || '-',
          r.rec || '-',
          r.finalGrade,
          r.extenso,
          r.status,
        ];
      }
      return [
        String(i + 1),
        r.subject,
        r.mt1,
        r.mt2,
        r.mt3,
        r.finalGrade,
        r.extenso,
        r.status,
      ];
    });

    const summaryColSpan = entry.isExam ? 7 : 5;
    bodyRows.push([
      { content: 'MÉDIA FINAL GLOBAL DO ALUNO', colSpan: summaryColSpan, styles: { halign: 'right', fontStyle: 'bold', fillColor: [241, 245, 249] } } as unknown as string,
      { content: entry.mediaFinal, styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } } as unknown as string,
      { content: entry.mediaExtenso, styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } } as unknown as string,
      { content: entry.resultado.toUpperCase(), styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } } as unknown as string,
    ]);

    autoTable(doc, {
      startY: y,
      head: [headRow],
      body: bodyRows,
      theme: 'grid',
      margin: { left: 16, right: 16 },
      styles: {
        font: 'Times',
        fontSize: entry.rows.length > 10 ? 7.4 : 8,
        cellPadding: entry.rows.length > 10 ? 1.5 : 2,
        textColor: [17, 24, 39],
        fillColor: [255, 255, 255],
        lineColor: [30, 41, 59],
        lineWidth: 0.22,
        halign: 'center',
        valign: 'middle',
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [17, 24, 39],
        fontStyle: 'bold',
        fontSize: 7.5,
      },
      columnStyles: {
        0: { cellWidth: 8 },
        1: { halign: 'left', fontStyle: 'bold' },
        [headRow.length - 2]: { halign: 'left' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.row.index < entry.rows.length) {
          const valStr = String(data.cell.raw || '');
          const finalIdx = entry.isExam ? 7 : 5;
          if (data.column.index === finalIdx) {
            const num = Number(valStr);
            data.cell.styles.fontStyle = 'bold';
            if (!isNaN(num) && num < entry.threshold) {
              data.cell.styles.textColor = [190, 18, 60];
            }
          }
          if (data.column.index === headRow.length - 1) {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.textColor = valStr === 'Apto' ? [4, 120, 87] : [190, 18, 60];
          }
        }
      },
    });

    const tableEndY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 95;
    const footerTextY = Math.min(tableEndY + 6, pageHeight - 54);

    doc.setFont('Times', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(17, 24, 39);
    const closingText = `Por ser verdade, mandei passar o presente Certificado de Habilitações, que vai por mim assinado e autenticado com o selo branco em uso neste estabelecimento de ensino. ${entry.schoolName} ${entry.schoolLocation}, aos ${entry.dataEmissao}.`;
    const closingLines = doc.splitTextToSize(closingText, pageWidth - 32);
    doc.text(closingLines, 16, footerTextY);

    const sigY = Math.max(footerTextY + closingLines.length * 4.2 + 8, pageHeight - 38);

    // Assinatura Subdirector
    doc.setFont('Times', 'bold');
    doc.setFontSize(8.5);
    doc.text('O(A) Subdirector(a) Pedagógico(a)', 55, sigY, { align: 'center' });
    doc.setDrawColor(100, 116, 139);
    doc.line(25, sigY + 11, 85, sigY + 11);
    doc.setFontSize(8);
    doc.text((entry.subdirectorName || '').toUpperCase(), 55, sigY + 15.5, { align: 'center' });

    // Assinatura Director
    doc.setFont('Times', 'bold');
    doc.setFontSize(8.5);
    doc.text('O(A) Director(a) Geral', pageWidth - 55, sigY, { align: 'center' });
    doc.line(pageWidth - 85, sigY + 11, pageWidth - 25, sigY + 11);
    doc.setFontSize(8);
    doc.text((entry.directorName || '').toUpperCase(), pageWidth - 55, sigY + 15.5, { align: 'center' });

    // Selo Branco subtil no centro inferior
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.circle(pageWidth / 2, sigY + 8, 9.5, 'S');
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(5);
    doc.setTextColor(100, 116, 139);
    doc.text('SELO BRANCO', pageWidth / 2, sigY + 8.5, { align: 'center' });
  });

  doc.save(filename);
}

export interface MiniPautaPdfSubjectSection {
  subject: string;
  headers: string[];
  rows: string[][];
  gradeStartCol: number;
  gradeEndCol: number;
  resultCol?: number;
  stats: {
    total: number;
    passed: number;
    failed: number;
    dropped: number;
    passRate: string;
  };
}

export interface MiniPautaClassPdfOptions {
  selectedClass: Class;
  subsystem: string;
  periodLabel: string;
  threshold: number;
  maxScale: number;
  sections: MiniPautaPdfSubjectSection[];
  schoolSettings: SchoolSettings;
  insignia: string | null;
  filename: string;
}

export function generateMiniPautasA4PDF(options: MiniPautaClassPdfOptions) {
  const {
    selectedClass,
    subsystem,
    periodLabel,
    threshold,
    maxScale,
    sections,
    schoolSettings,
    insignia,
    filename,
  } = options;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const pageHeight = doc.internal.pageSize.getHeight(); // 297
  const todayStr = formatLongDatePT(new Date());

  const drawWhiteSheetFrame = () => {
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.rect(8, 8, pageWidth - 16, pageHeight - 16);
  };

  const drawHeaderForSubject = (subjectName: string, totalStudents: number): number => {
    drawWhiteSheetFrame();

    let y = 13;
    if (insignia) {
      try {
        doc.addImage(insignia, getImgFormat(insignia), pageWidth / 2 - 6, y, 12, 12);
        y += 14.5;
      } catch {
        y += 2;
      }
    }

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(31, 41, 55);
    doc.text((schoolSettings.republica || 'REPÚBLICA DE ANGOLA').toUpperCase(), pageWidth / 2, y, { align: 'center' });
    y += 3.6;

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(75, 85, 99);
    doc.text(schoolSettings.direccaoMunicipal || 'Ministério da Educação', pageWidth / 2, y, { align: 'center' });
    y += 4.2;

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(17, 24, 39);
    y = drawCenteredSchoolName(doc, schoolSettings.nomeEscola, pageWidth, y, 4.4);
    y += 4.5;

    doc.setDrawColor(17, 24, 39);
    doc.setLineWidth(0.45);
    doc.line(14, y, pageWidth - 14, y);
    y += 5;

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(17, 24, 39);
    doc.text(`MINI PAUTA DE APROVEITAMENTO • ${periodLabel.toUpperCase()}`, pageWidth / 2, y, { align: 'center' });
    y += 4.5;

    // Bloco de identificação da Turma e Disciplina (Folha Branca)
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.rect(14, y, pageWidth - 28, 19, 'FD');

    doc.setFontSize(8);
    doc.setFont('Helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('DISCIPLINA:', 17, y + 5.2);
    doc.setFontSize(9.5);
    doc.setTextColor(17, 24, 39);
    doc.text(subjectName.toUpperCase(), 38, y + 5.2);

    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text('ANO LECTIVO:', 145, y + 5.2);
    doc.setTextColor(17, 24, 39);
    doc.text(schoolSettings.anoLectivo || 'N/D', 169, y + 5.2);

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(55, 65, 81);
    doc.text(
      `Turma: ${selectedClass.name}   |   Classe: ${selectedClass.level}   |   Turno: ${selectedClass.shift || 'N/D'}   |   Sala: ${selectedClass.room || 'N/D'}`,
      17,
      y + 11.2
    );
    doc.text(
      `Subsistema: ${subsystem}${selectedClass.course ? `   |   Curso: ${selectedClass.course}` : ''}   |   Escala: 0–${maxScale} (Mín: ${threshold}v)   |   Alunos: ${totalStudents}`,
      17,
      y + 16.2
    );

    return y + 22;
  };

  sections.forEach((sec, sIdx) => {
    if (sIdx > 0) doc.addPage();
    const startY = drawHeaderForSubject(sec.subject, sec.stats.total);

    const hasResultCol = typeof sec.resultCol === 'number';
    const compactRows = sec.rows.length > 26;

    autoTable(doc, {
      startY,
      head: [sec.headers],
      body: sec.rows,
      theme: 'grid',
      margin: { left: 14, right: 14, top: 14, bottom: 16 },
      styles: {
        font: 'Helvetica',
        fontSize: compactRows ? 7.3 : 8,
        cellPadding: compactRows ? 1.5 : 2,
        textColor: [17, 24, 39],
        fillColor: [255, 255, 255],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
        halign: 'center',
        valign: 'middle',
      },
      headStyles: {
        fillColor: [248, 250, 252],
        textColor: [17, 24, 39],
        fontStyle: 'bold',
        fontSize: 7.6,
        lineColor: [148, 163, 184],
        lineWidth: 0.25,
      },
      columnStyles: {
        0: { cellWidth: 9 },
        1: { halign: 'left', fontStyle: 'bold' },
      },
      willDrawPage: (data) => {
        if (data.pageNumber > 1) {
          drawWhiteSheetFrame();
        }
      },
      didParseCell: (data) => {
        if (data.section === 'body') {
          const valStr = String(data.cell.raw || '');
          if (data.column.index >= sec.gradeStartCol && data.column.index <= sec.gradeEndCol) {
            const num = parseFloat(valStr.replace(',', '.'));
            if (!isNaN(num) && valStr !== '-') {
              if (num < threshold) {
                data.cell.styles.textColor = [190, 18, 60];
                data.cell.styles.fontStyle = 'bold';
              } else if (data.column.index === sec.gradeEndCol) {
                data.cell.styles.fontStyle = 'bold';
                data.cell.styles.textColor = [17, 24, 39];
              }
            }
          }
          if (hasResultCol && data.column.index === sec.resultCol) {
            data.cell.styles.fontStyle = 'bold';
            const lower = valStr.toLowerCase();
            if (lower.includes('aprovado') || lower === 'apto') {
              data.cell.styles.textColor = [4, 120, 87];
            } else if (lower.includes('reprovado') || lower === 'n/apto') {
              data.cell.styles.textColor = [190, 18, 60];
            } else {
              data.cell.styles.textColor = [100, 116, 139];
            }
          }
        }
      },
    });

    let finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || startY + 70;
    if (finalY > pageHeight - 52) {
      doc.addPage();
      drawWhiteSheetFrame();
      finalY = 20;
    } else {
      finalY += 6;
    }

    // Quadro resumo da disciplina
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.rect(14, finalY, pageWidth - 28, 12, 'FD');

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(30, 41, 59);
    const summaryText = `RESUMO DA DISCIPLINA:   Total: ${sec.stats.total}   |   Positivas / Aprovados: ${sec.stats.passed}   |   Negativas / Reprovados: ${sec.stats.failed}${sec.stats.dropped > 0 ? `   |   Desistentes: ${sec.stats.dropped}` : ''}   |   Aproveitamento: ${sec.stats.passRate}`;
    doc.text(summaryText, pageWidth / 2, finalY + 7.2, { align: 'center' });

    const sigTop = Math.max(finalY + 20, pageHeight - 40);
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(55, 65, 81);
    doc.text(`Emitido em ${todayStr}`, pageWidth - 14, sigTop - 6, { align: 'right' });

    const sigCols = [
      { title: 'O Professor da Disciplina', name: '' },
      { title: 'O Subdirector Pedagógico', name: schoolSettings.subdirectorName || '' },
      { title: 'O Director da Escola', name: schoolSettings.directorName || '' },
    ];
    const colW = (pageWidth - 28) / 3;
    sigCols.forEach((sig, cIdx) => {
      const cx = 14 + cIdx * colW + colW / 2;
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(17, 24, 39);
      doc.text(sig.title, cx, sigTop, { align: 'center' });
      doc.setDrawColor(148, 163, 184);
      doc.line(cx - 24, sigTop + 12, cx + 24, sigTop + 12);
      if (sig.name) {
        doc.setFontSize(7.2);
        doc.text(sig.name.toUpperCase(), cx, sigTop + 16, { align: 'center' });
      }
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.text('(Assinatura legível)', cx, sigTop + (sig.name ? 20 : 16), { align: 'center' });
    });
  });

  doc.save(filename);
}

