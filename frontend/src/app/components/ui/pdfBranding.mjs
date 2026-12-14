import { drawAtlasLogo } from './atlasPdfLogo.mjs';
import { poppinsBold } from './pdfPoppins.mjs';

export function drawAtlasBranding(pdf, x, y) {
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
}
