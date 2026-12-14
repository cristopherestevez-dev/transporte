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

function drawCompanyLogo(pdf, branding, x, y) {
  if (!branding?.logo) return 0;
  const image = pdf.getImageProperties(branding.logo);
  const scale = Math.min(50 / image.width, 24 / image.height);
  pdf.addImage(branding.logo, image.fileType, x, y, image.width * scale, image.height * scale);
  return 30;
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
  const stamp = new Date().toLocaleString("es-AR");
  let y;

  function header() {
    const offset = drawCompanyLogo(pdf, branding, margin, 12);
    pdf.setTextColor("#172033").setFont("helvetica", "bold").setFontSize(17);
    pdf.text(`Atlas Ops - ${title}`, margin, 20 + offset);
    pdf.setFontSize(12);
    const lines = pdf.splitTextToSize(identity, width);
    pdf.text(lines.slice(0, 3), margin, 29 + offset);
    y = 34 + offset + Math.min(3, lines.length) * lineHeight;
    pdf.setFont("helvetica", "normal").setFontSize(9);
    pdf.text(`Ficha individual | ${stamp}`, margin, y);
    y += 8;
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
  let y = margin + drawCompanyLogo(pdf, branding, margin, margin);
  const values = exportValues([row], columns)[0];
  pdf.setFont('helvetica', 'normal').setFontSize(11).setDrawColor('#d1d5db');
  columns.forEach((column, index) => {
    const lines = pdf.splitTextToSize(`${column.label}: ${values[index] || 'Sin especificar'}`, width - 4);
    for (const line of lines) {
      if (y + 9 > bottom) { pdf.addPage(); y = margin + drawCompanyLogo(pdf, branding, margin, margin); }
      pdf.rect(margin, y, width, 9);
      pdf.text(line, margin + 2, y + 6);
      y += 9;
    }
  });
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
    const identity = row.nombre || row.patente || "registro";
    const id = row._id || row.id || index + 1;
    const filename = `${safeName(title)}-${safeName(identity)}-${safeName(id)}.${format}`;
    const csv = () => layout === 'lines'
      ? '\uFEFF' + columns.map((column, i) => [column.label, exportValues([row], columns)[0][i]].map(csvCell).join(';')).join('\r\n')
      : createCsv([row], columns);
    const blob = format === "csv"
      ? new Blob([csv()], { type: "text/csv;charset=utf-8;" })
      : (await createRecordPdf(title, row, columns, layout, branding)).output("blob");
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
