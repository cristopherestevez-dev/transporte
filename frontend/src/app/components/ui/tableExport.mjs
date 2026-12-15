import { drawAtlasBranding } from './pdfBranding.mjs';

export function exportValues(rows, columns) {
  return rows.map(row => columns.map(column => {
    const value = column.exportValue ? column.exportValue(row[column.key], row) : row[column.key];
    return value == null ? "" : String(value);
  }));
}

function csvCell(value) {
  const text = String(value);
  // Keep spreadsheet applications from treating user-entered data as formulas.
  const safe = /^[\s\uFEFF]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function createCsv(rows, columns) {
  return "\uFEFF" + [columns.map(column => column.label), ...exportValues(rows, columns)]
    .map(row => row.map(csvCell).join(";")).join("\r\n");
}

function drawLogos(pdf, branding, margin, y) {
  pdf.setFillColor('#FFFFFF').rect(0, 0, pdf.internal.pageSize.getWidth(), pdf.internal.pageSize.getHeight(), 'F');
  if (branding?.logo) {
    const image = pdf.getImageProperties(branding.logo);
    const scale = Math.min(50 / image.width, 24 / image.height);
    pdf.addImage(branding.logo, image.fileType, margin, y, image.width * scale, image.height * scale);
  }
  drawAtlasBranding(pdf, pdf.internal.pageSize.getWidth() - margin - 52, y);
  return 48;
}

export async function createRecordPdf(title, row, columns, layout, branding) {
  if (layout === 'lines') return createLinedPdf(row, columns, branding);
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ format: "a4" });
  const margin = 16;
  const width = pdf.internal.pageSize.getWidth() - margin * 2;
  const bottom = pdf.internal.pageSize.getHeight() - 18;
  const lineHeight = 5;
  const identity = String(row.nombre || row.patente || row.numeroOperativo || "Registro");
  const recordHeading = title === 'Camiones' ? `Camión - ${identity}`
    : title === 'Semirremolques' ? `Semirremolque - ${identity}` : identity;
  let y;

  function header() {
    const offset = drawLogos(pdf, branding, margin, 12);
    pdf.setTextColor("#172033").setFont("Poppins", "bold").setFontSize(16);
    const lines = pdf.splitTextToSize(recordHeading, width);
    pdf.text(lines.slice(0, 3), margin, 17 + offset);
    y = 23 + offset + Math.min(3, lines.length) * 7;
    pdf.setDrawColor("#cbd5e1").line(margin, y, margin + width, y);
    y += 6;
  }

  header();
  const values = exportValues([row], columns)[0];
  columns.forEach((column, index) => {
    pdf.setFont("helvetica", "normal").setFontSize(11);
    const lines = pdf.splitTextToSize(values[index] || "Sin especificar", width - 8);
    const fullHeight = lines.length * lineHeight + 14;
    if (y + fullHeight > bottom && fullHeight <= bottom - 65) {
      pdf.addPage();
      header();
    }
    for (let start = 0; start < lines.length;) {
      if (y + 19 > bottom) {
        pdf.addPage();
        header();
      }
      const count = Math.min(lines.length - start, Math.floor((bottom - y - 14) / lineHeight));
      const height = count * lineHeight + 14;
      pdf.setFillColor("#f1f5f9").rect(margin, y, width, height - 2, "F");
      pdf.setFont("helvetica", "bold").setFontSize(9);
      pdf.text(column.label + (start ? " (continuación)" : ""), margin + 4, y + 5);
      pdf.setFont("helvetica", "normal").setFontSize(11);
      pdf.text(lines.slice(start, start + count), margin + 4, y + 11);
      y += height;
      start += count;
    }
  });
  const totalPages = pdf.getNumberOfPages();
  for (let page = 1; page <= totalPages; page++) {
    pdf.setPage(page).setFontSize(8);
    pdf.text(`Página ${page} de ${totalPages}`, margin + width, bottom + 8, { align: "right" });
  }
  return pdf;
}

