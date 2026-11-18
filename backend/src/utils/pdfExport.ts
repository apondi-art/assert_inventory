import { Response } from 'express';
import PDFDocument from 'pdfkit';

export interface PDFColumn {
  header: string;
  key: string;
  width?: number;
}

export interface PDFExportOptions {
  title?: string;
  columns: PDFColumn[];
  data: Record<string, any>[];
  filename?: string;
  orientation?: 'portrait' | 'landscape';
}

export const PDFExportUtility = {
  async exportToBuffer(options: PDFExportOptions): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: 'A4',
          layout: options.orientation || 'portrait',
          margin: 50,
        });

        const chunks: Buffer[] = [];
        doc.on('data', (chunk: Buffer) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        const NAVY = '#0f172a';
        const SKY_BLUE = '#0ea5e9';
        const ALT_ROW = '#f8fafc';
        const MARGIN = 40;
        const genDate = new Date().toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' });
        const pageWidth = doc.page.width - MARGIN * 2;

        // ── Page header helper ─────────────────────────────────────────────
        const drawPageHeader = () => {
          // Navy bar
          doc.rect(0, 0, doc.page.width, 48).fill(NAVY);
          // KatIMS logotype
          doc.fillColor('#ffffff').fontSize(16).font('Helvetica-Bold')
            .text('KatIMS', MARGIN, 14, { continued: true })
            .fillColor(SKY_BLUE).font('Helvetica').fontSize(10)
            .text('  Katito Municipality', { continued: false });
          // Report title (right side)
          if (options.title) {
            doc.fillColor('#ffffff').fontSize(11).font('Helvetica-Bold')
              .text(options.title, MARGIN, 14, { align: 'right', width: pageWidth });
          }
          // Sky-blue accent line
          doc.rect(0, 48, doc.page.width, 3).fill(SKY_BLUE);
          // Generated date
          doc.fillColor('#64748b').fontSize(8).font('Helvetica')
            .text(`Generated: ${genDate}`, MARGIN, 56, { align: 'right', width: pageWidth });
          doc.moveDown(0.5);
        };

        drawPageHeader();

        // Separator line under meta info
        doc.y += 8;

        // ── Column widths ──────────────────────────────────────────────────
        const totalConfiguredWidth = options.columns.reduce((sum, col) => sum + (col.width || 80), 0);
        const scaleFactor = pageWidth / totalConfiguredWidth;
        const colWidths = options.columns.map(col => (col.width || 80) * scaleFactor);

        // ── Table header row ───────────────────────────────────────────────
        const headerRowHeight = 20;
        const headerY = doc.y;
        doc.rect(MARGIN, headerY, pageWidth, headerRowHeight).fill(SKY_BLUE);

        doc.fillColor('#ffffff').fontSize(8).font('Helvetica-Bold');
        let xPos = MARGIN + 2;
        options.columns.forEach((col, i) => {
          doc.text(col.header.toUpperCase(), xPos, headerY + 5, {
            width: colWidths[i] - 4,
            align: 'left',
          });
          xPos += colWidths[i];
        });

        // ── Data rows ──────────────────────────────────────────────────────
        let rowY = headerY + headerRowHeight;
        const lineHeight = 12;

        options.data.forEach((row, rowIndex) => {
          let maxLines = 1;
          options.columns.forEach((col, i) => {
            let value = row[col.key];
            if (value === null || value === undefined) value = '';
            if (typeof value === 'object') value = JSON.stringify(value);
            const lines = doc.heightOfString(String(value), { width: colWidths[i] - 4 });
            maxLines = Math.max(maxLines, Math.ceil(lines / lineHeight));
          });

          const rowHeight = maxLines * lineHeight + 6;

          if (rowY + rowHeight > doc.page.height - 50) {
            doc.addPage();
            drawPageHeader();
            // Redraw header row
            const newHY = doc.y + 8;
            doc.rect(MARGIN, newHY, pageWidth, headerRowHeight).fill(SKY_BLUE);
            doc.fillColor('#ffffff').fontSize(8).font('Helvetica-Bold');
            let hxPos = MARGIN + 2;
            options.columns.forEach((col, i) => {
              doc.text(col.header.toUpperCase(), hxPos, newHY + 5, { width: colWidths[i] - 4, align: 'left' });
              hxPos += colWidths[i];
            });
            rowY = newHY + headerRowHeight;
          }

          // Alternating row background
          const rowBg = rowIndex % 2 === 0 ? '#ffffff' : ALT_ROW;
          doc.rect(MARGIN, rowY, pageWidth, rowHeight).fill(rowBg);

          doc.fillColor('#1e293b').fontSize(8).font('Helvetica');
          xPos = MARGIN + 2;
          options.columns.forEach((col, i) => {
            let value = row[col.key];
            if (value === null || value === undefined) value = '';
            if (typeof value === 'object') value = JSON.stringify(value);
            doc.text(String(value), xPos, rowY + 3, {
              width: colWidths[i] - 4,
              align: 'left',
              lineBreak: true,
            });
            xPos += colWidths[i];
          });

          rowY += rowHeight;
          doc.y = rowY;
        });

        // ── Footer on each page ────────────────────────────────────────────
        const totalPages = doc.bufferedPageRange().count;
        for (let i = 0; i < totalPages; i++) {
          doc.switchToPage(i);
          const footerY = doc.page.height - 28;
          doc.moveTo(MARGIN, footerY - 4).lineTo(doc.page.width - MARGIN, footerY - 4)
            .strokeColor('#e2e8f0').lineWidth(0.5).stroke();
          doc.fillColor('#94a3b8').fontSize(7).font('Helvetica')
            .text(
              `Page ${i + 1} of ${totalPages}  |  Katito Municipality  |  ${genDate}`,
              MARGIN, footerY,
              { align: 'center', width: pageWidth }
            );
        }

        doc.end();
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  },

  async exportToResponse(
    res: Response,
    options: PDFExportOptions
  ): Promise<void> {
    const buffer = await this.exportToBuffer(options);
    
    const filename = options.filename || `${options.title || 'export'}_${Date.now()}.pdf`;
    
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
    res.send(buffer);
  },

  async exportRequisitions(data: Record<string, any>[], filename?: string): Promise<Buffer> {
    return this.exportToBuffer({
      title: 'Requisitions Report',
      orientation: 'landscape',
      columns: [
        { header: 'Number', key: 'requisition_number', width: 60 },
        { header: 'Department', key: 'department_name', width: 50 },
        { header: 'Description', key: 'item_description', width: 100 },
        { header: 'Qty', key: 'quantity', width: 30 },
        { header: 'Budget', key: 'estimated_budget', width: 50 },
        { header: 'Status', key: 'status', width: 40 },
        { header: 'Requested By', key: 'requested_by_name', width: 50 },
        { header: 'Date', key: 'created_at', width: 50 },
      ],
      data,
      filename,
    });
  },

  async exportProjects(data: Record<string, any>[], filename?: string): Promise<Buffer> {
    return this.exportToBuffer({
      title: 'Projects Report',
      orientation: 'landscape',
      columns: [
        { header: 'Project Number', key: 'project_number', width: 50 },
        { header: 'Title', key: 'title', width: 80 },
        { header: 'Department', key: 'department_name', width: 50 },
        { header: 'Manager', key: 'project_manager_name', width: 50 },
        { header: 'Status', key: 'status', width: 40 },
        { header: 'Progress', key: 'progress_percent', width: 30 },
        { header: 'Budget', key: 'budget', width: 50 },
        { header: 'Start Date', key: 'start_date', width: 40 },
        { header: 'End Date', key: 'end_date', width: 40 },
      ],
      data,
      filename,
    });
  },

  async exportAssets(data: Record<string, any>[], filename?: string): Promise<Buffer> {
    return this.exportToBuffer({
      title: 'Assets Report',
      orientation: 'landscape',
      columns: [
        { header: 'Asset Number', key: 'asset_number', width: 50 },
        { header: 'Name', key: 'name', width: 70 },
        { header: 'Category', key: 'category', width: 50 },
        { header: 'Department', key: 'department_name', width: 50 },
        { header: 'Condition', key: 'condition', width: 40 },
        { header: 'Status', key: 'status', width: 40 },
        { header: 'Verification', key: 'verification_status', width: 50 },
        { header: 'Created By', key: 'created_by_name', width: 50 },
      ],
      data,
      filename,
    });
  },

  async exportComplaints(data: Record<string, any>[], filename?: string): Promise<Buffer> {
    return this.exportToBuffer({
      title: 'Complaints Report',
      orientation: 'landscape',
      columns: [
        { header: 'Number', key: 'complaint_number', width: 80 },
        { header: 'Description', key: 'description', width: 200 },
        { header: 'Category', key: 'category_name', width: 70 },
        { header: 'Department', key: 'department_name', width: 70 },
        { header: 'Priority', key: 'priority', width: 50 },
        { header: 'Status', key: 'status', width: 50 },
        { header: 'Assigned To', key: 'assigned_to_officer_name', width: 70 },
        { header: 'Created', key: 'created_at', width: 70 },
      ],
      data,
      filename,
    });
  },
};

export default PDFExportUtility;
