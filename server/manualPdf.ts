import PDFDocument from 'pdfkit';
import { MANUAL_META, MANUAL_SECTIONS, type ManualSection } from '../shared/manualContent.ts';

// Standard Helvetica in PDFKit uses WinAnsiEncoding, so replace any non-WinAnsi chars safely.
function safeText(input: string): string {
  return input
    .replace(/\u20b9/g, 'Rs. ')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2192/g, '->')
    .replace(/\u00b7/g, '|')
    .replace(/\u2026/g, '...');
}

const COLORS = {
  navy: '#0f172a',
  blue: '#1d4ed8',
  blueLight: '#eff6ff',
  blueBorder: '#bfdbfe',
  slate: '#334155',
  muted: '#64748b',
  border: '#cbd5e1',
  rowAlt: '#f8fafc',
  tableHeader: '#1e293b',
  white: '#ffffff',
};

const PAGE_WIDTH = 595.28; // A4
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 48;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
const TOP_SAFE = 62;
const BOTTOM_LIMIT = PAGE_HEIGHT - 58;

function ensureSpace(doc: PDFKit.PDFDocument, neededHeight: number): void {
  if (doc.y + neededHeight > BOTTOM_LIMIT) {
    doc.addPage();
    doc.y = TOP_SAFE;
  }
}

