'use client';

import { useRef } from 'react';
import { Upload, X, FileText } from 'lucide-react';

interface FileUploadFieldProps {
  files: File[];
  onChange: (files: File[]) => void;
  label?: string;
  accept?: string;
  multiple?: boolean;
  maxFiles?: number;
}

export function FileUploadField({
  files,
  onChange,
  label = 'Attachments',
  accept,
  multiple = true,
  maxFiles = 5,
}: FileUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length === 0) return;
    const combined = [...files, ...selected].slice(0, maxFiles);
    onChange(combined);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleRemove = (index: number) => {
    onChange(files.filter((_, i) => i !== index));
  };

  return (
    <div>
      <label className="text-sm font-medium mb-1.5 block">{label}</label>
      <label className="cursor-pointer">
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept={accept}
          multiple={multiple}
          onChange={handleSelect}
        />
        <span className="inline-flex items-center gap-1 text-sm text-main hover:underline cursor-pointer">
          <Upload className="h-4 w-4" />
          Upload
        </span>
      </label>
      {files.length > 0 && (
        <div className="mt-2 space-y-1">
          {files.map((file, i) => (
            <div key={i} className="flex items-center gap-2 p-2 bg-background rounded border">
              <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
              <span className="flex-1 text-sm truncate">{file.name}</span>
              <button
                type="button"
                onClick={() => handleRemove(i)}
                className="text-red-600 hover:text-red-700"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
