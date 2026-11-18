'use client';

import { useState, useRef, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AxiosError } from 'axios';
import { Department, Requisition, Project, ProjectDocumentType } from '@/lib/types';
import { projectApi, requisitionApi } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PhoneInput } from '@/components/ui/PhoneInput';
import {
  Banknote,
  Save,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Link2,
  FileText,
  Upload,
  Trash2,
  Paperclip,
  Lock,
  Info,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

const projectSchema = z.object({
  requisition_id: z.string().min(1, 'Please select a requisition'),
  title: z.string().min(1, 'Project title is required'),
  objectives: z.string().optional(),
  description: z.string().optional(),
  company_name: z.string().optional(),
  supplier_contact: z.string().optional().or(z.literal('')),
  external_pm_name: z.string().optional(),
  external_pm_contact: z.string().optional().or(z.literal('')),
  budget: z.string().optional(),
  tender_reference: z.string().optional(),
  award_date: z.string().optional(),
  start_date: z.string().min(1, 'Start date is required'),
  end_date: z.string().min(1, 'End date is required'),
  department_id: z.string().min(1, 'Please select a department'),
  project_manager_id: z.string().uuid({ message: 'Please select a project manager' }),
  project_manager_name: z.string().min(1, 'Project manager name is required'),
  signed_by: z.string().optional(),
});

type ProjectFormData = z.infer<typeof projectSchema>;

interface ProjectFormProps {
  departments: Department[];
  linkedRequisition?: Requisition;
  onSuccess?: () => void;
  onCancel?: () => void;
  initialData?: Project;
}

interface UploadedFile {
  file: File;
  documentType: ProjectDocumentType;
}



export function ProjectForm({ departments, linkedRequisition, onSuccess, onCancel, initialData }: ProjectFormProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [selectedRequisition, setSelectedRequisition] = useState<Requisition | null>(linkedRequisition || null);
  const [requisitions, setRequisitions] = useState<Requisition[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { user, isAdmin, isImplementationOfficer } = useAuth();
  const isEdit = !!initialData;

  useEffect(() => {
    if (!isEdit && !linkedRequisition) {
      requisitionApi.list().then(data => {
        setRequisitions(data.requisitions.filter((r: any) => r.status === 'approved' || r.status === 'awarded'));
      }).catch(() => {});
    }
  }, [isEdit, linkedRequisition]);

  const {
    register,
    handleSubmit,
    formState: { errors },
    setValue,
    control,
  } = useForm<ProjectFormData>({
    resolver: zodResolver(projectSchema),
    defaultValues: initialData ? {
      requisition_id: initialData.requisition_id,
      title: initialData.title,
      objectives: initialData.objectives || undefined,
      description: initialData.description || undefined,
      company_name: initialData.company_name || undefined,
      supplier_contact: initialData.supplier_contact || undefined,
      external_pm_name: initialData.external_pm_name || undefined,
      external_pm_contact: initialData.external_pm_contact || undefined,
      budget: initialData.budget?.toString() || undefined,
      tender_reference: initialData.tender_reference || undefined,
      award_date: initialData.award_date || undefined,
      start_date: initialData.start_date,
      end_date: initialData.end_date,
      department_id: initialData.department_id,
      project_manager_id: initialData.project_manager_id ?? undefined,
      project_manager_name: initialData.project_manager_name,
      signed_by: initialData.signed_by || undefined,
    } : linkedRequisition ? {
      requisition_id: linkedRequisition.id,
    } : undefined,
  });

  // Issue #154: Auto-fill project manager from current user when creating new project
  // Only if user has IMPLEMENTATION_OFFICER role (already verified by backend to access this UI)
  useEffect(() => {
    if (!isEdit && user && isImplementationOfficer) {
      setValue('project_manager_id', user.id);
      setValue('project_manager_name', user.full_name);
    }
  }, [isEdit, user, isImplementationOfficer, setValue]);

  const selectRequisition = (req: Requisition) => {
    setSelectedRequisition(req);
    setValue('requisition_id', req.id);
    // Issue #155: Auto-fill department from linked requisition
    if (req.department_id) {
      setValue('department_id', req.department_id);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    Array.from(files).forEach(file => {
      setUploadedFiles(prev => [...prev, { file, documentType: 'other' as ProjectDocumentType }]);
    });
  };

  const removeFile = (index: number) => {
    setUploadedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const updateFileType = (index: number, docType: ProjectDocumentType) => {
    setUploadedFiles(prev => prev.map((f, i) => 
      i === index ? { ...f, documentType: docType } : f
    ));
  };

  const onSubmit = async (data: ProjectFormData) => {
    setIsSubmitting(true);
    setError(null);

    try {
      const projectData = {
        requisition_id: data.requisition_id,
        title: data.title,
        objectives: data.objectives || undefined,
        description: data.description || undefined,
        company_name: data.company_name || undefined,
        supplier_contact: data.supplier_contact || undefined,
        external_pm_name: data.external_pm_name || undefined,
        external_pm_contact: data.external_pm_contact || undefined,
        budget: data.budget ? parseFloat(data.budget) : undefined,
        tender_reference: data.tender_reference || undefined,
        award_date: data.award_date || undefined,
        start_date: data.start_date,
        end_date: data.end_date,
        department_id: data.department_id,
        project_manager_id: data.project_manager_id || undefined,
        project_manager_name: data.project_manager_name,
        signed_by: data.signed_by || undefined,
      };

      let createdProject;
      if (isEdit && initialData) {
        const result = await projectApi.update(initialData.id, projectData);
        createdProject = result.project;
      } else {
        const result = await projectApi.create(projectData);
        createdProject = result.project;
      }

      for (const uploadedFile of uploadedFiles) {
        await projectApi.uploadDocument(createdProject.id, uploadedFile.file, uploadedFile.documentType);
      }

      setSuccess(true);
      setTimeout(() => {
        onSuccess?.();
      }, 1500);
    } catch (err: any) {
      const axiosError = err as AxiosError<{ error?: string }>;
      setError(axiosError.response?.data?.error || 'Failed to save project');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <CheckCircle2 className="h-16 w-16 text-green-500 mb-4" />
        <h3 className="text-lg font-semibold text-green-600">Project {isEdit ? 'Updated' : 'Created'} Successfully</h3>
        <p className="text-sm text-muted-foreground mt-1">Redirecting...</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {isAdmin && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-blue-50 text-blue-700 text-sm">
          <Info className="h-4 w-4" />
          Admins have read-only access to existing projects. You can create projects but not edit them once created.
        </div>
      )}
      
      {isEdit && ['completed', 'cancelled'].includes(initialData?.status ?? '') && !isAdmin && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-amber-50 text-amber-700 text-sm">
          <Lock className="h-4 w-4" />
          This project is locked and cannot be edited. Contact an admin to make changes.
        </div>
      )}

      {isEdit && initialData?.project_manager_id !== user?.id && !isAdmin && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 text-red-700 text-sm">
          <AlertCircle className="h-4 w-4" />
          Only the project manager can edit this project.
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 text-red-600 text-sm">
          <AlertCircle className="h-4 w-4" />
          {error}
        </div>
      )}

      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-medium mb-3 flex items-center gap-2">
            <Link2 className="h-4 w-4" />
            Link Requisition <span className="text-red-500">*</span>
          </h3>
          {isEdit ? (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-main/5 border border-main/20">
              <FileText className="h-5 w-5 text-main" />
              <div className="flex-1">
                <p className="text-sm font-medium">{selectedRequisition?.requisition_number ?? initialData?.requisition_id}</p>
                <p className="text-xs text-muted-foreground">{selectedRequisition?.item_description}</p>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <select
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                value={selectedRequisition?.id ?? ''}
                onChange={(e) => {
                  const req = requisitions.find(r => r.id === e.target.value);
                  if (req) selectRequisition(req);
                  else { setSelectedRequisition(null); setValue('requisition_id', '' as any); }
                }}
                disabled={!!linkedRequisition}
              >
                <option value="">— Select an awarded requisition —</option>
                {linkedRequisition && (
                  <option value={linkedRequisition.id}>
                    {linkedRequisition.requisition_number} — {linkedRequisition.item_description}
                  </option>
                )}
                {requisitions.map((req) => (
                  <option key={req.id} value={req.id}>
                    {req.requisition_number} — {req.item_description} ({req.department_name})
                  </option>
                ))}
              </select>
              {requisitions.length === 0 && !linkedRequisition && (
                <p className="text-xs text-muted-foreground">No approved or awarded requisitions available.</p>
              )}
              {errors.requisition_id && (
                <p className="text-xs text-red-500">{errors.requisition_id.message}</p>
              )}
            </div>
          )}
        </div>

        <div>
          <label className="text-sm font-medium mb-1.5 block">Project Title <span className="text-red-500">*</span></label>
          <Input
            {...register('title')}
            placeholder="Enter project title"
            error={errors.title?.message}
            disabled={isEdit && isAdmin}
          />
        </div>

        {/* Issue #155: Department is picked from linked requisition - display only, no selection */}
        {/* Issue #154: Project Manager is always the creator - display only, no selection */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium mb-1.5 block">Department <span className="text-red-500">*</span></label>
            <div className="flex h-10 w-full rounded-md border border-input bg-muted px-3 py-2 text-sm text-muted-foreground">
              {isEdit 
                ? initialData?.department_name || departments.find(d => d.id === initialData?.department_id)?.name
                : selectedRequisition?.department_name || departments.find(d => d.id === selectedRequisition?.department_id)?.name || 'Select a requisition first'
              }
            </div>
            <input type="hidden" {...register('department_id')} />
          </div>

          <div>
            <label className="text-sm font-medium mb-1.5 block">Project Manager</label>
            <div className="flex h-10 w-full rounded-md border border-input bg-muted px-3 py-2 text-sm text-muted-foreground">
              {isEdit ? initialData?.project_manager_name : user?.full_name}
            </div>
            <input type="hidden" {...register('project_manager_id')} />
            <input type="hidden" {...register('project_manager_name')} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium mb-1.5 block">Start Date <span className="text-red-500">*</span></label>
            <Input
              {...register('start_date')}
              type="date"
              error={errors.start_date?.message}
              disabled={isEdit && isAdmin}
            />
          </div>
          <div>
            <label className="text-sm font-medium mb-1.5 block">End Date <span className="text-red-500">*</span></label>
            <Input
              {...register('end_date')}
              type="date"
              error={errors.end_date?.message}
              disabled={isEdit && isAdmin}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium mb-1.5 block">Budget</label>
            <div className="relative">
              <Banknote className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                {...register('budget')}
                type="number"
                step="0.01"
                placeholder="0.00"
                className="pl-9"
                disabled={isEdit && isAdmin}
              />
            </div>
          </div>
          <div>
            <label className="text-sm font-medium mb-1.5 block">Tender Reference</label>
            <Input
              {...register('tender_reference')}
              placeholder="Enter tender reference"
              disabled={isEdit && isAdmin}
            />
          </div>
        </div>

        <div>
          <label className="text-sm font-medium mb-1.5 block">Award Date</label>
          <Input
            {...register('award_date')}
            type="date"
            disabled={isEdit && isAdmin}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium mb-1.5 block">Supplier/Company Name</label>
            <Input
              {...register('company_name')}
              placeholder="Enter company name"
              disabled={isEdit && isAdmin}
            />
          </div>
          <div>
            <Controller
              name="supplier_contact"
              control={control}
              render={({ field }) => (
                <PhoneInput
                  label="Supplier/Company Contact"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={errors.supplier_contact?.message}
                  disabled={isEdit && isAdmin}
                />
              )}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium mb-1.5 block">External Project Manager Name</label>
            <Input
              {...register('external_pm_name')}
              placeholder="Enter external PM name (optional)"
              disabled={isEdit && isAdmin}
            />
          </div>
          <div>
            <Controller
              name="external_pm_contact"
              control={control}
              render={({ field }) => (
                <PhoneInput
                  label="External PM Contact"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={errors.external_pm_contact?.message}
                  disabled={isEdit && isAdmin}
                />
              )}
            />
          </div>
        </div>

        <div>
          <label className="text-sm font-medium mb-1.5 block">Objectives</label>
          <textarea
            {...register('objectives')}
            placeholder="Describe project objectives"
            rows={3}
            className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={isEdit && isAdmin}
          />
        </div>

        <div>
          <label className="text-sm font-medium mb-1.5 block">Description</label>
          <textarea
            {...register('description')}
            placeholder="Describe project details"
            rows={3}
            className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={isEdit && isAdmin}
          />
        </div>

        {!isEdit && (
          <div>
            <label className="text-sm font-medium mb-1.5 block">Upload Supporting Documents</label>
            <div className="border-2 border-dashed rounded-lg p-4">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                multiple
                className="hidden"
                id="file-upload"
              />
              <label
                htmlFor="file-upload"
                className="flex flex-col items-center justify-center cursor-pointer"
              >
                <Upload className="h-8 w-8 text-muted-foreground mb-2" />
                <span className="text-sm text-muted-foreground">Click to upload documents</span>
                <span className="text-xs text-muted-foreground">PDF, DOC, DOCX, XLS, XLSX, PNG, JPG</span>
              </label>
            </div>
            
            {uploadedFiles.length > 0 && (
              <div className="mt-4 space-y-2">
                {uploadedFiles.map((file, index) => (
                  <div key={index} className="flex items-center gap-2 p-2 bg-muted rounded-lg">
                    <Paperclip className="h-4 w-4 text-muted-foreground" />
                    <span className="flex-1 text-sm truncate">{file.file.name}</span>
                    <select
                      value={file.documentType}
                      onChange={(e) => updateFileType(index, e.target.value as ProjectDocumentType)}
                      className="text-xs border rounded px-2 py-1"
                    >
                      <option value="contract">Contract</option>
                      <option value="addendum">Addendum</option>
                      <option value="lpo">LPO</option>
                      <option value="invoice">Invoice</option>
                      <option value="report">Report</option>
                      <option value="other">Other</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => removeFile(index)}
                      className="text-red-500 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex justify-end gap-3 pt-4 border-t">
        <Button type="button" variant="outline" onClick={onCancel}>
          <X className="mr-2 h-4 w-4" />
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting || (isEdit && isAdmin)}>
          {isSubmitting ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          {isEdit ? 'Update Project' : 'Create Project'}
        </Button>
      </div>
    </form>
  );
}
