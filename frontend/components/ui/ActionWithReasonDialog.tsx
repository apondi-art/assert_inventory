'use client';

import { useState } from 'react';
import { Button } from './Button';
import { FileUploadField } from './FileUploadField';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from './Dialog';
import { AlertCircle, Loader2 } from 'lucide-react';

interface ActionWithReasonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  submitLabel: string;
  icon?: React.ReactNode;
  variant?: 'default' | 'destructive' | 'outline';
  requireReason?: boolean;
  requireFiles?: boolean;
  allowFiles?: boolean;
  onSubmit: (reason: string, files: File[]) => Promise<void>;
  children?: React.ReactNode;
}

export function ActionWithReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  icon,
  variant = 'default',
  requireReason = true,
  requireFiles = false,
  allowFiles = false,
  onSubmit,
  children,
}: ActionWithReasonDialogProps) {
  const [reason, setReason] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClose = () => {
    if (submitting) return;
    setReason('');
    setFiles([]);
    setError(null);
    onOpenChange(false);
  };

  const handleConfirm = async () => {
    if (requireReason && !reason.trim()) {
      setError('Please provide a reason.');
      return;
    }
    if (requireFiles && files.length === 0) {
      setError('At least one supporting document is required.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(reason.trim(), files);
      handleClose();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Action failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {icon}
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 mt-4">
          {children}

          {error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 text-red-600 text-sm border border-red-100">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          <div>
            <label className="text-sm font-medium mb-1.5 block">
              Reason {requireReason && <span className="text-red-500">*</span>}
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter your notes or reason here..."
              rows={3}
              className="flex min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          {allowFiles && (
            <FileUploadField
              files={files}
              onChange={setFiles}
              label={requireFiles ? "Supporting Documents *" : "Supporting Documents (optional)"}
            />
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3 pt-2">
            <Button variant="outline" onClick={handleClose} disabled={submitting} className="w-full sm:w-auto">
              Cancel
            </Button>
            <Button
              variant={variant}
              onClick={handleConfirm}
              disabled={submitting}
              className="w-full sm:w-auto whitespace-nowrap"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Processing...
                </>
              ) : (
                submitLabel
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