async function createLinedPdf(row, columns, branding) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ format: 'a4' });
  const margin = 14;
  const width = pdf.internal.pageSize.getWidth() - margin * 2;
  const bottom = pdf.internal.pageSize.getHeight() - margin;
  let y = margin + drawLogos(pdf, branding, margin, margin);
  const values = exportValues([row], columns)[0];
  pdf.setFont('helvetica', 'normal').setFontSize(11).setDrawColor('#d1d5db');
  const nextPage = () => { pdf.addPage(); y = margin + drawLogos(pdf, branding, margin, margin); pdf.setDrawColor('#d1d5db'); };
  for (let index = 0; index < columns.length; index++) {
    const column = columns[index];
    if (column.section) {
      const group = [];
      const section = column.section;
      while (index < columns.length && columns[index].section === section) {
        group.push({ label: pdf.splitTextToSize(columns[index].label, 56), value: pdf.splitTextToSize(values[index] || 'Sin especificar', width - 64) });
        index++;
      }
      index--;
      const groupHeight = 10 + group.reduce((sum, field) => sum + Math.max(9, Math.max(field.label.length, field.value.length) * 5 + 4), 0);
      y += 5;
      if (y + groupHeight > bottom && groupHeight < bottom - margin - 48) nextPage();
      function sectionHeader(continued = false) {
        if (y + 19 > bottom) nextPage();
        pdf.rect(margin, y, width, 10);
        pdf.setFont('helvetica', 'bold').setFontSize(12);
        pdf.text(section + (continued ? ' (continuación)' : ''), margin + 3, y + 7);
        y += 10;
      }
      sectionHeader();
      for (const field of group) {
        const lineCount = Math.max(field.label.length, field.value.length);
        let start = 0;
        while (start < lineCount) {
          if (y + 9 > bottom) { nextPage(); sectionHeader(true); }
          const count = Math.min(lineCount - start, Math.max(1, Math.floor((bottom - y - 4) / 5)));
          const height = Math.max(9, count * 5 + 4);
          pdf.rect(margin, y, width, height);
          pdf.line(margin + 60, y, margin + 60, y + height);
          pdf.setFont('helvetica', 'bold').setFontSize(11);
          if (start < field.label.length) pdf.text(field.label.slice(start, start + count), margin + 2, y + 6);
          pdf.setFont('helvetica', 'normal');
          if (start < field.value.length) pdf.text(field.value.slice(start, start + count), margin + 62, y + 6);
          y += height; start += count;
        }
      }
      pdf.setFont('helvetica', 'normal').setFontSize(11);
      continue;
    }
    const lines = pdf.splitTextToSize(`${column.label}: ${values[index] || 'Sin especificar'}`, width - 4);
    for (const line of lines) {
      if (y + 9 > bottom) nextPage();
      pdf.rect(margin, y, width, 9);
      pdf.text(line, margin + 2, y + 6);
      y += 9;
    }
  }
  return pdf;
}

function safeName(value) {
  return String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "registro";
}

export async function createIndividualFiles(title, rows, columns, format, layout, branding) {
  if (!["csv", "pdf"].includes(format)) throw new Error("Formato de descarga inválido");
  const files = [];
  for (const [index, row] of rows.entries()) {
    const recordColumns = columns.filter(column => !column.visibleWhen || column.visibleWhen(row));
    const identity = row.nombre || row.patente || "registro";
    const id = row._id || row.id || index + 1;
    const vehiclePrefix = title === 'Camiones' ? 'camion' : title === 'Semirremolques' ? 'semirremolque' : null;
    const filename = vehiclePrefix
      ? `${vehiclePrefix}-${safeName(row.patente || identity)}.${format}`
      : title === 'Choferes'
        ? `chofer-${safeName(identity)}.${format}`
        : `${safeName(title)}-${safeName(identity)}-${safeName(id)}.${format}`;
    const csv = () => {
      if (layout !== 'lines') return createCsv([row], recordColumns);
      const values = exportValues([row], recordColumns)[0];
      let section;
      const lines = [];
      recordColumns.forEach((column, i) => {
        if (column.section && column.section !== section) lines.push([column.section, ''].map(csvCell).join(';'));
        section = column.section;
        lines.push([column.label, values[i]].map(csvCell).join(';'));
      });
      return '\uFEFF' + lines.join('\r\n');
    };
    const blob = format === "csv"
      ? new Blob([csv()], { type: "text/csv;charset=utf-8;" })
      : (await createRecordPdf(title, row, recordColumns, layout, branding)).output("blob");
    files.push({ filename, blob });
  }
  return files;
}

export function downloadFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
