'use client';

import { Download, FileText, Trash2 } from 'lucide-react';
import { Button } from './Button';

interface SecureFileButtonProps {
  url: string;
  filename: string;
  label?: string;
  className?: string;
  size?: 'sm' | 'default' | 'lg' | 'icon';
}

export function SecureFileButton({
  url,
  filename,
  label,
  className,
  size = 'sm',
}: SecureFileButtonProps) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={`Download ${filename}`}
      className={`inline-flex items-center justify-center font-medium rounded-lg transition-all duration-150 text-slate-600 hover:bg-slate-100 hover:text-slate-900 ${size === 'icon' ? 'h-9 w-9' : size === 'lg' ? 'h-11 px-6 text-sm' : 'h-8 px-3 text-xs'} ${className || ''}`}
    >
      {size === 'icon' ? <Download className="h-4 w-4" /> : (
        <>
          <Download className="h-4 w-4 mr-2" />
          {label || filename}
        </>
      )}
    </a>
  );
}

export function FileDisplayRow({
  filename,
  type,
  uploader,
  date,
  downloadUrl,
  onDelete,
  canDelete = false,
}: {
  filename: string;
  type?: string;
  uploader?: string;
  date?: string;
  downloadUrl: string;
  onDelete?: () => void;
  canDelete?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 p-3 border rounded-lg hover:bg-muted/50 transition-colors group/file min-w-0">
      <div className="h-10 w-10 rounded-lg bg-slate-50 flex items-center justify-center shrink-0">
        <FileText className="h-5 w-5 text-slate-400" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-slate-900 truncate">{filename}</p>
        <p className="text-xs text-slate-500 mt-0.5 truncate">
          {type && <span className="font-medium text-slate-600 uppercase tracking-wider text-[10px] mr-2">{type}</span>}
          {uploader && <span>by {uploader}</span>}
          {date && <span> · {date}</span>}
        </p>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <SecureFileButton url={downloadUrl} filename={filename} size="icon" />
        {canDelete && onDelete && (
          <Button
            size="icon"
            variant="ghost"
            onClick={onDelete}
            className="text-red-500 hover:text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
