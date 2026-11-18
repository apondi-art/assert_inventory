'use client';

import { useState } from 'react';
import { projectApi } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { FileUploadField } from '@/components/ui/FileUploadField';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/Dialog';
import { Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';

interface CompletionDialogProps {
  projectId: string;
  projectTitle: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCompleted: () => void;
}

export function CompletionDialog({ projectId, projectTitle, open, onOpenChange, onCompleted }: CompletionDialogProps) {
  const [remarks, setRemarks] = useState('');
  const [attachments, setAttachments] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetForm = () => {
    setRemarks('');
    setAttachments([]);
    setError(null);
  };

  const handleComplete = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await projectApi.completeProject(projectId, remarks || undefined);
      for (const file of attachments) {
        await projectApi.uploadDocument(projectId, file, 'report');
      }
      resetForm();
      onCompleted();
      onOpenChange(false);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to submit completion request');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(val) => { onOpenChange(val); if (!val) resetForm(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Request Project Completion</DialogTitle>
          <DialogDescription>
            Submit a completion request for &quot;{projectTitle}&quot; for admin approval.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 mt-4">
          {error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 text-red-600 text-sm">
              <AlertCircle className="h-4 w-4" />{error}
            </div>
          )}
          <p className="text-sm text-muted-foreground">
            An admin will review and approve the completion. The project will be marked as completed once approved.
          </p>
          <div>
            <label className="text-sm font-medium mb-1.5 block">Completion Notes</label>
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Summarize what was accomplished (optional)..."
              rows={3}
              className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <FileUploadField files={attachments} onChange={setAttachments} label="Completion Documents" />
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => { onOpenChange(false); resetForm(); }}>Cancel</Button>
            <Button onClick={handleComplete} disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}
              Submit Request
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