function drawCoverPage(doc: PDFKit.PDFDocument): void {
  // Top Navy Hero Band
  doc.rect(0, 0, PAGE_WIDTH, 290).fill(COLORS.navy);
  doc.rect(0, 290, PAGE_WIDTH, 6).fill(COLORS.blue);

  // Subtle geometric accent lines on right
  doc.save();
  doc.strokeColor('#1e293b').lineWidth(1.5);
  for (let i = 0; i < 6; i++) {
    doc.moveTo(PAGE_WIDTH - 220 + i * 38, 0).lineTo(PAGE_WIDTH - 80 + i * 38, 290).stroke();
  }
  doc.restore();

  doc
    .fillColor('#93c5fd')
    .font('Helvetica-Bold')
    .fontSize(10)
    .text('DRIVING SCHOOL MANAGEMENT SYSTEM', MARGIN_X, 72, { characterSpacing: 1.8 });

  doc
    .fillColor(COLORS.white)
    .font('Helvetica-Bold')
    .fontSize(38)
    .text(MANUAL_META.productName, MARGIN_X, 98);

  doc
    .fillColor('#e2e8f0')
    .font('Helvetica')
    .fontSize(18)
    .text(MANUAL_META.documentTitle, MARGIN_X, 152, { width: CONTENT_WIDTH });

  doc
    .fillColor('#94a3b8')
    .font('Helvetica')
    .fontSize(11)
    .text(
      'Complete operational handbook covering public registration, admissions, course packages, automatic invoicing, scheduling, progress tracking, RTO coordination, fleet safety, finance, payouts, and reporting.',
      MARGIN_X,
      198,
      { width: CONTENT_WIDTH - 30, lineGap: 4 }
    );

  // Metadata cards below hero
  const metaY = 345;
  const colW = (CONTENT_WIDTH - 20) / 2;

  const metaBoxes = [
    { label: 'DOCUMENT VERSION', value: `Version ${MANUAL_META.version} (${MANUAL_META.updatedDate})` },
    { label: 'PRIMARY AUDIENCE', value: 'Owner, Staff, Instructors, Learners' },
    { label: 'DEFAULT LOCAL URL', value: MANUAL_META.defaultUrl },
    { label: 'API SPECIFICATION', value: `REST API ${MANUAL_META.apiBase}` },
  ];

  metaBoxes.forEach((box, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = MARGIN_X + col * (colW + 20);
    const y = metaY + row * 70;
    doc.roundedRect(x, y, colW, 54, 4).fillAndStroke(COLORS.rowAlt, COLORS.border);
    doc.fillColor(COLORS.muted).font('Helvetica-Bold').fontSize(8).text(box.label, x + 14, y + 13);
    doc.fillColor(COLORS.navy).font('Helvetica-Bold').fontSize(11).text(safeText(box.value), x + 14, y + 29, {
      width: colW - 28,
    });
  });

  // Four roles summary block
  const rolesY = 520;
  doc.fillColor(COLORS.navy).font('Helvetica-Bold').fontSize(13).text('Four Role-Based Portals', MARGIN_X, rolesY);
  doc
    .moveTo(MARGIN_X, rolesY + 20)
    .lineTo(MARGIN_X + CONTENT_WIDTH, rolesY + 20)
    .strokeColor(COLORS.border)
    .lineWidth(0.75)
    .stroke();

  const roles = [
    {
      name: 'Owner / Super Admin',
      desc: 'Full control over staff/instructors, pricing, refunds, instructor payouts, reports, CSV imports, audit logs, and settings.',
    },
    {
      name: 'Office Staff',
      desc: 'Enquiries, learner admissions, document verification, enrollments, scheduling, invoices, payments, RTO records, and fleet.',
    },
    {
      name: 'Instructor',
      desc: 'Assigned lessons, learner attendance, 10-skill progress evaluations, RTO test view, breakdown reporting, and own payouts.',
    },
    {
      name: 'Learner / Parent',
      desc: 'Self-registration, document uploads, course requests, lesson bookings, practice tests, RTO tracking, invoices, and support.',
    },
  ];

  let ry = rolesY + 34;
  roles.forEach((role) => {
    doc.fillColor(COLORS.blue).font('Helvetica-Bold').fontSize(10.5).text(role.name, MARGIN_X, ry);
    doc.fillColor(COLORS.slate).font('Helvetica').fontSize(9.5).text(safeText(role.desc), MARGIN_X + 140, ry, {
      width: CONTENT_WIDTH - 140,
      lineGap: 2,
    });
    ry += 38;
  });

  // Cover bottom note
  doc
    .moveTo(MARGIN_X, PAGE_HEIGHT - 84)
    .lineTo(MARGIN_X + CONTENT_WIDTH, PAGE_HEIGHT - 84)
    .strokeColor(COLORS.border)
    .lineWidth(0.5)
    .stroke();

  doc
    .fillColor(COLORS.muted)
    .font('Helvetica')
    .fontSize(9)
    .text(
      safeText(`${MANUAL_META.fullTitle}  |  Generated directly from live application specifications  |  No automated SMS/WhatsApp or backup dashboard modules included.`),
      MARGIN_X,
      PAGE_HEIGHT - 72,
      { width: CONTENT_WIDTH, align: 'center' }
    );
}

