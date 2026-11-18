import React, { useState, useEffect } from 'react';
import { Asset, AssetTransactionType, Department } from '../../lib/types';
import { assetApi } from '../../lib/api/asset.api';
import { departmentApi } from '../../lib/api/department.api';
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogDescription 
} from '../ui/Dialog';
import { Label } from '../ui/Label';
import { Button } from '../ui/Button';
import { FileUploadField } from '../ui/FileUploadField';
import { Loader2 } from 'lucide-react';

interface TransactionRequestFormProps {
  asset: Asset;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const TransactionRequestForm: React.FC<TransactionRequestFormProps> = ({
  asset,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [type, setType] = useState<AssetTransactionType>('transfer');
  const [toDeptId, setToDeptId] = useState('');
  const [reason, setReason] = useState('');
  const [memoFiles, setMemoFiles] = useState<File[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && type === 'transfer') {
      departmentApi.list().then(res => {
        if (res.departments) {
          setDepartments(res.departments.filter((d: Department) => d.id !== asset.dept_id));
        }
      });
    }
  }, [isOpen, type, asset.dept_id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      if (!reason.trim()) throw new Error('Justification memo (reason) is required');
      if (type === 'transfer' && !toDeptId) throw new Error('Target department is required for transfers');
      
      await assetApi.initiateTransaction(asset.id, {
        type,
        to_dept_id: type === 'transfer' ? toDeptId : undefined,
        reason,
        memo_file: memoFiles.length > 0 ? memoFiles[0] : undefined,
      });

      onSuccess();
      onClose();
    } catch (err: unknown) {
      let message = 'Failed to initiate transaction';
      if (err && typeof err === 'object' && 'response' in err) {
        const response = (err as { response: { data?: { error?: string } } }).response;
        message = response.data?.error || message;
      } else if (err instanceof Error) {
        message = err.message;
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    if (loading) return;
    setReason('');
    setMemoFiles([]);
    setError(null);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Initiate Asset Transaction</DialogTitle>
          <DialogDescription>
            Movement or disposal request for <strong>{asset.name}</strong> ({asset.asset_number})
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
          <div>
            <Label>Transaction Type</Label>
            <select
              className="w-full h-10 px-3 py-2 border rounded-md bg-background text-sm focus:outline-none focus:ring-2 focus:ring-main/50"
              value={type}
              onChange={(e) => setType(e.target.value as AssetTransactionType)}
            >
              <option value="transfer">Inter-Department Transfer</option>
              <option value="disposal">Disposal</option>
              <option value="lease">Lease / Temporary Use</option>
              <option value="retirement">Retirement</option>
            </select>
          </div>

          {type === 'transfer' && (
            <div>
              <Label>Target Department</Label>
              <select
                className="w-full h-10 px-3 py-2 border rounded-md bg-background text-sm focus:outline-none focus:ring-2 focus:ring-main/50"
                value={toDeptId}
                onChange={(e) => setToDeptId(e.target.value)}
                required
              >
                <option value="">Select Department...</option>
                {departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <Label>Justification Memo (Reason)</Label>
            <textarea
              className="w-full border rounded-md p-3 text-sm min-h-[100px] focus:outline-none focus:ring-2 focus:ring-main/50"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this transaction is necessary..."
              required
            />
          </div>

          <div>
            <FileUploadField
              label="Supporting Document (Optional)"
              files={memoFiles}
              onChange={setMemoFiles}
              multiple={false}
              maxFiles={1}
              accept=".pdf,.doc,.docx,.jpg,.png"
            />
            <p className="text-[10px] text-muted-foreground mt-1 px-1 italic">
              Upload signed memo or justification document (PDF/Image)
            </p>
          </div>

          {error && (
            <div className="p-3 text-xs text-red-600 bg-red-50 border border-red-100 rounded-md">
              {error}
            </div>
          )}

          <div className="flex justify-end space-x-2 pt-4 border-t">
            <Button type="button" variant="outline" onClick={handleClose} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Processing...
                </>
              ) : (
                'Submit Request'
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
