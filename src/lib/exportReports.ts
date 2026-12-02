import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export function exportToCSV(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
) {
  const escape = (val: string | number | null | undefined) => {
    const str = val == null ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvLines = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const OFFICIAL_OUTR_LOGO_PATH = '/assets/aistudio/image_9590d62f.png';

async function loadLogoAsPngDataUrl(src: string): Promise<string | null> {
  if (src.startsWith('data:image/png') || src.startsWith('data:image/jpeg')) {
    return src;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        const scale = Math.min(size / img.naturalWidth, size / img.naturalHeight);
        const drawW = img.naturalWidth * scale;
        const drawH = img.naturalHeight * scale;
        ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function exportAttendancePDF(options: {
  filename: string;
  title: string;
  subtitle: string;
  columns: string[];
  rows: Array<Array<string | number>>;
  summaryLines?: string[];
  customLogoUrl?: string | null;
}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();

  // Institutional Header Banner
  doc.setFillColor(11, 37, 69); // OUTR Deep Navy
  doc.rect(0, 0, pageW, 84, 'F');

  const logoSource = options.customLogoUrl || OFFICIAL_OUTR_LOGO_PATH;
  const logoDataUrl = await loadLogoAsPngDataUrl(logoSource);

  if (logoDataUrl) {
    try {
      const fmt = logoDataUrl.includes('image/jpeg') ? 'JPEG' : 'PNG';
      // Crisp white backing circle so the outer emblem text stays readable on deep navy
      doc.setFillColor(255, 255, 255);
      doc.circle(58, 42, 27, 'F');
      doc.addImage(logoDataUrl, fmt, 33, 17, 50, 50);
    } catch {
      doc.setDrawColor(197, 155, 39);
      doc.setLineWidth(2);
      doc.circle(58, 42, 22);
    }
  } else {
    doc.setFillColor(19, 49, 92);
    doc.setDrawColor(197, 155, 39);
    doc.setLineWidth(2);
    doc.circle(58, 42, 22, 'FD');
    doc.setTextColor(250, 204, 21);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('OUTR', 58, 46, { align: 'center' });
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('Odisha University of Technology and Research, Bhubaneswar', 100, 34);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(226, 232, 240);
  doc.text(`SmartAttend Multi-Factor Attendance System  ·  ${options.title}`, 100, 52);
  doc.setFontSize(8.5);
  doc.text(
    `Generated: ${new Date().toLocaleString('en-IN')}  ·  ${options.subtitle}`,
    100,
    68
  );

  let startY = 108;
  if (options.summaryLines && options.summaryLines.length > 0) {
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(9.5);
    options.summaryLines.forEach((line, idx) => {
      doc.text(line, 36, startY + idx * 14);
    });
    startY += options.summaryLines.length * 14 + 12;
  }

  autoTable(doc, {
    startY,
    head: [options.columns],
    body: options.rows,
    theme: 'grid',
    headStyles: {
      fillColor: [11, 37, 69],
      textColor: [255, 255, 255],
      fontSize: 8.5,
      fontStyle: 'bold',
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [15, 23, 42],
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 36, right: 36 },
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Odisha University of Technology and Research, Bhubaneswar · SmartAttend Audit Document · Page ${i} of ${pageCount}`,
      pageW / 2,
      doc.internal.pageSize.getHeight() - 22,
      { align: 'center' }
    );
  }

  doc.save(options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`);
}
