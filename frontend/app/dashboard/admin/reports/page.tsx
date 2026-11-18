'use client';

import { useEffect, useState } from 'react';
import { FileSpreadsheet, FileText as FilePdfIcon } from 'lucide-react';
import { analyticsApi } from '@/lib/api';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';

// ─── Types ────────────────────────────────────────────────────────────────────

interface AssetRow {
  asset_number: string;
  name: string;
  category: string;
  department_name: string;
  condition: string;
  status: string;
  verification_status: string;
}

interface DeptRow {
  department_name: string;
  status: string;
  count: string;
  total_budget: string;
}

interface ProjectRow {
  id: string;
  project_number: string;
  title: string;
  status: string;
  progress_percent: number;
  start_date: string;
  end_date: string;
  project_manager_name: string;
  department_name: string;
  budget?: number;
}

interface PaymentRow {
  project_number: string;
  project_title: string;
  paid_total: string;
  pending_total: string;
  cancelled_total: string;
}

// ─── PDF colour palette (matches system theme) ────────────────────────────────

type RGB = [number, number, number];

const C = {
  primary:  [15,  23,  42]  as RGB,  // slate-900  — header bar bg
  accent:   [42, 148, 196]  as RGB,  // --main      — table headers, accent stripe
  accentLt: [235, 248, 255] as RGB,  // light blue  — summary box bg
  white:    [255, 255, 255] as RGB,
  text:     [30,  41,  59]  as RGB,  // slate-800
  muted:    [100, 116, 139] as RGB,  // slate-500
  border:   [226, 232, 240] as RGB,  // slate-200
  rowAlt:   [248, 250, 252] as RGB,  // slate-50
  success:  [22, 163,  74]  as RGB,  // green-600
  warning:  [217, 119,   6] as RGB,  // amber-600
  danger:   [220,  38,  38] as RGB,  // red-600
};

// A4 portrait constants (mm)
const PW = 210;
const PM = 12;          // page margin
const CW = PW - 2 * PM; // content width
const HEADER_H = 26;
const FOOTER_Y = 284;

// ─── Shared PDF drawing helpers ───────────────────────────────────────────────

function drawPageChrome(doc: any, title: string, subtitle: string, dateStr: string, pageNum: number) {
  // Header bar
  doc.setFillColor(...C.primary);
  doc.rect(0, 0, PW, HEADER_H, 'F');
  // Accent top stripe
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

  // Right: report title + subtitle + date
  doc.setTextColor(...C.white);
  doc.setFont(undefined, 'bold');
  doc.setFontSize(11);
  doc.text(title, PW - PM, 12, { align: 'right' });
  doc.setFont(undefined, 'normal');
  doc.setFontSize(7);
  doc.setTextColor(170, 205, 225);
  doc.text(subtitle, PW - PM, 18, { align: 'right' });
  doc.setFontSize(6.5);
  doc.text(dateStr, PW - PM, 23, { align: 'right' });

  // Footer line
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.3);
  doc.line(PM, FOOTER_Y, PW - PM, FOOTER_Y);

  // Footer text
  doc.setFont(undefined, 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...C.muted);
  doc.text('KatIMS — Project Implementation Monitoring System', PM, FOOTER_Y + 4.5);
  doc.text('CONFIDENTIAL', PW / 2, FOOTER_Y + 4.5, { align: 'center' });
  doc.text(`Page ${pageNum}`, PW - PM, FOOTER_Y + 4.5, { align: 'right' });
}

function drawSummaryBoxes(
  doc: any,
  startY: number,
  items: Array<{ label: string; value: string; color: RGB }>,
) {
  const gap   = 3;
  const boxW  = (CW - gap * (items.length - 1)) / items.length;
  const boxH  = 18;

  items.forEach((item, i) => {
    const x = PM + i * (boxW + gap);
    doc.setFillColor(...C.accentLt);
    doc.roundedRect(x, startY, boxW, boxH, 2, 2, 'F');
    doc.setFillColor(...item.color);
    doc.roundedRect(x, startY, 3.5, boxH, 1, 1, 'F');

    doc.setFont(undefined, 'bold');
    doc.setFontSize(14);
    doc.setTextColor(...C.text);
    doc.text(item.value, x + (boxW + 4) / 2, startY + 11, { align: 'center' });

    doc.setFont(undefined, 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...C.muted);
    doc.text(item.label, x + (boxW + 4) / 2, startY + 16, { align: 'center' });
  });

  return startY + boxH; // bottom edge of boxes
}

function drawSectionLabel(doc: any, label: string, y: number) {
  doc.setFont(undefined, 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...C.text);
  doc.text(label, PM, y);
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.25);
  doc.line(PM, y + 2, PW - PM, y + 2);
}

const genDate = () =>
  new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });

// ─── PDF: Procurement Summary ─────────────────────────────────────────────────

