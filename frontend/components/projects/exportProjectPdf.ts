import type { Project, Milestone, ProjectPayment, ProjectNote } from '@/lib/types';

// ─── Colour palette (mirrors the reports page) ────────────────────────────────
type RGB = [number, number, number];
const C = {
  primary:  [15,  23,  42]  as RGB,  // slate-900
  accent:   [42, 148, 196]  as RGB,  // --main
  accentLt: [235, 248, 255] as RGB,
  white:    [255, 255, 255] as RGB,
  text:     [30,  41,  59]  as RGB,  // slate-800
  muted:    [100, 116, 139] as RGB,  // slate-500
  border:   [226, 232, 240] as RGB,  // slate-200
  rowAlt:   [248, 250, 252] as RGB,  // slate-50
  success:  [22,  163,  74] as RGB,  // green-600
  warning:  [217, 119,   6] as RGB,  // amber-600
  danger:   [220,  38,  38] as RGB,  // red-600
  label:    [71,  85, 105]  as RGB,  // slate-600
};

const PW     = 210;  // A4 width mm
const PM     = 12;   // page margin
const CW     = PW - 2 * PM;
const HEADER_H = 26;
const FOOTER_Y = 284;

// ─── Helpers ─────────────────────────────────────────────────────────────────

const fmtDate = (s: string | null | undefined) => {
  if (!s) return '—';
  return new Date(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const fmtCurrency = (n: number | null | undefined) => {
  if (n == null) return '—';
  return `Ksh ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const statusLabel: Record<string, string> = {
  planned: 'Planned', in_progress: 'In Progress', delayed: 'Delayed',
  completed: 'Completed', cancelled: 'Cancelled',
  pending: 'Pending', paid: 'Paid',
};

function drawPageChrome(doc: any, project: Project, dateStr: string, pageNum: number) {
  // Header bar
  doc.setFillColor(...C.primary);
  doc.rect(0, 0, PW, HEADER_H, 'F');
  doc.setFillColor(...C.accent);
  doc.rect(0, 0, PW, 2.5, 'F');

  // Left: org name
  doc.setTextColor(...C.white);
  doc.setFont(undefined, 'bold');
  doc.setFontSize(9);
  doc.text('KatIMS', PM, 12);
  doc.setFont(undefined, 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(170, 205, 225);
  doc.text('Project Implementation Monitoring System', PM, 18);

  // Right: project title + number
  doc.setTextColor(...C.white);
  doc.setFont(undefined, 'bold');
  doc.setFontSize(10);
  doc.text(project.title, PW - PM, 12, { align: 'right' });
  doc.setFont(undefined, 'normal');
  doc.setFontSize(7);
  doc.setTextColor(170, 205, 225);
  doc.text(`${project.project_number}  |  Project Overview`, PW - PM, 18, { align: 'right' });
  doc.setFontSize(6.5);
  doc.text(dateStr, PW - PM, 23, { align: 'right' });

  // Footer
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.3);
  doc.line(PM, FOOTER_Y, PW - PM, FOOTER_Y);
  doc.setFontSize(7);
  doc.setTextColor(...C.muted);
  doc.setFont(undefined, 'normal');
  doc.text('KatIMS — Project Implementation Monitoring System', PM, FOOTER_Y + 4.5);
  doc.text('CONFIDENTIAL', PW / 2, FOOTER_Y + 4.5, { align: 'center' });
  doc.text(`Page ${pageNum}`, PW - PM, FOOTER_Y + 4.5, { align: 'right' });
}

function drawSectionHeader(doc: any, label: string, y: number) {
  doc.setFillColor(...C.primary);
  doc.rect(PM, y, CW, 6.5, 'F');
  doc.setTextColor(...C.white);
  doc.setFont(undefined, 'bold');
  doc.setFontSize(7.5);
  doc.text(label.toUpperCase(), PM + 3, y + 4.5);
  return y + 6.5 + 2; // returns next Y
}

// ─── Main export function ─────────────────────────────────────────────────────

export async function exportProjectOverviewPdf(
  project: Project,
  milestones: Milestone[],
  payments: ProjectPayment[],
  notes: ProjectNote[],
) {
  const { default: jsPDF }     = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');

  const doc      = new (jsPDF as any)({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const dateStr  = `Generated: ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })}`;
  let   pageNum  = 1;

  // Draw chrome for page 1 immediately
  drawPageChrome(doc, project, dateStr, pageNum);

  // ── Status chip + progress ────────────────────────────────────────────────
  let y = HEADER_H + 5;

  // Status badge
  const statusColor: Record<string, RGB> = {
    planned: [59, 130, 246], in_progress: C.warning, delayed: C.danger,
    completed: C.success,    cancelled: C.muted,
  };
  const sBg = statusColor[project.status] ?? C.muted;
  doc.setFillColor(...sBg);
  doc.roundedRect(PM, y, 28, 7, 1.5, 1.5, 'F');
  doc.setTextColor(...C.white);
  doc.setFont(undefined, 'bold');
  doc.setFontSize(7);
  doc.text((statusLabel[project.status] ?? project.status).toUpperCase(), PM + 14, y + 4.8, { align: 'center' });

  // Progress bar
  const barX  = PM + 32;
  const barW  = CW - 32;
  const barH  = 7;
  doc.setFillColor(...C.border);
  doc.roundedRect(barX, y, barW, barH, 2, 2, 'F');
  if (project.progress_percent > 0) {
    doc.setFillColor(...C.accent);
    doc.roundedRect(barX, y, barW * (project.progress_percent / 100), barH, 2, 2, 'F');
  }
  doc.setTextColor(...C.white);
  doc.setFont(undefined, 'bold');
  doc.setFontSize(7);
  if (project.progress_percent > 8) {
    doc.text(`${project.progress_percent}%`, barX + (barW * project.progress_percent / 100) / 2, y + 4.8, { align: 'center' });
  }
  doc.setTextColor(...C.muted);
  doc.setFont(undefined, 'normal');
  doc.setFontSize(7);
  doc.text(`${project.progress_percent}% complete`, barX + barW + 2, y + 4.8);

  y += 12;

  // Milestone progress summary
  const totalM     = milestones.length;
  const completedM = milestones.filter(m => m.status === 'completed').length;
  const inProgM    = milestones.filter(m => m.status === 'in_progress').length;
  if (totalM > 0) {
    doc.setTextColor(...C.muted);
    doc.setFontSize(7);
    doc.text(
      `Milestones: ${completedM} of ${totalM} completed${inProgM > 0 ? `  |  ${inProgM} in progress` : ''}`,
      PM, y,
    );
    y += 6;
  }

  // ── Section 1: Project Details ────────────────────────────────────────────
  y = drawSectionHeader(doc, 'Project Details', y);

  const detailRows: [string, string][] = [
    ['Project Number',   project.project_number],
    ['Department',       project.department_name ?? '—'],
    ['Project Manager',  project.project_manager_name],
    ['Budget',           fmtCurrency(project.budget)],
    ['Start Date',       fmtDate(project.start_date)],
    ['End Date',         fmtDate(project.end_date)],
  ];
  if (project.award_date)        detailRows.push(['Award Date',      fmtDate(project.award_date)]);
  if (project.tender_reference)  detailRows.push(['Tender Reference', project.tender_reference]);
  if (project.company_name)      detailRows.push(['Company',          project.company_name + (project.supplier_contact ? `  (${project.supplier_contact})` : '')]);
  if (project.external_pm_name) detailRows.push(['External PM',      project.external_pm_name + (project.external_pm_contact ? `  (${project.external_pm_contact})` : '')]);
  if (project.completion_date)   detailRows.push(['Completed On',     fmtDate(project.completion_date) + (project.completed_by_name ? `  by ${project.completed_by_name}` : '')]);
  if (project.requisition_number) detailRows.push(['Requisition',    project.requisition_number]);

  autoTable(doc, {
    body:      detailRows,
    startY:    y,
    margin:    { left: PM, right: PM },
    tableWidth: CW,
    theme:     'plain',
    styles:    { fontSize: 8.5, cellPadding: { top: 2.5, bottom: 2.5, left: 3, right: 3 }, textColor: C.text },
    columnStyles: {
      0: { cellWidth: 42, fontStyle: 'bold', textColor: C.label },
      1: { cellWidth: CW - 42 },
    },
    alternateRowStyles: { fillColor: C.rowAlt },
    didDrawPage: (data: any) => {
      if (data.pageNumber > pageNum) { pageNum = data.pageNumber; drawPageChrome(doc, project, dateStr, pageNum); }
    },
  });

  y = (doc as any).lastAutoTable.finalY + 6;

  // ── Section 2: Objectives & Scope ─────────────────────────────────────────
  if (project.objectives || project.description) {
    // Check space — if less than 40mm left, add a page
    if (y > FOOTER_Y - 40) { doc.addPage(); pageNum++; drawPageChrome(doc, project, dateStr, pageNum); y = HEADER_H + 8; }

    y = drawSectionHeader(doc, 'Objectives & Scope', y);

    if (project.objectives) {
      doc.setFont(undefined, 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...C.label);
      doc.text('Objectives', PM + 3, y + 4);
      y += 6;
      doc.setFont(undefined, 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...C.text);
      const objLines: string[] = doc.splitTextToSize(project.objectives, CW - 6);
      doc.text(objLines, PM + 3, y);
      y += objLines.length * 5 + 3;
    }
    if (project.description) {
      doc.setFont(undefined, 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...C.label);
      doc.text('Description', PM + 3, y + 4);
      y += 6;
      doc.setFont(undefined, 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...C.text);
      const descLines: string[] = doc.splitTextToSize(project.description, CW - 6);
      doc.text(descLines, PM + 3, y);
      y += descLines.length * 5 + 3;
    }
    y += 4;
  }

  // ── Section 3: Milestones ─────────────────────────────────────────────────
  if (milestones.length > 0) {
    if (y > FOOTER_Y - 50) { doc.addPage(); pageNum++; drawPageChrome(doc, project, dateStr, pageNum); y = HEADER_H + 8; }

    y = drawSectionHeader(doc, `Milestones  (${completedM} / ${totalM} completed)`, y);

    const msColors: Record<string, RGB> = {
      completed: C.success, in_progress: C.warning, pending: C.muted,
    };

    autoTable(doc, {
      head: [['Milestone', 'Assigned Officer', 'Due Date', 'Started', 'Completed', 'Status']],
      body: milestones.map(m => [
        m.title,
        m.assigned_to_name ?? '—',
        fmtDate(m.due_date),
        fmtDate(m.started_at),
        fmtDate(m.completed_at),
        (statusLabel[m.status] ?? m.status),
      ]),
      startY: y,
      margin: { left: PM, right: PM },
      tableWidth: CW,
      styles:     { fontSize: 8, cellPadding: 2.5, textColor: C.text, overflow: 'ellipsize' },
      headStyles: { fillColor: C.accent, textColor: C.white, fontStyle: 'bold', fontSize: 7.5 },
      alternateRowStyles: { fillColor: C.rowAlt },
      columnStyles: {
        0: { cellWidth: 58 },
        1: { cellWidth: 32 },
        2: { cellWidth: 20 },
        3: { cellWidth: 20 },
        4: { cellWidth: 20 },
        5: { cellWidth: 'auto' as any },
      },
      didParseCell: (data: any) => {
        if (data.section === 'body' && data.column.index === 5) {
          const m = milestones[data.row.index];
          if (m) data.cell.styles.textColor = msColors[m.status] ?? C.muted;
          data.cell.styles.fontStyle = 'bold';
        }
      },
      didDrawPage: (data: any) => {
        if (data.pageNumber > pageNum) { pageNum = data.pageNumber; drawPageChrome(doc, project, dateStr, pageNum); }
      },
    });
    y = (doc as any).lastAutoTable.finalY + 6;
  }

  // ── Section 4: Payments ───────────────────────────────────────────────────
  if (payments.length > 0) {
    if (y > FOOTER_Y - 50) { doc.addPage(); pageNum++; drawPageChrome(doc, project, dateStr, pageNum); y = HEADER_H + 8; }

    const totalPaid    = payments.filter(p => p.status === 'paid')   .reduce((s, p) => s + p.amount, 0);
    const totalPending = payments.filter(p => p.status === 'pending').reduce((s, p) => s + p.amount, 0);

    y = drawSectionHeader(doc, `Payments  (Ksh ${totalPaid.toLocaleString()} paid  |  Ksh ${totalPending.toLocaleString()} pending)`, y);

    const payColors: Record<string, RGB> = { paid: C.success, pending: C.warning, cancelled: C.muted };

    autoTable(doc, {
      head: [['Payment #', 'Type', 'Description', 'Amount (Ksh)', 'Status', 'Date']],
      body: [
        ...payments.map(p => [
          p.payment_number,
          p.payment_type.charAt(0).toUpperCase() + p.payment_type.slice(1),
          p.description ?? '—',
          p.amount.toLocaleString(),
          statusLabel[p.status] ?? p.status,
          fmtDate(p.payment_date),
        ]),
        // Totals
        ['', '', 'Total Paid',    totalPaid.toLocaleString(),    '', ''],
        ['', '', 'Total Pending', totalPending.toLocaleString(), '', ''],
      ],
      startY: y,
      margin: { left: PM, right: PM },
      tableWidth: CW,
      styles:     { fontSize: 8, cellPadding: 2.5, textColor: C.text, overflow: 'ellipsize' },
      headStyles: { fillColor: C.accent, textColor: C.white, fontStyle: 'bold', fontSize: 7.5 },
      alternateRowStyles: { fillColor: C.rowAlt },
      columnStyles: {
        0: { cellWidth: 28, fontStyle: 'bold' },
        1: { cellWidth: 22 },
        2: { cellWidth: 56 },
        3: { halign: 'right', cellWidth: 30 },
        4: { cellWidth: 22 },
        5: { cellWidth: 'auto' as any },
      },
      didParseCell: (data: any) => {
        const lastTwo = payments.length;
        if (data.section === 'body') {
          if (data.row.index === lastTwo || data.row.index === lastTwo + 1) {
            // Total rows
            data.cell.styles.fillColor = [214, 228, 240];
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.textColor = C.text;
            if (data.column.index === 3) {
              data.cell.styles.textColor = data.row.index === lastTwo ? C.success : C.warning;
            }
          } else if (data.column.index === 4) {
            const p = payments[data.row.index];
            if (p) { data.cell.styles.textColor = payColors[p.status] ?? C.muted; data.cell.styles.fontStyle = 'bold'; }
          }
        }
      },
      didDrawPage: (data: any) => {
        if (data.pageNumber > pageNum) { pageNum = data.pageNumber; drawPageChrome(doc, project, dateStr, pageNum); }
      },
    });
    y = (doc as any).lastAutoTable.finalY + 6;
  }

  // ── Section 5: Risks & Notes ──────────────────────────────────────────────
  const hasRisks = !!(project.risk_notes);

  if (hasRisks || notes.length > 0) {
    if (y > FOOTER_Y - 50) { doc.addPage(); pageNum++; drawPageChrome(doc, project, dateStr, pageNum); y = HEADER_H + 8; }

    y = drawSectionHeader(doc, 'Risks, Issues & Notes', y);

    // risk_notes from project
    if (project.risk_notes) {
      doc.setFillColor(254, 243, 199); // amber-100
      doc.roundedRect(PM, y, CW, 4, 1, 1, 'F');
      doc.setFillColor(...C.warning);
      doc.roundedRect(PM, y, 3, 4, 1, 1, 'F');
      y += 6;
      doc.setFont(undefined, 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...C.warning);
      doc.text('Risk Notes', PM + 3, y);
      y += 5;
      doc.setFont(undefined, 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...C.text);
      const lines: string[] = doc.splitTextToSize(project.risk_notes, CW - 6);
      doc.text(lines, PM + 3, y);
      y += lines.length * 5 + 6;
    }

    // Notes table (all notes: type + content)
    if (notes.length > 0) {
      const noteTypeColor: Record<string, RGB> = {
        risk: C.danger, challenge: C.warning, observation: C.accent, general: C.muted,
      };

      autoTable(doc, {
        head: [['Type', 'Note', 'Recorded By', 'Date']],
        body: notes.map(n => [
          n.note_type.charAt(0).toUpperCase() + n.note_type.slice(1),
          n.content,
          n.created_by_name ?? '—',
          fmtDate(n.created_at),
        ]),
        startY: y,
        margin: { left: PM, right: PM },
        tableWidth: CW,
        styles:     { fontSize: 8, cellPadding: 2.5, textColor: C.text, overflow: 'linebreak' },
        headStyles: { fillColor: C.accent, textColor: C.white, fontStyle: 'bold', fontSize: 7.5 },
        alternateRowStyles: { fillColor: C.rowAlt },
        columnStyles: {
          0: { cellWidth: 24, fontStyle: 'bold' },
          1: { cellWidth: CW - 24 - 34 - 22 },
          2: { cellWidth: 34 },
          3: { cellWidth: 22 },
        },
        didParseCell: (data: any) => {
          if (data.section === 'body' && data.column.index === 0) {
            const n = notes[data.row.index];
            if (n) data.cell.styles.textColor = noteTypeColor[n.note_type] ?? C.muted;
          }
        },
        didDrawPage: (data: any) => {
          if (data.pageNumber > pageNum) { pageNum = data.pageNumber; drawPageChrome(doc, project, dateStr, pageNum); }
        },
      });
      y = (doc as any).lastAutoTable.finalY + 6;
    }
  }

  // Save
  const safeName = project.title.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 40);
  doc.save(`${project.project_number}_${safeName}_Overview.pdf`);
}
