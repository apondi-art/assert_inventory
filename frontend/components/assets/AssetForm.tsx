'use client';

import { useState, useEffect, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Asset, AssetCategory, AssetCondition, Department } from '@/lib/types';
import { assetApi, departmentApi } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/contexts/AuthContext';
import { Loader2, Paperclip, X, Plus } from 'lucide-react';

const baseSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  category: z.enum(['Land', 'Vehicle', 'Building', 'Equipment', 'Furniture', 'Other']),
  dept_id: z.string().uuid('Please select a department'),
  condition: z.enum(['good', 'fair', 'poor', 'condemned']).optional(),
  plate_number: z.string().optional(),
  acreage: z.string().optional(),
});

const assetSchema = baseSchema.superRefine((data, ctx) => {
  if (data.category === 'Vehicle' && !data.plate_number) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Plate number is required for vehicles', path: ['plate_number'] });
  }
  if (data.category === 'Land' && !data.acreage) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Acreage is required for land', path: ['acreage'] });
  }
});

type FormValues = z.infer<typeof assetSchema>;

interface QueuedDoc {
  file: File;
  type: string;
}

interface AssetFormProps {
  initialData?: Asset;
  onSuccess: () => void;
  onCancel: () => void;
}

const CATEGORIES: AssetCategory[] = ['Land', 'Vehicle', 'Building', 'Equipment', 'Furniture', 'Other'];
const CONDITIONS: { value: AssetCondition; label: string }[] = [
  { value: 'good', label: 'Good' },
  { value: 'fair', label: 'Fair' },
  { value: 'poor', label: 'Poor' },
  { value: 'condemned', label: 'Condemned' },
];
const DOC_TYPES = [
  { value: 'invoice_receipt', label: 'Invoice / Receipt' },
  { value: 'insurance', label: 'Insurance' },
  { value: 'inspection_report', label: 'Inspection Report' },
  { value: 'logbook', label: 'Logbook' },
  { value: 'title_deed', label: 'Title Deed' },
  { value: 'other', label: 'Other' },
];

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AssetForm({ initialData, onSuccess, onCancel }: AssetFormProps) {
  const { user, isAssetOfficer } = useAuth();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [deptName, setDeptName] = useState<string>('');
  const [titleDeedFile, setTitleDeedFile] = useState<File | null>(null);
  const [queuedDocs, setQueuedDocs] = useState<QueuedDoc[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const defaultDeptId = (isAssetOfficer && !initialData)
    ? ''
    : (initialData?.dept_id || user?.department_id || '');

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(assetSchema),
    defaultValues: {
      name: initialData?.name || '',
      category: initialData?.category || 'Equipment',
      dept_id: defaultDeptId,
      condition: initialData?.condition || 'good',
      plate_number: (initialData?.metadata?.plate_number as string) || '',
      acreage: (initialData?.metadata?.acreage as string)?.toString() || '',
    },
  });

  const selectedCategory = useWatch({ control, name: 'category' });

  useEffect(() => {
    departmentApi.list()
      .then(d => {
        setDepartments(d.departments);
        const id = initialData?.dept_id || user?.department_id || '';
        if (id) {
          const dept = d.departments.find((dep: Department) => dep.id === id);
          setDeptName(dept?.name || id);
        }
      })
      .catch(() => {
        const id = initialData?.dept_id || user?.department_id || '';
        if (id) setDeptName(id);
      });
  }, []);

  const handleFilesPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setQueuedDocs(prev => [
      ...prev,
      ...files.map(file => ({ file, type: 'other' })),
    ]);
    // reset input so same file can be re-added if removed
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeQueuedDoc = (index: number) => {
    setQueuedDocs(prev => prev.filter((_, i) => i !== index));
  };

  const updateQueuedDocType = (index: number, type: string) => {
    setQueuedDocs(prev => prev.map((d, i) => i === index ? { ...d, type } : d));
  };

  const onSubmit = async (data: FormValues) => {
    setSubmitting(true);
    setError('');
    setUploadProgress('');
    try {
      const metadata: Record<string, any> = {};
      if (data.category === 'Vehicle' && data.plate_number) {
        metadata.plate_number = data.plate_number;
      }
      if (data.category === 'Land' && data.acreage) {
        metadata.acreage = parseFloat(data.acreage);
      }

      if (initialData) {
        await assetApi.update(initialData.id, {
          name: data.name,
          category: data.category as AssetCategory,
          dept_id: data.dept_id,
          condition: data.condition as AssetCondition,
          metadata: Object.keys(metadata).length > 0 ? metadata : undefined,
        });
      } else {
        const result = await assetApi.create({
          name: data.name,
          category: data.category as AssetCategory,
          dept_id: data.dept_id,
          condition: data.condition as AssetCondition,
          metadata: Object.keys(metadata).length > 0 ? metadata : undefined,
        });

        const assetId = result.asset.id;
        const allDocs: QueuedDoc[] = [];

        // Title deed is a specific required doc for Land
        if (data.category === 'Land' && titleDeedFile) {
          allDocs.push({ file: titleDeedFile, type: 'title_deed' });
        }
        // General supporting docs
        allDocs.push(...queuedDocs);

        for (let i = 0; i < allDocs.length; i++) {
          const { file, type } = allDocs[i];
          setUploadProgress(`Uploading document ${i + 1} of ${allDocs.length}…`);
          await assetApi.uploadDocument(assetId, file, type, file.name);
        }
      }

      onSuccess();
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || 'Failed to save asset');
    } finally {
      setSubmitting(false);
      setUploadProgress('');
    }
  };

  const showDeptDropdown = isAssetOfficer && !initialData;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      {error && (
        <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-slate-700 mb-1">Asset Name *</label>
          <input
            {...register('name')}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-main/50"
            placeholder="e.g. Toyota Land Cruiser"
          />
          {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Category *</label>
          <select
            {...register('category')}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-main/50"
          >
            {CATEGORIES.map(cat => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
          {errors.category && <p className="mt-1 text-xs text-red-600">{errors.category.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Condition *</label>
          <select
            {...register('condition')}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-main/50"
          >
            {CONDITIONS.map(c => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Department *</label>
          {showDeptDropdown ? (
            <>
              <select
                {...register('dept_id')}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-main/50"
              >
                <option value="">Select department...</option>
                {departments.map(d => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
              {errors.dept_id && <p className="mt-1 text-xs text-red-600">{errors.dept_id.message}</p>}
            </>
          ) : (
            <>
              <input
                type="text"
                value={deptName || 'Loading...'}
                disabled
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 text-slate-700"
              />
              <input type="hidden" {...register('dept_id')} />
              {errors.dept_id && <p className="mt-1 text-xs text-red-600">{errors.dept_id.message}</p>}
            </>
          )}
        </div>

        {/* Vehicle-specific */}
        {selectedCategory === 'Vehicle' && (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Plate Number *</label>
            <input
              {...register('plate_number')}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-main/50"
              placeholder="e.g. KAA 123A"
            />
            {errors.plate_number && <p className="mt-1 text-xs text-red-600">{errors.plate_number.message}</p>}
          </div>
        )}

        {/* Land-specific */}
        {selectedCategory === 'Land' && (
          <>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Acreage *</label>
              <input
                {...register('acreage')}
                type="number"
                step="0.01"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-main/50"
                placeholder="e.g. 2.5"
              />
              {errors.acreage && <p className="mt-1 text-xs text-red-600">{errors.acreage.message}</p>}
            </div>

            {!initialData && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Title Deed (PDF) *</label>
                <input
                  type="file"
                  accept=".pdf"
                  onChange={(e) => setTitleDeedFile(e.target.files?.[0] || null)}
                  className="w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-medium file:bg-main/10 file:text-main hover:file:bg-main/20"
                />
                {!titleDeedFile && (
                  <p className="mt-1 text-xs text-amber-600">Title deed document is required for land assets</p>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Supporting Documents — only when creating */}
      {!initialData && (
        <div className="border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-700">Supporting Documents</p>
              <p className="text-xs text-slate-500">Attach any relevant files — invoices, reports, photos, etc.</p>
            </div>
            <label className="cursor-pointer">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={handleFilesPicked}
              />
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-main border border-main/30 rounded-lg hover:bg-main/5 transition-colors cursor-pointer">
                <Plus className="h-3.5 w-3.5" />
                Add Files
              </span>
            </label>
          </div>

          {queuedDocs.length === 0 ? (
            <div
              className="flex flex-col items-center justify-center py-6 border-2 border-dashed border-slate-200 rounded-lg cursor-pointer hover:border-main/40 transition-colors"
              onClick={() => fileInputRef.current?.click()}
            >
              <Paperclip className="h-6 w-6 text-slate-300 mb-1" />
              <p className="text-xs text-slate-400">Click to browse or drag & drop files here</p>
            </div>
          ) : (
            <div className="space-y-2">
              {queuedDocs.map((doc, i) => (
                <div key={i} className="flex items-center gap-3 p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                  <Paperclip className="h-4 w-4 text-slate-400 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-700 truncate">{doc.file.name}</p>
                    <p className="text-xs text-slate-400">{formatBytes(doc.file.size)}</p>
                  </div>
                  <select
                    value={doc.type}
                    onChange={(e) => updateQueuedDocType(i, e.target.value)}
                    className="text-xs px-2 py-1 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-main/50 bg-white"
                  >
                    {DOC_TYPES.map(t => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => removeQueuedDoc(i)}
                    className="p-1 text-slate-400 hover:text-red-500 rounded transition-colors shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}

              {/* Add more */}
              <label className="flex items-center gap-2 text-xs text-main cursor-pointer hover:underline w-fit">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={handleFilesPicked}
                />
                <Plus className="h-3.5 w-3.5" />
                Add more files
              </label>
            </div>
          )}
        </div>
      )}

      <div className="flex items-center justify-end gap-2 pt-1">
        {uploadProgress && (
          <span className="text-xs text-slate-500 mr-auto">{uploadProgress}</span>
        )}
        <Button type="button" variant="outline" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
          {initialData ? 'Update Asset' : 'Register Asset'}
        </Button>
      </div>
    </form>
  );
}
