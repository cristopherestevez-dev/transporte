import { drawAtlasLogo } from './atlasPdfLogo.mjs';
import { poppinsBold } from './pdfPoppins.mjs';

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
  const x = pdf.internal.pageSize.getWidth() - margin - 52;
  drawAtlasLogo(pdf, x, y, 24);
  if (!pdf.getFontList().Poppins) {
    pdf.addFileToVFS('Poppins-Bold.ttf', poppinsBold);
    pdf.addFont('Poppins-Bold.ttf', 'Poppins', 'bold');
  }
  pdf.setFont('Poppins', 'bold').setFontSize(11);
  const atlasWidth = pdf.getTextWidth('Atlas ');
  const textX = x;
  pdf.setTextColor('#0B1F3B').text('Atlas ', textX, y + 29);
  pdf.setTextColor('#06B6D4').text('Ops', textX + atlasWidth, y + 29);
  pdf.setFontSize(6.5).setTextColor('#64748B');
  pdf.text('Control inteligente de flota y viajes', textX, y + 35);
  pdf.setTextColor('#06B6D4');
  const globeX = textX + 1.4;
  const globeY = y + 39.1;
  pdf.setDrawColor('#06B6D4').setLineWidth(0.2);
  pdf.circle(globeX, globeY, 1.4, 'S');
  pdf.ellipse(globeX, globeY, 0.65, 1.4, 'S');
  pdf.line(globeX - 1.4, globeY, globeX + 1.4, globeY);
  pdf.link(textX, globeY - 1.4, 2.8, 2.8, { url: 'https://atlasops.com.ar/' });
  pdf.textWithLink('atlasops.com.ar', textX + 4, y + 40, { url: 'https://atlasops.com.ar/' });
  pdf.setFont('helvetica', 'normal').setFontSize(11).setTextColor('#172033');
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
  columns.forEach((column, index) => {
    const lines = pdf.splitTextToSize(`${column.label}: ${values[index] || 'Sin especificar'}`, width - 4);
    for (const line of lines) {
      if (y + 9 > bottom) { pdf.addPage(); y = margin + drawLogos(pdf, branding, margin, margin); }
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
    const vehiclePrefix = title === 'Camiones' ? 'camion' : title === 'Semirremolques' ? 'semirremolque' : null;
    const filename = vehiclePrefix
      ? `${vehiclePrefix}-${safeName(row.patente || identity)}.${format}`
      : title === 'Choferes'
        ? `chofer-${safeName(identity)}.${format}`
        : `${safeName(title)}-${safeName(identity)}-${safeName(id)}.${format}`;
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
