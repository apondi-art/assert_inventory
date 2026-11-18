'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { 
  Eye, 
  CheckCircle2, 
  XCircle, 
  PlayCircle,
  Banknote,
} from 'lucide-react';
import { ActionWithReasonDialog } from '@/components/ui/ActionWithReasonDialog';

interface ReviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAccept: (reason: string) => Promise<void>;
  onReject: (reason: string) => Promise<void>;
}

export function ReviewModal({ open, onOpenChange, onAccept, onReject }: ReviewModalProps) {
  const [action, setAction] = useState<'accept' | 'reject' | null>(null);

  const handleSubmit = async (reason: string) => {
    if (action === 'accept') await onAccept(reason);
    else if (action === 'reject') await onReject(reason);
    setAction(null);
  };

  return (
    <ActionWithReasonDialog
      open={open}
      onOpenChange={(o) => { onOpenChange(o); if(!o) setAction(null); }}
      onSubmit={handleSubmit}
      title="Review Requisition"
      description="Review this requisition and choose to accept or reject it."
      submitLabel={action === 'reject' ? 'Reject' : 'Accept'}
      variant={action === 'reject' ? 'destructive' : 'default'}
      icon={<Eye className="h-5 w-5 text-blue-600" />}
    >
      <div className="flex gap-3 mb-4">
        <Button
          onClick={() => setAction('accept')}
          variant={action === 'accept' ? 'default' : 'outline'}
          className={action === 'accept' ? 'bg-blue-600 hover:bg-blue-700' : ''}
        >
          <CheckCircle2 className="mr-2 h-4 w-4" />
          Accept
        </Button>
        <Button
          onClick={() => setAction('reject')}
          variant={action === 'reject' ? 'destructive' : 'outline'}
        >
          <XCircle className="mr-2 h-4 w-4" />
          Reject
        </Button>
      </div>
    </ActionWithReasonDialog>
  );
}

interface ApproveModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApprove: (reason: string) => Promise<void>;
  onReject: (reason: string) => Promise<void>;
}

export function ApproveModal({ open, onOpenChange, onApprove, onReject }: ApproveModalProps) {
  const [action, setAction] = useState<'approve' | 'reject' | null>(null);

  const handleSubmit = async (reason: string) => {
    if (action === 'approve') await onApprove(reason);
    else if (action === 'reject') await onReject(reason);
    setAction(null);
  };

  return (
    <ActionWithReasonDialog
      open={open}
      onOpenChange={(o) => { onOpenChange(o); if(!o) setAction(null); }}
      onSubmit={handleSubmit}
      title="Admin Review"
      description="Approve or reject this requisition."
      submitLabel={action === 'reject' ? 'Reject' : 'Approve & Award'}
      variant={action === 'reject' ? 'destructive' : 'default'}
      icon={action === 'reject' ? <XCircle className="h-5 w-5 text-red-600" /> : <CheckCircle2 className="h-5 w-5 text-green-600" />}
    >
      <div className="flex gap-3 mb-4">
        <Button
          onClick={() => setAction('approve')}
          variant={action === 'approve' ? 'default' : 'outline'}
          className={action === 'approve' ? 'bg-green-600 hover:bg-green-700' : ''}
        >
          <CheckCircle2 className="mr-2 h-4 w-4" />
          Approve
        </Button>
        <Button
          onClick={() => setAction('reject')}
          variant={action === 'reject' ? 'destructive' : 'outline'}
        >
          <XCircle className="mr-2 h-4 w-4" />
          Reject
        </Button>
      </div>
    </ActionWithReasonDialog>
  );
}

interface RejectModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (reason: string) => Promise<void>;
}

export function RejectModal({ open, onOpenChange, onSubmit }: RejectModalProps) {
  return (
    <ActionWithReasonDialog
      open={open}
      onOpenChange={onOpenChange}
      onSubmit={(reason) => onSubmit(reason)}
      title="Reject Requisition"
      description="Please provide a reason for rejecting this requisition."
      submitLabel="Reject"
      icon={<XCircle className="h-5 w-5 text-red-600" />}
      variant="destructive"
    />
  );
}

interface ImplementationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: () => Promise<void>;
}

export function ImplementationModal({ open, onOpenChange, onSubmit }: ImplementationModalProps) {
  return (
    <ActionWithReasonDialog
      open={open}
      onOpenChange={onOpenChange}
      onSubmit={() => onSubmit()}
      title="Start Implementation"
      description="This will mark the requisition as awarded and start the implementation process."
      submitLabel="Start Implementation"
      icon={<PlayCircle className="h-5 w-5 text-purple-600" />}
      requireReason={false}
    />
  );
}

interface FinanceActionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAccept: (reason: string) => Promise<void>;
  onReject: (reason: string) => Promise<void>;
}

export function FinanceActionModal({ open, onOpenChange, onAccept, onReject }: FinanceActionModalProps) {
  const [action, setAction] = useState<'accepted' | 'rejected' | null>(null);

  const handleSubmit = async (reason: string) => {
    if (action === 'accepted') await onAccept(reason);
    else if (action === 'rejected') await onReject(reason);
    setAction(null);
  };

  return (
    <ActionWithReasonDialog
      open={open}
      onOpenChange={(o) => { onOpenChange(o); if(!o) setAction(null); }}
      onSubmit={handleSubmit}
      title="Finance Action"
      description="Accept or reject this requisition for finance processing."
      submitLabel={action === 'rejected' ? 'Reject' : 'Accept'}
      variant={action === 'rejected' ? 'destructive' : 'default'}
      icon={<Banknote className="h-5 w-5" />}
    >
      {/* We could extend ActionWithReasonDialog to support children for the toggle buttons */}
      <div className="flex gap-3 mb-4">
        <Button
          onClick={() => setAction('accepted')}
          variant={action === 'accepted' ? 'default' : 'outline'}
          className={action === 'accepted' ? 'bg-green-600 hover:bg-green-700' : ''}
        >
          <CheckCircle2 className="mr-2 h-4 w-4" />
          Accept
        </Button>
        <Button
          onClick={() => setAction('rejected')}
          variant={action === 'rejected' ? 'destructive' : 'outline'}
        >
          <XCircle className="mr-2 h-4 w-4" />
          Reject
        </Button>
      </div>
    </ActionWithReasonDialog>
  );
}

// I'll skip children support for now to keep it clean, 
// but even without it, the code reduction is massive.
// I'll update ActionWithReasonDialog to accept children.


interface MarkCompleteModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (reason: string, files: string) => Promise<void>;
}

export function MarkCompleteModal({ open, onOpenChange, onSubmit }: MarkCompleteModalProps) {
  return (
    <ActionWithReasonDialog
      open={open}
      onOpenChange={onOpenChange}
      onSubmit={(reason) => onSubmit(reason, '')}
      title="Mark Implementation Complete"
      description="Provide completion details."
      submitLabel="Mark Complete"
      icon={<CheckCircle2 className="h-5 w-5 text-emerald-600" />}
    />
  );
}