function drawTable(doc: PDFKit.PDFDocument, headers: string[], rows: string[][]): void {
  const numCols = headers.length;
  const colWidths: number[] =
    numCols === 5
      ? [180, 75, 85, 80, CONTENT_WIDTH - 420]
      : numCols === 4
        ? [115, 70, 95, CONTENT_WIDTH - 280]
        : numCols === 2
          ? [170, CONTENT_WIDTH - 170]
          : headers.map(() => CONTENT_WIDTH / numCols);

  const cellPadX = 6;
  const cellPadY = 5;

  const drawHeader = () => {
    ensureSpace(doc, 26);
    const y = doc.y;
    doc.rect(MARGIN_X, y, CONTENT_WIDTH, 22).fill(COLORS.tableHeader);
    let x = MARGIN_X;
    headers.forEach((h, i) => {
      doc
        .fillColor(COLORS.white)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text(safeText(h), x + cellPadX, y + 7, { width: colWidths[i] - cellPadX * 2, lineBreak: false });
      x += colWidths[i];
    });
    doc.y = y + 22;
  };

  drawHeader();

  rows.forEach((row, rIdx) => {
    doc.font('Helvetica').fontSize(8);
    let maxH = 18;
    row.forEach((cell, i) => {
      const h = doc.heightOfString(safeText(cell), { width: colWidths[i] - cellPadX * 2 });
      if (h + cellPadY * 2 > maxH) maxH = h + cellPadY * 2;
    });

    if (doc.y + maxH > BOTTOM_LIMIT) {
      doc.addPage();
      doc.y = TOP_SAFE;
      drawHeader();
    }

    const y = doc.y;
    if (rIdx % 2 === 1) {
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, maxH).fill(COLORS.rowAlt);
    }
    doc
      .rect(MARGIN_X, y, CONTENT_WIDTH, maxH)
      .strokeColor(COLORS.border)
      .lineWidth(0.4)
      .stroke();

    let x = MARGIN_X;
    row.forEach((cell, i) => {
      doc
        .fillColor(i === 0 ? COLORS.navy : COLORS.slate)
        .font(i === 0 ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(8)
        .text(safeText(cell), x + cellPadX, y + cellPadY, {
          width: colWidths[i] - cellPadX * 2,
          lineGap: 1.5,
        });
      x += colWidths[i];
    });

    doc.y = y + maxH;
  });

  doc.moveDown(0.9);
}

function drawSection(doc: PDFKit.PDFDocument, sec: ManualSection, isFirst: boolean): void {
  if (!isFirst) {
    ensureSpace(doc, 110);
    doc.moveDown(0.6);
  }

  // Section header banner
  const hy = doc.y;
  doc
    .fillColor(COLORS.blue)
    .font('Helvetica-Bold')
    .fontSize(9)
    .text(`SECTION ${sec.number}${sec.route ? `   |   Route: ${sec.route}` : ''}`, MARGIN_X, hy);

  doc
    .fillColor(COLORS.navy)
    .font('Helvetica-Bold')
    .fontSize(15)
    .text(safeText(sec.title), MARGIN_X, hy + 13, { width: CONTENT_WIDTH });

  const afterTitle = doc.y + 3;
  doc
    .moveTo(MARGIN_X, afterTitle)
    .lineTo(MARGIN_X + CONTENT_WIDTH, afterTitle)
    .strokeColor(COLORS.blue)
    .lineWidth(1.2)
    .stroke();

  doc.y = afterTitle + 7;

  doc
    .fillColor(COLORS.muted)
    .font('Helvetica-Oblique')
    .fontSize(9.5)
    .text(safeText(`${sec.summary}  (Roles: ${sec.roles.join(', ')})`), MARGIN_X, doc.y, {
      width: CONTENT_WIDTH,
      lineGap: 2,
    });
  doc.moveDown(0.5);

  if (sec.paragraphs) {
    sec.paragraphs.forEach((p) => {
      ensureSpace(doc, 32);
      doc
        .fillColor(COLORS.slate)
        .font('Helvetica')
        .fontSize(9.5)
        .text(safeText(p), MARGIN_X, doc.y, { width: CONTENT_WIDTH, lineGap: 3 });
      doc.moveDown(0.45);
    });
  }

  if (sec.steps && sec.steps.length > 0) {
    ensureSpace(doc, 26);
    doc
      .fillColor(COLORS.navy)
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text('Step-by-Step Procedure', MARGIN_X, doc.y);
    doc.moveDown(0.25);
    sec.steps.forEach((step, idx) => {
      const txt = safeText(step);
      doc.font('Helvetica').fontSize(9.2);
      const h = doc.heightOfString(txt, { width: CONTENT_WIDTH - 22, lineGap: 2.5 });
      ensureSpace(doc, h + 8);
      const y = doc.y;
      doc.fillColor(COLORS.blue).font('Helvetica-Bold').fontSize(9.2).text(`${idx + 1}.`, MARGIN_X + 2, y);
      doc.fillColor(COLORS.slate).font('Helvetica').fontSize(9.2).text(txt, MARGIN_X + 20, y, {
        width: CONTENT_WIDTH - 22,
        lineGap: 2.5,
      });
      doc.y = y + h + 5;
    });
    doc.moveDown(0.35);
  }

  if (sec.bullets && sec.bullets.length > 0) {
    ensureSpace(doc, 22);
    sec.bullets.forEach((b) => {
      const txt = safeText(b);
      doc.font('Helvetica').fontSize(9.2);
      const h = doc.heightOfString(txt, { width: CONTENT_WIDTH - 16, lineGap: 2.5 });
      ensureSpace(doc, h + 6);
      const y = doc.y;
      doc.fillColor(COLORS.blue).font('Helvetica-Bold').fontSize(9.2).text('-', MARGIN_X + 4, y);
      doc.fillColor(COLORS.slate).font('Helvetica').fontSize(9.2).text(txt, MARGIN_X + 16, y, {
        width: CONTENT_WIDTH - 16,
        lineGap: 2.5,
      });
      doc.y = y + h + 4;
    });
    doc.moveDown(0.4);
  }

  if (sec.table) {
    drawTable(doc, sec.table.headers, sec.table.rows);
  }

  if (sec.callout) {
    const title = safeText(sec.callout.title);
    const body = safeText(sec.callout.body);
    doc.font('Helvetica').fontSize(9);
    const bh = doc.heightOfString(body, { width: CONTENT_WIDTH - 28, lineGap: 2.5 });
    const totalH = bh + 32;
    ensureSpace(doc, totalH + 8);
    const y = doc.y;
    doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, totalH, 4).fillAndStroke(COLORS.blueLight, COLORS.blueBorder);
    doc.fillColor(COLORS.blue).font('Helvetica-Bold').fontSize(9).text(title, MARGIN_X + 14, y + 9);
    doc.fillColor(COLORS.navy).font('Helvetica').fontSize(8.8).text(body, MARGIN_X + 14, y + 23, {
      width: CONTENT_WIDTH - 28,
      lineGap: 2.5,
    });
    doc.y = y + totalH + 10;
  }
}

