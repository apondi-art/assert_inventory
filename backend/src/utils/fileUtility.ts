import path from 'path';
import fs from 'fs';
import { Response } from 'express';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type FileFormat = 'original' | 'pdf' | 'txt' | 'csv' | 'xlsx';

export type EntityType = 'projects' | 'assets' | 'complaints' | 'payments';

export interface FileOptions {
  entityType: EntityType;
  entityId: string;
  filename: string;
  subfolder?: 'milestones' | 'documents';
}

export interface ViewOptions extends FileOptions {
  asDownload?: boolean;
}

const CONTENT_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.csv': 'text/csv',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.zip': 'application/zip',
  '.json': 'application/json',
};

function getContentType(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  return CONTENT_TYPES[ext] || 'application/octet-stream';
}

function getFilePath(options: FileOptions): string {
  const basePath = path.join(__dirname, '../../uploads', options.entityType);
  const subPath = options.subfolder ? path.join(options.subfolder) : '';
  return path.join(basePath, options.entityId, subPath, options.filename);
}

export const FileUtility = {
  getFilePath,

  fileExists(filePath: string): boolean {
    return fs.existsSync(filePath);
  },

  async serveFile(res: Response, filePath: string, originalName: string, asDownload = false): Promise<void> {
    if (!fs.existsSync(filePath)) {
      const err: any = new Error('File not found');
      err.status = 404;
      throw err;
    }

    const contentType = getContentType(originalName);
    res.setHeader('Content-Type', contentType);

    if (asDownload) {
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(originalName)}"`);
    } else {
      res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(originalName)}"`);
    }

    const fileStream = fs.createReadStream(filePath);
    fileStream.pipe(res);
  },

  async downloadFile(res: Response, filePath: string, originalName: string): Promise<void> {
    return this.serveFile(res, filePath, originalName, true);
  },

  async viewFile(res: Response, filePath: string, originalName: string): Promise<void> {
    return this.serveFile(res, filePath, originalName, false);
  },

  isViewable(filename: string): boolean {
    const ext = path.extname(filename).toLowerCase();
    const viewableExtensions = ['.pdf', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.txt'];
    return viewableExtensions.includes(ext);
  },

  isDownloadable(_filename: string): boolean {
    return true;
  },

  getFileExtension(filename: string): string {
    return path.extname(filename).toLowerCase();
  },

  getMimeType(filename: string): string {
    return getContentType(filename);
  },

  async archiveFile(filePath: string): Promise<string> {
    const archivedDir = path.join(__dirname, '../../uploads/.archive');
    
    if (!fs.existsSync(archivedDir)) {
      fs.mkdirSync(archivedDir, { recursive: true });
    }

    const timestamp = Date.now();
    const basename = path.basename(filePath);
    const archivedPath = path.join(archivedDir, `${timestamp}-${basename}`);

    const dir = path.dirname(archivedPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    fs.renameSync(filePath, archivedPath);
    return archivedPath;
  },

  async deleteFile(filePath: string): Promise<void> {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  },

  getEntityBasePath(entityType: EntityType): string {
    return path.join(__dirname, '../../uploads', entityType);
  },

  ensureDirectory(dirPath: string): void {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  },
};

export default FileUtility;
