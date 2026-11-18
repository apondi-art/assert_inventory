import { Response } from 'express';
import ExcelJS from 'exceljs';

export interface ExportColumn {
  header: string;
  key: string;
  width?: number;
}

export interface ExportOptions {
  sheetName?: string;
  title?: string;
  columns: ExportColumn[];
  data: Record<string, any>[];
  filename?: string;
}

export const ExcelExportUtility = {
  async exportToBuffer(options: ExportOptions): Promise<Buffer> {
    const NAVY = 'FF0F172A';
    const SKY_BLUE = 'FF0EA5E9';
    const ALT_ROW = 'FFF8FAFC';
    const WHITE = 'FFFFFFFF';
    const genDate = new Date().toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' });
    const numCols = options.columns.length;
    const lastColLetter = numCols <= 26
      ? String.fromCharCode(64 + numCols)
      : 'Z'; // fallback for wide tables

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'KatIMS';
    workbook.created = new Date();
    const worksheet = workbook.addWorksheet(options.sheetName || 'Data');

    // Row 1: Merged title
    worksheet.mergeCells(`A1:${lastColLetter}1`);
    const titleCell = worksheet.getCell('A1');
    titleCell.value = options.title || options.sheetName || 'Report';
    titleCell.font = { size: 16, bold: true, color: { argb: WHITE } };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    worksheet.getRow(1).height = 32;

    // Row 2: Sub-header with date
    worksheet.mergeCells(`A2:${lastColLetter}2`);
    const subCell = worksheet.getCell('A2');
    subCell.value = `Katito Municipality  |  Generated: ${genDate}`;
    subCell.font = { size: 10, color: { argb: 'FF64748B' }, italic: true };
    subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    subCell.alignment = { horizontal: 'center', vertical: 'middle' };
    worksheet.getRow(2).height = 20;

    // Row 3: Column headers
    const headerRow = worksheet.addRow(options.columns.map(col => col.header));
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: WHITE }, size: 10 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SKY_BLUE } };
      cell.alignment = { horizontal: 'left', vertical: 'middle' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF7DD3FC' } },
        left: { style: 'thin', color: { argb: 'FF7DD3FC' } },
        bottom: { style: 'thin', color: { argb: 'FF7DD3FC' } },
        right: { style: 'thin', color: { argb: 'FF7DD3FC' } },
      };
    });
    headerRow.height = 22;

    // Data rows
    options.data.forEach((row, rowIndex) => {
      const dataRow = options.columns.map(col => {
        const value = row[col.key];
        if (value === null || value === undefined) return '';
        if (typeof value === 'object') return JSON.stringify(value);
        return value;
      });
      const excelRow = worksheet.addRow(dataRow);
      const rowBg = rowIndex % 2 === 0 ? WHITE : ALT_ROW;
      excelRow.eachCell({ includeEmpty: true }, (cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
        cell.border = {
          top: { style: 'hair', color: { argb: 'FFE2E8F0' } },
          left: { style: 'hair', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'hair', color: { argb: 'FFE2E8F0' } },
          right: { style: 'hair', color: { argb: 'FFE2E8F0' } },
        };
        cell.font = { size: 10, color: { argb: 'FF1E293B' } };
      });
    });

    // Column widths
    options.columns.forEach((col, index) => {
      const colLetter = String.fromCharCode(65 + index);
      worksheet.getColumn(colLetter).width = col.width || 15;
    });

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  },

  async exportToResponse(
    res: Response,
    options: ExportOptions
  ): Promise<void> {
    const buffer = await this.exportToBuffer(options);
    
    const filename = options.filename || `${options.sheetName || 'export'}_${Date.now()}.xlsx`;
    
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
    res.send(buffer);
  },

  async exportRequisitions(data: Record<string, any>[], filename?: string): Promise<Buffer> {
    return this.exportToBuffer({
      sheetName: 'Requisitions',
      title: 'Requisitions Report',
      columns: [
        { header: 'Requisition Number', key: 'requisition_number', width: 20 },
        { header: 'Department', key: 'department_name', width: 20 },
        { header: 'Item Description', key: 'item_description', width: 30 },
        { header: 'Quantity', key: 'quantity', width: 10 },
        { header: 'Unit', key: 'unit', width: 10 },
        { header: 'Estimated Budget', key: 'estimated_budget', width: 15 },
        { header: 'Status', key: 'status', width: 15 },
        { header: 'Requested By', key: 'requested_by_name', width: 20 },
        { header: 'Created At', key: 'created_at', width: 20 },
      ],
      data,
      filename,
    });
  },

  async exportProjects(data: Record<string, any>[], filename?: string): Promise<Buffer> {
    return this.exportToBuffer({
      sheetName: 'Projects',
      title: 'Projects Report',
      columns: [
        { header: 'Project Number', key: 'project_number', width: 18 },
        { header: 'Title', key: 'title', width: 30 },
        { header: 'Department', key: 'department_name', width: 20 },
        { header: 'Project Manager', key: 'project_manager_name', width: 20 },
        { header: 'Status', key: 'status', width: 15 },
        { header: 'Progress %', key: 'progress_percent', width: 12 },
        { header: 'Budget', key: 'budget', width: 15 },
        { header: 'Start Date', key: 'start_date', width: 15 },
        { header: 'End Date', key: 'end_date', width: 15 },
        { header: 'Created At', key: 'created_at', width: 20 },
      ],
      data,
      filename,
    });
  },

  async exportAssets(data: Record<string, any>[], filename?: string): Promise<Buffer> {
    return this.exportToBuffer({
      sheetName: 'Assets',
      title: 'Assets Report',
      columns: [
        { header: 'Asset Number', key: 'asset_number', width: 18 },
        { header: 'Name', key: 'name', width: 25 },
        { header: 'Category', key: 'category', width: 15 },
        { header: 'Department', key: 'department_name', width: 20 },
        { header: 'Condition', key: 'condition', width: 12 },
        { header: 'Status', key: 'status', width: 12 },
        { header: 'Verification', key: 'verification_status', width: 15 },
        { header: 'Created By', key: 'created_by_name', width: 20 },
        { header: 'Created At', key: 'created_at', width: 20 },
      ],
      data,
      filename,
    });
  },

  async exportComplaints(data: Record<string, any>[], filename?: string): Promise<Buffer> {
    return this.exportToBuffer({
      sheetName: 'Complaints',
      title: 'Complaints Report',
      columns: [
        { header: 'Complaint Number', key: 'complaint_number', width: 18 },
        { header: 'Description', key: 'description', width: 40 },
        { header: 'Category', key: 'category_name', width: 15 },
        { header: 'Department', key: 'department_name', width: 20 },
        { header: 'Priority', key: 'priority', width: 12 },
        { header: 'Status', key: 'status', width: 15 },
        { header: 'Assigned To', key: 'assigned_to_officer_name', width: 20 },
        { header: 'Created At', key: 'created_at', width: 20 },
        { header: 'Resolved At', key: 'resolved_at', width: 20 },
      ],
      data,
      filename,
    });
  },
};

export default ExcelExportUtility;