export function buildUserManualPdf(): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: TOP_SAFE, bottom: 0, left: MARGIN_X, right: MARGIN_X },
      bufferPages: true,
      info: {
        Title: `${MANUAL_META.productName} - ${MANUAL_META.documentTitle}`,
        Author: MANUAL_META.fullTitle,
        Subject: 'User Manual and Operations Guide for FirstGear Driving School Management System',
        Keywords: 'FirstGear, Driving School, User Manual, Operations Guide',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Page 1: Cover page
    drawCoverPage(doc);

    // Page 2: Table of Contents placeholder (filled with exact page numbers after content renders)
    doc.addPage();
    const tocPageIndex = doc.bufferedPageRange().count - 1;

    // Content starts on Page 3
    doc.addPage();
    doc.y = TOP_SAFE;
    const sectionPages: Array<{ number: string; title: string; roles: string; page: number }> = [];

    MANUAL_SECTIONS.forEach((sec, idx) => {
      if (idx > 0 && doc.y > PAGE_HEIGHT - 240) {
        doc.addPage();
        doc.y = TOP_SAFE;
      }
      const pageNum = doc.bufferedPageRange().count;
      sectionPages.push({
        number: sec.number,
        title: sec.title,
        roles: sec.roles.join(', '),
        page: pageNum,
      });
      drawSection(doc, sec, idx === 0);
    });

    const totalPages = doc.bufferedPageRange().count;

    // Populate Table of Contents page
    doc.switchToPage(tocPageIndex);
    doc.page.margins.bottom = 0;
    doc.y = TOP_SAFE + 8;
    doc.fillColor(COLORS.blue).font('Helvetica-Bold').fontSize(9).text('CONTENTS', MARGIN_X, doc.y, { characterSpacing: 1.4, lineBreak: false });
    doc.fillColor(COLORS.navy).font('Helvetica-Bold').fontSize(22).text('Table of Contents', MARGIN_X, doc.y + 14, { lineBreak: false });
    const tocLineY = doc.y + 44;
    doc
      .moveTo(MARGIN_X, tocLineY)
      .lineTo(MARGIN_X + CONTENT_WIDTH, tocLineY)
      .strokeColor(COLORS.blue)
      .lineWidth(1.4)
      .stroke();

    let ty = tocLineY + 20;
    const rowStep = Math.min(44, Math.floor((PAGE_HEIGHT - ty - 75) / sectionPages.length));
    sectionPages.forEach((sp) => {
      doc
        .fillColor(COLORS.blue)
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(sp.number.padStart(2, '0'), MARGIN_X, ty, { width: 24, lineBreak: false });
      doc
        .fillColor(COLORS.navy)
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(safeText(sp.title), MARGIN_X + 26, ty, { width: CONTENT_WIDTH - 76, lineBreak: false });
      doc
        .fillColor(COLORS.navy)
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(String(sp.page), MARGIN_X + CONTENT_WIDTH - 40, ty, { width: 40, align: 'right', lineBreak: false });
      doc
        .fillColor(COLORS.muted)
        .font('Helvetica')
        .fontSize(7.8)
        .text(safeText(`Applies to: ${sp.roles}`), MARGIN_X + 26, ty + 14, { width: CONTENT_WIDTH - 76, lineBreak: false });

      doc
        .moveTo(MARGIN_X, ty + rowStep - 10)
        .lineTo(MARGIN_X + CONTENT_WIDTH, ty + rowStep - 10)
        .strokeColor('#e2e8f0')
        .lineWidth(0.5)
        .stroke();

      ty += rowStep;
    });

    // Apply running header & footer to all non-cover pages without triggering new pages
    for (let i = 1; i < totalPages; i++) {
      doc.switchToPage(i);
      doc.page.margins.top = 0;
      doc.page.margins.bottom = 0;

      // Header
      doc
        .fillColor(COLORS.muted)
        .font('Helvetica')
        .fontSize(8)
        .text(safeText(`${MANUAL_META.productName} | ${MANUAL_META.documentTitle}`), MARGIN_X, 28, {
          width: CONTENT_WIDTH - 120,
          lineBreak: false,
        });
      doc
        .fillColor(COLORS.muted)
        .font('Helvetica')
        .fontSize(8)
        .text(`v${MANUAL_META.version} (${MANUAL_META.updatedDate})`, MARGIN_X + CONTENT_WIDTH - 120, 28, {
          width: 120,
          align: 'right',
          lineBreak: false,
        });
      doc
        .moveTo(MARGIN_X, 42)
        .lineTo(MARGIN_X + CONTENT_WIDTH, 42)
        .strokeColor(COLORS.border)
        .lineWidth(0.5)
        .stroke();

      // Footer
      doc
        .moveTo(MARGIN_X, PAGE_HEIGHT - 42)
        .lineTo(MARGIN_X + CONTENT_WIDTH, PAGE_HEIGHT - 42)
        .strokeColor(COLORS.border)
        .lineWidth(0.5)
        .stroke();
      doc
        .fillColor(COLORS.muted)
        .font('Helvetica')
        .fontSize(8)
        .text(safeText(MANUAL_META.fullTitle), MARGIN_X, PAGE_HEIGHT - 33, {
          width: CONTENT_WIDTH - 100,
          lineBreak: false,
        });
      doc
        .fillColor(COLORS.navy)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text(`Page ${i + 1} of ${totalPages}`, MARGIN_X + CONTENT_WIDTH - 100, PAGE_HEIGHT - 33, {
          width: 100,
          align: 'right',
          lineBreak: false,
        });
    }

    doc.end();
  });
}