async function exportProcurementPdf(
  byDepartment: DeptRow[],
  byStatus: Record<string, number>,
) {
  const { default: jsPDF }    = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new (jsPDF as any)({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const dateStr = `Generated: ${genDate()}`;
  const REQ_STATUSES = ['pending', 'reviewed', 'approved', 'rejected', 'awarded', 'implementation', 'completed'];

  // Build pivot
  const depts = [...new Set(byDepartment.map(r => r.department_name))];
  const pivot: Record<string, Record<string, number>> = {};
  const deptBudgets: Record<string, number> = {};
  for (const row of byDepartment) {
    pivot[row.department_name] ??= {};
    pivot[row.department_name][row.status] = parseInt(row.count, 10);
    deptBudgets[row.department_name] = (deptBudgets[row.department_name] || 0) + parseFloat(row.total_budget || '0');
  }
  const total       = Object.values(byStatus).reduce((a, b) => a + b, 0);
  const totalBudget = Object.values(deptBudgets).reduce((a, b) => a + b, 0);

  // Pre-compute layout positions
  const SUMMARY_Y   = HEADER_H + 4;
  const SUMMARY_BTM = SUMMARY_Y + 18;
  const SECTION_Y   = SUMMARY_BTM + 6;
  const TABLE_Y     = SECTION_Y + 6;

  const summaryItems = [
    { label: 'Total Requisitions', value: String(total),                                                              color: C.accent   },
    { label: 'Awaiting Action',    value: String((byStatus.pending || 0) + (byStatus.reviewed || 0)),                color: C.warning  },
    { label: 'Approved / Awarded', value: String((byStatus.approved || 0) + (byStatus.awarded || 0)),                color: C.success  },
    { label: 'Completed',          value: String(byStatus.completed || 0),                                            color: C.muted    },
    { label: 'Est. Budget (Ksh)',  value: totalBudget >= 1e6 ? `${(totalBudget / 1e6).toFixed(1)}M` : `${(totalBudget / 1e3).toFixed(0)}K`, color: C.accent },
  ];

  // Table data
  const ABBR = ['Pend', 'Rev\'d', 'Appvd', 'Reject', 'Award', 'Impl', 'Done'];
  const headers = ['Department', ...ABBR, 'Budget (Ksh)'];
  const rows = depts.map(d => [
    d,
    ...REQ_STATUSES.map(s => String(pivot[d]?.[s] ?? 0)),
    (deptBudgets[d] || 0).toLocaleString(),
  ]);
  // Status summary rows at bottom
  const totalRow = [
    'TOTAL',
    ...REQ_STATUSES.map(s => String(byStatus[s] || 0)),
    totalBudget.toLocaleString(),
  ];

  autoTable(doc, {
    head:  [headers],
    body:  [...rows, totalRow],
    startY: TABLE_Y,
    margin: { left: PM, right: PM },
    tableWidth: CW,
    styles:          { fontSize: 8,   cellPadding: 2.8, textColor: C.text,    overflow: 'ellipsize' },
    headStyles:      { fillColor: C.accent, textColor: C.white, fontStyle: 'bold', fontSize: 7.5 },
    alternateRowStyles: { fillColor: C.rowAlt },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 40 },
      8: { halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (data: any) => {
      if (data.section === 'body' && data.row.index === rows.length) {
        data.cell.styles.fillColor    = [226, 232, 240];
        data.cell.styles.fontStyle    = 'bold';
        data.cell.styles.textColor    = C.text;
      }
    },
    didDrawPage: (data: any) => {
      drawPageChrome(doc, 'Procurement Summary', 'Requisitions by department & status', dateStr, data.pageNumber);
      if (data.pageNumber === 1) {
        drawSummaryBoxes(doc, SUMMARY_Y, summaryItems);
        drawSectionLabel(doc, 'Requisitions by Department', SECTION_Y);
      }
    },
  });

  doc.save('Procurement_Summary_Report.pdf');
}

// ─── PDF: Project Progress ────────────────────────────────────────────────────

async function exportProjectsPdf(projects: ProjectRow[], today: string) {
  const { default: jsPDF }    = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new (jsPDF as any)({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const dateStr = `Generated: ${genDate()}`;
  const counts  = projects.reduce((acc, p) => {
    acc[p.status] = (acc[p.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  const delayed = projects.filter(
    p => p.end_date < today && !['completed', 'cancelled'].includes(p.status),
  ).length;
  const avgProgress = projects.length
    ? Math.round(projects.reduce((s, p) => s + p.progress_percent, 0) / projects.length)
    : 0;

  const SUMMARY_Y   = HEADER_H + 4;
  const SUMMARY_BTM = SUMMARY_Y + 18;
  const SECTION_Y   = SUMMARY_BTM + 6;
  const TABLE_Y     = SECTION_Y + 6;

  const summaryItems = [
    { label: 'Total Projects', value: String(projects.length),        color: C.accent   },
    { label: 'In Progress',    value: String(counts.in_progress || 0), color: C.warning  },
    { label: 'Completed',      value: String(counts.completed || 0),   color: C.success  },
    { label: 'Delayed',        value: String(delayed),                  color: C.danger   },
    { label: 'Avg Progress',   value: `${avgProgress}%`,               color: C.accent   },
  ];

  const headers = ['Proj #', 'Title', 'Dept', 'Status', '%', 'Start', 'End Date', 'Manager'];
  const tableRows = projects.map(p => {
    const isDelayed = p.end_date < today && !['completed', 'cancelled'].includes(p.status);
    return [
      p.project_number,
      p.title,
      p.department_name,
      p.status.replace(/_/g, ' '),
      `${p.progress_percent}%`,
      p.start_date || '—',
      p.end_date   || '—',
      p.project_manager_name,
      isDelayed, // carry flag for styling (not rendered — filtered out below)
    ];
  });

  autoTable(doc, {
    head:   [headers],
    body:   tableRows.map(r => r.slice(0, 8)), // drop the flag column
    startY: TABLE_Y,
    margin: { left: PM, right: PM },
    tableWidth: CW,
    styles:      { fontSize: 7.5, cellPadding: 2.5, textColor: C.text, overflow: 'ellipsize' },
    headStyles:  { fillColor: C.accent, textColor: C.white, fontStyle: 'bold', fontSize: 7 },
    alternateRowStyles: { fillColor: C.rowAlt },
    columnStyles: {
      0: { cellWidth: 22, fontStyle: 'bold' },
      1: { cellWidth: 46 },
      2: { cellWidth: 28 },
      3: { cellWidth: 20 },
      4: { cellWidth: 11, halign: 'center' },
      5: { cellWidth: 18 },
      6: { cellWidth: 18 },
      7: { cellWidth: 'auto' as any },
    },
    didParseCell: (data: any) => {
      if (data.section === 'body' && data.column.index === 6) {
        const isDelayed = tableRows[data.row.index]?.[8];
        if (isDelayed) {
          data.cell.styles.textColor = C.danger;
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
    didDrawPage: (data: any) => {
      drawPageChrome(doc, 'Project Progress Report', 'Status and progress of all projects', dateStr, data.pageNumber);
      if (data.pageNumber === 1) {
        drawSummaryBoxes(doc, SUMMARY_Y, summaryItems);
        drawSectionLabel(doc, 'Project Status Overview', SECTION_Y);
      }
    },
  });

  doc.save('Project_Progress_Report.pdf');
}

// ─── PDF: Financial Summary ───────────────────────────────────────────────────

async function exportFinancialPdf(byProject: PaymentRow[]) {
  const { default: jsPDF }    = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new (jsPDF as any)({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const dateStr = `Generated: ${genDate()}`;

  const totalPaid      = byProject.reduce((s, r) => s + parseFloat(r.paid_total      || '0'), 0);
  const totalPending   = byProject.reduce((s, r) => s + parseFloat(r.pending_total   || '0'), 0);
  const totalCancelled = byProject.reduce((s, r) => s + parseFloat(r.cancelled_total || '0'), 0);
  const totalCommit    = totalPaid + totalPending;

  const fmtK = (n: number) =>
    n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : `${(n / 1_000).toFixed(0)}K`;
  const fmt  = (n: number) => n.toLocaleString();

  const SUMMARY_Y   = HEADER_H + 4;
  const SUMMARY_BTM = SUMMARY_Y + 18;
  const TOTALS_Y    = SUMMARY_BTM + 6;
  const SECTION_Y   = TOTALS_Y + 8;
  const TABLE_Y     = SECTION_Y + 6;

  const summaryItems = [
    { label: 'Total Paid (Ksh)',      value: fmtK(totalPaid),      color: C.success },
    { label: 'Total Pending (Ksh)',   value: fmtK(totalPending),   color: C.warning },
    { label: 'Cancelled (Ksh)',       value: fmtK(totalCancelled), color: C.muted   },
    { label: 'Net Commitment (Ksh)',  value: fmtK(totalCommit),    color: C.accent  },
  ];

  const headers = ['Project #', 'Project Title', 'Paid (Ksh)', 'Pending (Ksh)', 'Cancelled (Ksh)', 'Total (Ksh)'];
  const rows = byProject.map(r => {
    const paid      = parseFloat(r.paid_total      || '0');
    const pending   = parseFloat(r.pending_total   || '0');
    const cancelled = parseFloat(r.cancelled_total || '0');
    return [
      r.project_number,
      r.project_title,
      fmt(paid),
      fmt(pending),
      fmt(cancelled),
      fmt(paid + pending + cancelled),
    ];
  });

  autoTable(doc, {
    head:  [headers],
    body:  [
      ...rows,
      ['', 'TOTAL', fmt(totalPaid), fmt(totalPending), fmt(totalCancelled), fmt(totalCommit)],
    ],
    startY: TABLE_Y,
    margin: { left: PM, right: PM },
    tableWidth: CW,
    styles:      { fontSize: 8, cellPadding: 3, textColor: C.text },
    headStyles:  { fillColor: C.accent, textColor: C.white, fontStyle: 'bold', fontSize: 7.5 },
    alternateRowStyles: { fillColor: C.rowAlt },
    columnStyles: {
      0: { cellWidth: 22, fontStyle: 'bold' },
      1: { cellWidth: 52 },
      2: { halign: 'right', textColor: C.success },
      3: { halign: 'right', textColor: C.warning },
      4: { halign: 'right', textColor: C.muted   },
      5: { halign: 'right', fontStyle: 'bold'    },
    },
    didParseCell: (data: any) => {
      if (data.section === 'body' && data.row.index === rows.length) {
        data.cell.styles.fillColor = [214, 228, 240];
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor = C.text;
      }
    },
    didDrawPage: (data: any) => {
      drawPageChrome(doc, 'Financial Summary Report', 'Payment status across all projects', dateStr, data.pageNumber);
      if (data.pageNumber === 1) {
        drawSummaryBoxes(doc, SUMMARY_Y, summaryItems);

        // Full-amount detail line
        doc.setFont(undefined, 'normal');
        doc.setFontSize(7);
        doc.setTextColor(...C.muted);
        doc.text(
          `Paid: Ksh ${fmt(totalPaid)}   |   Pending: Ksh ${fmt(totalPending)}   |   Cancelled: Ksh ${fmt(totalCancelled)}   |   Commitment: Ksh ${fmt(totalCommit)}`,
          PM, TOTALS_Y,
        );

        drawSectionLabel(doc, 'Payment Breakdown by Project', SECTION_Y);
      }
    },
  });

  doc.save('Financial_Summary_Report.pdf');
}

// ─── Excel exports (with summary header) ─────────────────────────────────────

async function exportProcurementExcel(byDepartment: DeptRow[], byStatus: Record<string, number>) {
  const XLSX = await import('xlsx');
  const REQ_STATUSES = ['pending', 'reviewed', 'approved', 'rejected', 'awarded', 'implementation', 'completed'];
  const depts = [...new Set(byDepartment.map(r => r.department_name))];
  const pivot: Record<string, Record<string, number>> = {};
  const deptBudgets: Record<string, number> = {};
  for (const row of byDepartment) {
    pivot[row.department_name] ??= {};
    pivot[row.department_name][row.status] = parseInt(row.count, 10);
    deptBudgets[row.department_name] = (deptBudgets[row.department_name] || 0) + parseFloat(row.total_budget || '0');
  }
  const total = Object.values(byStatus).reduce((a, b) => a + b, 0);

  const wsData = [
    ['KatIMS — Procurement Summary Report'],
    [`Generated: ${genDate()}`],
    [],
    ['SUMMARY'],
    ['Total Requisitions', total],
    ['Awaiting Action', (byStatus.pending || 0) + (byStatus.reviewed || 0)],
    ['Approved / Awarded', (byStatus.approved || 0) + (byStatus.awarded || 0)],
    ['Completed', byStatus.completed || 0],
    [],
    ['Department', ...REQ_STATUSES, 'Total Budget (Ksh)'],
    ...depts.map(d => [d, ...REQ_STATUSES.map(s => pivot[d]?.[s] ?? 0), deptBudgets[d] || 0]),
    ['TOTAL', ...REQ_STATUSES.map(s => byStatus[s] || 0), Object.values(deptBudgets).reduce((a, b) => a + b, 0)],
  ];
  const ws = XLSX.utils.aoa_to_sheet(wsData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Procurement');
  XLSX.writeFile(wb, 'Procurement_Summary_Report.xlsx');
}

async function exportProjectsExcel(projects: ProjectRow[], today: string) {
  const XLSX = await import('xlsx');
  const delayed = projects.filter(
    p => p.end_date < today && !['completed', 'cancelled'].includes(p.status),
  ).length;
  const avgPct = projects.length
    ? Math.round(projects.reduce((s, p) => s + p.progress_percent, 0) / projects.length)
    : 0;

  const wsData = [
    ['KatIMS — Project Progress Report'],
    [`Generated: ${genDate()}`],
    [],
    ['SUMMARY'],
    ['Total Projects',  projects.length],
    ['In Progress',     projects.filter(p => p.status === 'in_progress').length],
    ['Completed',       projects.filter(p => p.status === 'completed').length],
    ['Delayed',         delayed],
    ['Average Progress', `${avgPct}%`],
    [],
    ['Project #', 'Title', 'Department', 'Status', 'Progress %', 'Start Date', 'End Date', 'Manager', 'Delayed?'],
    ...projects.map(p => [
      p.project_number,
      p.title,
      p.department_name,
      p.status.replace(/_/g, ' '),
      p.progress_percent,
      p.start_date || '',
      p.end_date   || '',
      p.project_manager_name,
      p.end_date < today && !['completed', 'cancelled'].includes(p.status) ? 'Yes' : '',
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(wsData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Projects');
  XLSX.writeFile(wb, 'Project_Progress_Report.xlsx');
}

async function exportFinancialExcel(byProject: PaymentRow[]) {
  const XLSX = await import('xlsx');
  const totalPaid      = byProject.reduce((s, r) => s + parseFloat(r.paid_total      || '0'), 0);
  const totalPending   = byProject.reduce((s, r) => s + parseFloat(r.pending_total   || '0'), 0);
  const totalCancelled = byProject.reduce((s, r) => s + parseFloat(r.cancelled_total || '0'), 0);

  const wsData = [
    ['KatIMS — Financial Summary Report'],
    [`Generated: ${genDate()}`],
    [],
    ['SUMMARY'],
    ['Total Paid (Ksh)',    totalPaid],
    ['Total Pending (Ksh)', totalPending],
    ['Cancelled (Ksh)',     totalCancelled],
    ['Net Commitment (Ksh)', totalPaid + totalPending],
    [],
    ['Project #', 'Project Title', 'Paid (Ksh)', 'Pending (Ksh)', 'Cancelled (Ksh)', 'Total (Ksh)'],
    ...byProject.map(r => {
      const paid      = parseFloat(r.paid_total      || '0');
      const pending   = parseFloat(r.pending_total   || '0');
      const cancelled = parseFloat(r.cancelled_total || '0');
      return [r.project_number, r.project_title, paid, pending, cancelled, paid + pending + cancelled];
    }),
    ['', 'TOTAL', totalPaid, totalPending, totalCancelled, totalPaid + totalPending],
  ];
  const ws = XLSX.utils.aoa_to_sheet(wsData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Financial');
  XLSX.writeFile(wb, 'Financial_Summary_Report.xlsx');
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function ExportButtons({ onPdf, onExcel, onCsv }: { onPdf: () => void; onExcel: () => void; onCsv?: () => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {onCsv && (
        <Button variant="outline" size="sm" onClick={onCsv}>
          <FileSpreadsheet className="h-4 w-4 mr-1 text-green-600" />CSV
        </Button>
      )}
      <Button variant="outline" size="sm" onClick={onExcel}>
        <FileSpreadsheet className="h-4 w-4 mr-1 text-emerald-600" />Excel
      </Button>
      <Button variant="outline" size="sm" onClick={onPdf}>
        <FilePdfIcon className="h-4 w-4 mr-1 text-red-500" />PDF
      </Button>
    </div>
  );
}

// ─── Shared Download Helper ───────────────────────────────────────────────────

const downloadFile = (blob: Blob, filename: string) => {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.URL.revokeObjectURL(url);
  document.body.removeChild(a);
};

// ─── Tab: Procurement Summary ─────────────────────────────────────────────────

function ProcurementTab({
  byDepartment,
  byStatus,
}: {
  byDepartment: DeptRow[];
  byStatus: Record<string, number>;
}) {
  const depts    = [...new Set(byDepartment.map(r => r.department_name))];
  const statuses = ['pending', 'reviewed', 'approved', 'rejected', 'awarded', 'implementation', 'completed'];

  const pivot: Record<string, Record<string, number>> = {};
  for (const row of byDepartment) {
    pivot[row.department_name] ??= {};
    pivot[row.department_name][row.status] = parseInt(row.count, 10);
  }
  const deptBudgets: Record<string, number> = {};
  for (const row of byDepartment) {
    deptBudgets[row.department_name] = (deptBudgets[row.department_name] || 0) + parseFloat(row.total_budget || '0');
  }

  const handleCsv = async () => {
    try {
      const blob = await analyticsApi.downloadProcurementReport();
      downloadFile(blob, 'procurement_summary_report.csv');
    } catch (err) {
      console.error('Failed to download CSV:', err);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-sm font-semibold text-slate-700">Procurement Summary by Department</h2>
        <ExportButtons
          onPdf={() => exportProcurementPdf(byDepartment, byStatus)}
          onExcel={() => exportProcurementExcel(byDepartment, byStatus)}
          onCsv={handleCsv}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Object.entries(byStatus).map(([s, n]) => (
          <div key={s} className="card-surface p-4">
            <p className="text-xs text-slate-500 capitalize">{s}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{n}</p>
          </div>
        ))}
      </div>

      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Department</TableHead>
            {statuses.map(s => (
              <TableHead key={s} className="text-center">{s}</TableHead>
            ))}
            <TableHead className="text-right">Budget (Ksh)</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {depts.map(dept => (
            <TableRow key={dept}>
              <TableCell className="whitespace-nowrap font-medium text-slate-800">{dept}</TableCell>
              {statuses.map(s => (
                <TableCell key={s} className="text-center text-slate-500">{pivot[dept]?.[s] ?? 0}</TableCell>
              ))}
              <TableCell className="text-right whitespace-nowrap font-mono text-xs text-slate-700">
                {deptBudgets[dept]?.toLocaleString() ?? '0'}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// ─── Tab: Project Progress ────────────────────────────────────────────────────

const STATUS_BADGE: Record<string, string> = {
  planned:     'bg-blue-100 text-blue-700',
  in_progress: 'bg-yellow-100 text-yellow-700',
  delayed:     'bg-red-100 text-red-700',
  completed:   'bg-green-100 text-green-700',
  cancelled:   'bg-gray-100 text-gray-600',
};

function ProjectProgressTab({
  projects,
  today,
}: {
  projects: ProjectRow[];
  today: string;
}) {
  const handleCsv = async () => {
    try {
      const blob = await analyticsApi.downloadProgressReport();
      downloadFile(blob, 'project_progress_report.csv');
    } catch (err) {
      console.error('Failed to download CSV:', err);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-sm font-semibold text-slate-700">Project Progress</h2>
        <ExportButtons
          onPdf={() => exportProjectsPdf(projects, today)}
          onExcel={() => exportProjectsExcel(projects, today)}
          onCsv={handleCsv}
        />
      </div>
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>#</TableHead>
            <TableHead>Title</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Progress</TableHead>
            <TableHead>Start</TableHead>
            <TableHead>End</TableHead>
            <TableHead>Manager</TableHead>
            <TableHead>Department</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {projects.map(p => {
            const isDelayed = p.end_date < today && !['completed', 'cancelled'].includes(p.status);
            return (
              <TableRow key={p.id} className={isDelayed ? 'bg-red-50/40 hover:bg-red-50/60' : ''}>
                <TableCell className="whitespace-nowrap">
                  <span className="font-mono text-xs text-slate-400">{p.project_number}</span>
                </TableCell>
                <TableCell className="whitespace-nowrap font-medium text-slate-800">{p.title}</TableCell>
                <TableCell className="whitespace-nowrap">
                  <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_BADGE[p.status] || 'bg-slate-100 text-slate-600'}`}>
                    {p.status.replace('_', ' ')}
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-1 rounded-full bg-slate-100 overflow-hidden min-w-[60px]">
                      <div className="h-full rounded-full bg-main" style={{ width: `${p.progress_percent}%` }} />
                    </div>
                    <span className="text-xs text-slate-500 shrink-0">{p.progress_percent}%</span>
                  </div>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <span className="text-xs text-slate-400">{p.start_date}</span>
                </TableCell>
                <TableCell className={`whitespace-nowrap text-xs ${isDelayed ? 'text-red-600 font-semibold' : 'text-slate-400'}`}>{p.end_date}</TableCell>
                <TableCell className="whitespace-nowrap">
                  <span className="text-slate-600">{p.project_manager_name}</span>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <span className="text-slate-600">{p.department_name}</span>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

// ─── Tab: Financial Summary ────────────────────────────────────────────────────

function FinancialTab({ byProject }: { byProject: PaymentRow[] }) {
  const totalPaid      = byProject.reduce((s, r) => s + parseFloat(r.paid_total      || '0'), 0);
  const totalPending   = byProject.reduce((s, r) => s + parseFloat(r.pending_total   || '0'), 0);
  const totalCancelled = byProject.reduce((s, r) => s + parseFloat(r.cancelled_total || '0'), 0);

  const handleCsv = async () => {
    try {
      const blob = await analyticsApi.downloadFinancialReport();
      downloadFile(blob, 'financial_summary_report.csv');
    } catch (err) {
      console.error('Failed to download CSV:', err);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-sm font-semibold text-slate-700">Financial Summary</h2>
        <ExportButtons
          onPdf={() => exportFinancialPdf(byProject)}
          onExcel={() => exportFinancialExcel(byProject)}
          onCsv={handleCsv}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { label: 'Total Paid',    value: totalPaid,      color: 'text-emerald-700', bg: 'bg-emerald-50' },
          { label: 'Total Pending', value: totalPending,   color: 'text-amber-700',   bg: 'bg-amber-50'   },
          { label: 'Cancelled',     value: totalCancelled, color: 'text-slate-600',   bg: 'bg-slate-50'   },
        ].map(s => (
          <div key={s.label} className={`${s.bg} rounded-xl p-4`}>
            <p className="text-xs text-slate-500">{s.label}</p>
            <p className={`mt-1 text-lg font-bold font-mono ${s.color}`}>Ksh {s.value.toLocaleString()}</p>
          </div>
        ))}
      </div>

      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Project #</TableHead>
            <TableHead>Title</TableHead>
            <TableHead className="text-right">Paid (Ksh)</TableHead>
            <TableHead className="text-right">Pending (Ksh)</TableHead>
            <TableHead className="text-right">Cancelled (Ksh)</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {byProject.map((r, i) => (
            <TableRow key={i}>
              <TableCell className="whitespace-nowrap">
                <span className="font-mono text-xs text-slate-400">{r.project_number}</span>
              </TableCell>
              <TableCell className="whitespace-nowrap font-medium text-slate-800">{r.project_title}</TableCell>
              <TableCell className="text-right whitespace-nowrap font-mono text-xs text-emerald-700">{parseFloat(r.paid_total || '0').toLocaleString()}</TableCell>
              <TableCell className="text-right whitespace-nowrap font-mono text-xs text-amber-700">{parseFloat(r.pending_total || '0').toLocaleString()}</TableCell>
              <TableCell className="text-right whitespace-nowrap font-mono text-xs text-slate-400">{parseFloat(r.cancelled_total || '0').toLocaleString()}</TableCell>
            </TableRow>
          ))}
          <TableRow className="border-t-2 border-slate-200 bg-slate-50">
            <TableCell colSpan={2} className="font-semibold text-slate-800 text-xs">Total</TableCell>
            <TableCell className="text-right whitespace-nowrap font-mono font-bold text-xs text-emerald-700">{totalPaid.toLocaleString()}</TableCell>
            <TableCell className="text-right whitespace-nowrap font-mono font-bold text-xs text-amber-700">{totalPending.toLocaleString()}</TableCell>
            <TableCell className="text-right whitespace-nowrap font-mono font-bold text-xs text-slate-500">{totalCancelled.toLocaleString()}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}

// ─── PDF: Complaints Summary ──────────────────────────────────────────────────

async function exportComplaintsPdf(
  byDepartment: { department_name: string; status: string; count: string }[],
  byStatus: Record<string, number>,
  byPriority: Record<string, number>,
) {
  const { default: jsPDF }    = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new (jsPDF as any)({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const dateStr = `Generated: ${genDate()}`;
  const COMP_STATUSES = ['submitted', 'assigned', 'reassigned', 'in_progress', 'resolved', 'closed'];

  const depts = [...new Set(byDepartment.map(r => r.department_name))];
  const pivot: Record<string, Record<string, number>> = {};
  for (const row of byDepartment) {
    pivot[row.department_name] ??= {};
    pivot[row.department_name][row.status] = parseInt(row.count, 10);
  }

  const total = Object.values(byStatus).reduce((a, b) => a + b, 0);

  const SUMMARY_Y   = HEADER_H + 4;
  const SUMMARY_BTM = SUMMARY_Y + 18;
  const SECTION_Y   = SUMMARY_BTM + 6;
  const TABLE_Y     = SECTION_Y + 6;

  const summaryItems = [
    { label: 'Total Complaints', value: String(total), color: C.accent },
    { label: 'Pending', value: String((byStatus.submitted || 0) + (byStatus.assigned || 0) + (byStatus.reassigned || 0)), color: C.warning },
    { label: 'In Progress', value: String(byStatus.in_progress || 0), color: C.accent },
    { label: 'Resolved/Closed', value: String((byStatus.resolved || 0) + (byStatus.closed || 0)), color: C.success },
    { label: 'Urgent', value: String(byPriority.urgent || 0), color: C.danger },
  ];

  const ABBR = ['Sub\'d', 'Assign', 'Re-assign', 'In Prog', 'Resolv', 'Close'];
  const headers = ['Department', ...ABBR, 'Total'];
  const rows = depts.map(d => [
    d,
    ...COMP_STATUSES.map(s => String(pivot[d]?.[s] ?? 0)),
    COMP_STATUSES.reduce((sum, s) => sum + (pivot[d]?.[s] ?? 0), 0),
  ]);

  const totalRow = [
    'TOTAL',
    ...COMP_STATUSES.map(s => String(byStatus[s] || 0)),
    total,
  ];

  autoTable(doc, {
    head:  [headers],
    body:  [...rows, totalRow],
    startY: TABLE_Y,
    margin: { left: PM, right: PM },
    tableWidth: CW,
    styles:          { fontSize: 8,   cellPadding: 2.8, textColor: C.text,    overflow: 'ellipsize' },
    headStyles:      { fillColor: C.accent, textColor: C.white, fontStyle: 'bold', fontSize: 7.5 },
    alternateRowStyles: { fillColor: C.rowAlt },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 40 },
      7: { halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (data: any) => {
      if (data.section === 'body' && data.row.index === rows.length) {
        data.cell.styles.fillColor    = [226, 232, 240];
        data.cell.styles.fontStyle    = 'bold';
        data.cell.styles.textColor    = C.text;
      }
    },
    didDrawPage: (data: any) => {
      drawPageChrome(doc, 'Complaints Summary', 'Complaints by department & status', dateStr, data.pageNumber);
      if (data.pageNumber === 1) {
        drawSummaryBoxes(doc, SUMMARY_Y, summaryItems);
        drawSectionLabel(doc, 'Complaints by Department', SECTION_Y);
      }
    },
  });

  doc.save('Complaints_Summary_Report.pdf');
}

// ─── Excel: Complaints Summary ───────────────────────────────────────────────

async function exportComplaintsExcel(
  byDepartment: { department_name: string; status: string; count: string }[],
  byStatus: Record<string, number>,
  byPriority: Record<string, number>,
) {
  const XLSX = await import('xlsx');
  const COMP_STATUSES = ['submitted', 'assigned', 'reassigned', 'in_progress', 'resolved', 'closed'];
  const depts = [...new Set(byDepartment.map(r => r.department_name))];
  const pivot: Record<string, Record<string, number>> = {};
  for (const row of byDepartment) {
    pivot[row.department_name] ??= {};
    pivot[row.department_name][row.status] = parseInt(row.count, 10);
  }
  const total = Object.values(byStatus).reduce((a, b) => a + b, 0);

  const wsData = [
    ['KatIMS — Complaints Summary Report'],
    [`Generated: ${genDate()}`],
    [],
    ['SUMMARY'],
    ['Total Complaints', total],
    ['Pending (Submitted/Assigned/Reassigned)', (byStatus.submitted || 0) + (byStatus.assigned || 0) + (byStatus.reassigned || 0)],
    ['In Progress', byStatus.in_progress || 0],
    ['Resolved', byStatus.resolved || 0],
    ['Closed', byStatus.closed || 0],
    ['Urgent Priority', byPriority.urgent || 0],
    ['High Priority', byPriority.high || 0],
    [],
    ['Department', ...COMP_STATUSES, 'Total'],
    ...depts.map(d => [d, ...COMP_STATUSES.map(s => pivot[d]?.[s] ?? 0), COMP_STATUSES.reduce((sum, s) => sum + (pivot[d]?.[s] ?? 0), 0)]),
    ['TOTAL', ...COMP_STATUSES.map(s => byStatus[s] || 0), total],
  ];
  const ws = XLSX.utils.aoa_to_sheet(wsData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Complaints');
  XLSX.writeFile(wb, 'Complaints_Summary_Report.xlsx');
}

// ─── Tab: Complaints Summary ─────────────────────────────────────────────────

function ComplaintsTab({
  byDepartment,
  byStatus,
  byPriority,
}: {
  byDepartment: { department_name: string; status: string; count: string }[];
  byStatus: Record<string, number>;
  byPriority: Record<string, number>;
}) {
  const depts = [...new Set(byDepartment.map(r => r.department_name))];
  const statuses = ['submitted', 'assigned', 'reassigned', 'in_progress', 'resolved', 'closed'];

  const pivot: Record<string, Record<string, number>> = {};
  for (const row of byDepartment) {
    pivot[row.department_name] ??= {};
    pivot[row.department_name][row.status] = parseInt(row.count, 10);
  }

  const handleCsv = async () => {
    try {
      const blob = await analyticsApi.downloadComplaintsReport();
      downloadFile(blob, 'complaints_summary_report.csv');
    } catch (err) {
      console.error('Failed to download CSV:', err);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-sm font-semibold text-slate-700">Complaints Summary by Department</h2>
        <ExportButtons
          onPdf={() => exportComplaintsPdf(byDepartment, byStatus, byPriority)}
          onExcel={() => exportComplaintsExcel(byDepartment, byStatus, byPriority)}
          onCsv={handleCsv}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Object.entries(byStatus).map(([s, n]) => (
          <div key={s} className="card-surface p-4">
            <p className="text-xs text-slate-500 capitalize">{s.replace('_', ' ')}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{n}</p>
          </div>
        ))}
        <div className="card-surface p-4">
          <p className="text-xs text-slate-500">Urgent Priority</p>
          <p className="mt-1 text-2xl font-bold text-red-600">{byPriority.urgent || 0}</p>
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Department</TableHead>
            {statuses.map(s => (
              <TableHead key={s} className="text-center">{s.replace('_', ' ')}</TableHead>
            ))}
            <TableHead className="text-right">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {depts.map(dept => (
            <TableRow key={dept}>
              <TableCell className="whitespace-nowrap font-medium text-slate-800">{dept}</TableCell>
              {statuses.map(s => (
                <TableCell key={s} className="text-center text-slate-500">{pivot[dept]?.[s] ?? 0}</TableCell>
              ))}
              <TableCell className="text-right whitespace-nowrap font-semibold text-slate-700">
                {statuses.reduce((sum, s) => sum + (pivot[dept]?.[s] ?? 0), 0)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

// ─── Assets Tab ───────────────────────────────────────────────────────────────

function AssetsTab({ assets }: { assets: AssetRow[] }) {
  if (assets.length === 0) {
    return <p className="text-sm text-slate-500 py-4">No assets found.</p>;
  }
  return (
    <div className="table-scroll">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>#</TableHead>
            <TableHead>Name</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Department</TableHead>
            <TableHead>Condition</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Verification</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {assets.map((a, i) => (
            <TableRow key={i}>
              <TableCell className="font-mono text-xs text-slate-400 whitespace-nowrap">{a.asset_number}</TableCell>
              <TableCell className="font-medium text-slate-800 whitespace-nowrap">{a.name}</TableCell>
              <TableCell className="text-slate-600 whitespace-nowrap">{a.category || '—'}</TableCell>
              <TableCell className="text-slate-600 whitespace-nowrap">{a.department_name || '—'}</TableCell>
              <TableCell className="whitespace-nowrap capitalize text-slate-600">{a.condition?.replace(/_/g, ' ') || '—'}</TableCell>
              <TableCell className="whitespace-nowrap capitalize text-slate-600">{a.status?.replace(/_/g, ' ') || '—'}</TableCell>
              <TableCell className="whitespace-nowrap capitalize text-slate-600">{a.verification_status?.replace(/_/g, ' ') || '—'}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// ─── Tab error fallback ────────────────────────────────────────────────────────

function TabError({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50 px-6 py-10 text-center">
      <p className="text-sm font-medium text-slate-600">{message}</p>
      <p className="mt-1 text-xs text-slate-400">Contact your administrator if you believe this is an error.</p>
    </div>
  );
}

// ─── Main page ─────────────────────────────────────────────────────────────────

const TABS = ['Procurement', 'Project Progress', 'Complaints', 'Financial', 'Assets'] as const;
type Tab = typeof TABS[number];

export default function ReportsPage() {
  const [activeTab, setActiveTab] = useState<Tab>('Procurement');
  const [loading,   setLoading]   = useState(true);

  const [requisitionData, setRequisitionData] = useState<{ byDepartment: DeptRow[]; byStatus: Record<string, number> } | null>(null);
  const [projectsData,    setProjectsData]    = useState<{ projects: ProjectRow[]; delayed: ProjectRow[] } | null>(null);
  const [paymentsData,    setPaymentsData]    = useState<{ byProject: PaymentRow[] } | null>(null);
  const [complaintsData,  setComplaintsData]  = useState<{ byDepartment: { department_name: string; status: string; count: string }[]; byStatus: Record<string, number>; byPriority: Record<string, number> } | null>(null);
  const [assetsData,      setAssetsData]      = useState<{ assets: AssetRow[]; byStatus: Record<string, number>; byCategory: Record<string, number> } | null>(null);

  const [errors, setErrors] = useState<Partial<Record<Tab, string>>>({});

  const today = new Date().toISOString().split('T')[0];

  useEffect(() => {
    Promise.allSettled([
      analyticsApi.getRequisitions(),
      analyticsApi.getProjects(),
      analyticsApi.getPayments(),
      analyticsApi.getComplaints(),
      analyticsApi.getAssets(),
    ]).then(([req, proj, pay, comp, assets]) => {
      if (req.status    === 'fulfilled') setRequisitionData(req.value);
      else setErrors(e => ({ ...e, Procurement: 'Procurement data could not be loaded.' }));

      if (proj.status   === 'fulfilled') setProjectsData(proj.value);
      else setErrors(e => ({ ...e, 'Project Progress': 'Project data could not be loaded.' }));

      if (pay.status    === 'fulfilled') setPaymentsData(pay.value);
      else setErrors(e => ({ ...e, Financial: 'Financial data could not be loaded. You may not have access to this report.' }));

      if (comp.status   === 'fulfilled') setComplaintsData(comp.value);
      else setErrors(e => ({ ...e, Complaints: 'Complaints data could not be loaded.' }));

      if (assets.status === 'fulfilled') setAssetsData(assets.value);
      else setErrors(e => ({ ...e, Assets: 'Asset data could not be loaded. You may not have access to this report.' }));
    }).finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Reports</h1>
        <p className="text-sm text-slate-500 mt-0.5">Generate and export system reports</p>
      </div>

      <div className="flex gap-1 rounded-lg bg-slate-100 p-1 w-full overflow-x-auto sm:w-fit">
        {TABS.map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
              activeTab === tab
                ? 'bg-white shadow-sm text-slate-900'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {loading && <p className="text-sm text-slate-400">Loading report data…</p>}

      {!loading && (
        <Card>
          <CardContent className="pt-6">
            {activeTab === 'Procurement' && (
              errors.Procurement
                ? <TabError message={errors.Procurement} />
                : requisitionData && <ProcurementTab byDepartment={requisitionData.byDepartment} byStatus={requisitionData.byStatus} />
            )}
            {activeTab === 'Project Progress' && (
              errors['Project Progress']
                ? <TabError message={errors['Project Progress']} />
                : projectsData && <ProjectProgressTab projects={projectsData.projects} today={today} />
            )}
            {activeTab === 'Complaints' && (
              errors.Complaints
                ? <TabError message={errors.Complaints} />
                : complaintsData && <ComplaintsTab byDepartment={complaintsData.byDepartment} byStatus={complaintsData.byStatus} byPriority={complaintsData.byPriority} />
            )}
            {activeTab === 'Financial' && (
              errors.Financial
                ? <TabError message={errors.Financial} />
                : paymentsData && <FinancialTab byProject={paymentsData.byProject} />
            )}
            {activeTab === 'Assets' && (
              errors.Assets
                ? <TabError message={errors.Assets} />
                : assetsData && <AssetsTab assets={assetsData.assets} />
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
