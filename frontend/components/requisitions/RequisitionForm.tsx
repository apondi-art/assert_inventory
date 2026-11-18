'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AxiosError } from 'axios';
import { Department, Requisition } from '@/lib/types';
import { requisitionApi } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { 
  FileText, 
  Package, 
  Hash, 
  Banknote, 
  AlignLeft, 
  Building2,
  Save,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

const requisitionSchema = z.object({
  department_id: z.string().uuid('Please select a department'),
  item_description: z.string().min(1, 'Item description is required'),
  quantity: z.string().min(1, 'Quantity is required'),
  unit: z.string().min(1, 'Unit is required'),
  estimated_budget: z.string().min(1, 'Budget is required'),
  justification: z.string().min(10, 'Justification must be at least 10 characters'),
});

type RequisitionFormData = z.infer<typeof requisitionSchema>;

interface RequisitionFormProps {
  departments: Department[];
  onSuccess?: () => void;
  onCancel?: () => void;
  initialData?: Requisition;
}

const UNITS = [
  'pieces',
  'meters',
  'liters',
  'kg',
  'boxes',
  'reams',
  'pairs',
  'sets',
  'units',
  'rolls',
  'gallons',
  'bags',
  'other',
];

export function RequisitionForm({ departments, onSuccess, onCancel, initialData }: RequisitionFormProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const isEdit = !!initialData;

  // Check if this is a rejected requisition (allows full edit)
  const isRejected = initialData?.status === 'rejected';

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RequisitionFormData>({
    resolver: zodResolver(requisitionSchema),
    defaultValues: initialData ? {
      department_id: initialData.department_id,
      item_description: initialData.item_description,
      quantity: initialData.quantity.toString(),
      unit: initialData.unit,
      estimated_budget: initialData.estimated_budget.toString(),
      justification: initialData.justification,
    } : undefined,
  });

  const onSubmit = async (data: RequisitionFormData) => {
    setIsSubmitting(true);
    setError(null);
    setSuccess(false);

    try {
      if (isRejected && initialData) {
        // When rejected, requisition returns to 'rejected' - initiator can edit ALL fields
        const updateData = {
          department_id: data.department_id,
          item_description: data.item_description,
          quantity: parseInt(data.quantity, 10),
          unit: data.unit,
          estimated_budget: parseFloat(data.estimated_budget),
          justification: data.justification,
          edit_reason: 'Resubmission after rejection corrections',
        };
        
        console.log('Rejection - full edit allowed:', updateData);
        await requisitionApi.update(initialData.id, updateData);
      } else if (isEdit && initialData) {
        // Normal edit - send all fields
        const updateData = {
          department_id: data.department_id,
          item_description: data.item_description,
          quantity: parseInt(data.quantity, 10),
          unit: data.unit,
          estimated_budget: parseFloat(data.estimated_budget),
          justification: data.justification,
        };
        await requisitionApi.update(initialData.id, updateData);
      } else {
        // Create new
        const createData = {
          department_id: data.department_id,
          item_description: data.item_description,
          quantity: parseInt(data.quantity, 10),
          unit: data.unit,
          estimated_budget: parseFloat(data.estimated_budget),
          justification: data.justification,
        };
        await requisitionApi.create(createData);
      }
      
      setSuccess(true);
      if (onSuccess) {
        onSuccess();
      }
    } catch (err) {
      const axiosError = err as AxiosError<{ error?: string }>;
      setError(axiosError.response?.data?.error || `Failed to ${isEdit ? 'update' : 'create'} requisition`);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="flex flex-col items-center justify-center py-12 space-y-4">
        <div className="rounded-full bg-green-100 p-4">
          <CheckCircle2 className="h-12 w-12 text-green-600" />
        </div>
        <h3 className="text-xl font-semibold">Requisition {isEdit ? 'Updated' : 'Created'}!</h3>
        <p className="text-muted-foreground text-center">
          Your requisition has been {isEdit ? 'updated' : 'submitted'} successfully.
        </p>
        <Button onClick={onCancel} variant="outline">
          Close
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {error && (
        <div className="flex items-center gap-2 p-3 rounded-md bg-red-50 border border-red-200 text-red-700">
          <AlertCircle className="h-5 w-5 flex-shrink-0" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {isRejected && (
        <div className="flex items-start gap-2 p-3 rounded-md bg-red-50 border border-red-200 text-red-700">
          <AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-sm">Requisition Rejected</p>
            <p className="text-sm mt-1">This requisition was rejected. You can now edit <strong>all fields</strong> and resubmit.</p>
            {initialData?.rejection_reason && (
              <p className="text-sm mt-2 italic">&ldquo;{initialData.rejection_reason}&rdquo;</p>
            )}
            {initialData?.finance_reason && !initialData?.rejection_reason && (
              <p className="text-sm mt-2 italic">&ldquo;{initialData.finance_reason}&rdquo;</p>
            )}
          </div>
        </div>
      )}

      <div className="space-y-4">
        <div>
          <label className="flex items-center gap-2 text-sm font-medium mb-2">
            <Building2 className="h-4 w-4" />
            Department
          </label>
          <select
            {...register('department_id')}
            className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main focus-visible:ring-offset-2"
          >
            <option value="">Select a department</option>
            {departments.map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.name}
              </option>
            ))}
          </select>
          {errors.department_id && (
            <p className="mt-1 text-sm text-red-500">{errors.department_id.message}</p>
          )}
        </div>

        <div>
          <label className="flex items-center gap-2 text-sm font-medium mb-2">
            <FileText className="h-4 w-4" />
            Item Description
          </label>
          <textarea
            {...register('item_description')}
            rows={3}
            placeholder="Describe the item(s) you are requesting..."
            className="flex w-full rounded-md border border-border bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main focus-visible:ring-offset-2"
          />
          {errors.item_description && (
            <p className="mt-1 text-sm text-red-500">{errors.item_description.message}</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="flex items-center gap-2 text-sm font-medium mb-2">
              <Hash className="h-4 w-4" />
              Quantity
            </label>
            <Input
              type="number"
              min="1"
              placeholder="0"
              {...register('quantity')}
            />
            {errors.quantity && (
              <p className="mt-1 text-sm text-red-500">{errors.quantity.message}</p>
            )}
          </div>

          <div>
            <label className="flex items-center gap-2 text-sm font-medium mb-2">
              <Package className="h-4 w-4" />
              Unit
            </label>
            <select
              {...register('unit')}
              className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main focus-visible:ring-offset-2"
            >
              <option value="">Select unit</option>
              {UNITS.map((unit) => (
                <option key={unit} value={unit} className="capitalize">
                  {unit}
                </option>
              ))}
            </select>
            {errors.unit && (
              <p className="mt-1 text-sm text-red-500">{errors.unit.message}</p>
            )}
          </div>
        </div>

        <div>
          <label className="flex items-center gap-2 text-sm font-medium mb-2">
            <Banknote className="h-4 w-4" />
            Estimated Budget
          </label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">Ksh</span>
            <Input
              type="number"
              step="0.01"
              min="0"
              placeholder="0.00"
              className="pl-8"
              {...register('estimated_budget')}
            />
          </div>
          {errors.estimated_budget && (
            <p className="mt-1 text-sm text-red-500">{errors.estimated_budget.message}</p>
          )}
        </div>

        <div>
          <label className="flex items-center gap-2 text-sm font-medium mb-2">
            <AlignLeft className="h-4 w-4" />
            Justification
          </label>
          <textarea
            {...register('justification')}
            rows={4}
            placeholder="Explain why this requisition is necessary..."
            className="flex w-full rounded-md border border-border bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          />
          {errors.justification && (
            <p className="mt-1 text-sm text-red-500">{errors.justification.message}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 pt-4 border-t border-border">
        <Button type="submit" disabled={isSubmitting} className="flex-1">
          {isSubmitting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {isRejected ? 'Submitting Corrections...' : 'Submitting...'}
            </>
          ) : (
            <>
              <Save className="mr-2 h-4 w-4" />
              {isRejected ? 'Submit Corrections' : (isEdit ? 'Update Requisition' : 'Submit Requisition')}
            </>
          )}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            <X className="mr-2 h-4 w-4" />
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
