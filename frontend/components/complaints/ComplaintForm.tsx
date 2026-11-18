'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ComplaintCategory, Department } from '@/lib/types';
import { complaintApi, departmentApi } from '@/lib/api';
import { getErrorMessage } from '@/lib/utils';
import { KISUMU_SUB_COUNTIES, KISUMU_VILLAGE_SUGGESTIONS, getWardsForSubCounty } from '@/lib/kisumu-locations';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/Dialog';
import { Label } from '@/components/ui/Label';
import { Input } from '@/components/ui/Input';
import { PhoneInput } from '@/components/ui/PhoneInput';
import {
  AlertCircle,
  Upload,
  X,
  Loader2,
  MapPin,
  Mail,
  User,
} from 'lucide-react';

interface ComplaintFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function ComplaintForm({ isOpen, onClose, onSuccess }: ComplaintFormProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [categories, setCategories] = useState<ComplaintCategory[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showConfirmation, setShowConfirmation] = useState(false);

  const [citizenName, setCitizenName] = useState('');
  const [citizenPhone, setCitizenPhone] = useState('');
  const [citizenEmail, setCitizenEmail] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [subCounty, setSubCounty] = useState('');
  const [ward, setWard] = useState('');
  const [village, setVillage] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [priority, setPriority] = useState('medium');
  const [departmentId, setDepartmentId] = useState('');
  const [files, setFiles] = useState<File[]>([]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [cats, depts] = await Promise.all([
        complaintApi.getCategories(),
        departmentApi.list(),
      ]);
      setCategories(cats.categories);
      setDepartments(depts.departments);
    } catch (err) {
      console.error('Failed to load data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files);
      setFiles(prev => [...prev, ...newFiles]);
    }
  };

  const removeFile = (index: number) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowConfirmation(true);
  };

  const handleConfirmSubmit = async () => {
    setSubmitting(true);

    try {
      // Create complaint
      const complaint = await complaintApi.create({
        citizen_contact: {
          name: citizenName,
          phone: citizenPhone,
          email: citizenEmail || undefined,
        },
        description,
        location: {
          address,
          sub_county: subCounty || undefined,
          ward: ward || undefined,
          village: village || undefined,
        },
        category_id: categoryId || undefined,
        priority,
        department_id: departmentId || undefined,
      });

      // Upload attachments if any
      const failedFiles: string[] = [];
      for (const file of files) {
        try {
          await complaintApi.uploadAttachment(complaint.complaint.id.toString(), file);
        } catch {
          failedFiles.push(file.name);
        }
      }

      if (failedFiles.length > 0) {
        setError(`Complaint created, but the following files failed to upload: ${failedFiles.join(', ')}`);
        onSuccess?.();
        return;
      }

      onSuccess?.();
      handleClose();
      router.push(`/dashboard/user/complaints/${complaint.complaint.id}`);
    } catch (err: any) {
      setError(getErrorMessage(err, 'Failed to create complaint. Please check your details and try again.'));
      setShowConfirmation(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setCitizenName('');
    setCitizenPhone('');
    setCitizenEmail('');
    setDescription('');
    setAddress('');
    setSubCounty('');
    setWard('');
    setVillage('');
    setCategoryId('');
    setPriority('medium');
    setDepartmentId('');
    setFiles([]);
    setError('');
    setShowConfirmation(false);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{showConfirmation ? 'Confirm Complaint Details' : 'New Complaint'}</DialogTitle>
          <DialogDescription>
            {showConfirmation ? 'Please review the details below before submitting' : 'Enter complaint details from citizen'}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-main" />
          </div>
        ) : showConfirmation ? (
          <div className="space-y-6">
            <div className="bg-slate-50 p-4 rounded-lg space-y-4 overflow-hidden">
              <div>
                <h4 className="font-medium text-slate-900 mb-2">Citizen Information</h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-slate-500 block">Name</span>
                    <span className="font-medium break-words">{citizenName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Phone</span>
                    <span className="font-medium">{citizenPhone}</span>
                  </div>
                  {citizenEmail && (
                    <div className="col-span-2">
                      <span className="text-slate-500 block">Email</span>
                      <span className="font-medium break-all">{citizenEmail}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="border-t pt-4">
                <h4 className="font-medium text-slate-900 mb-2">Complaint Details</h4>
                <div className="space-y-3 text-sm">
                  <div>
                    <span className="text-slate-500 block">Description</span>
                    <p className="font-medium whitespace-pre-wrap break-all">{description}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <span className="text-slate-500 block">Specific Address / Landmark</span>
                      <span className="font-medium break-words">{address}</span>
                    </div>
                    {subCounty && (
                      <div>
                        <span className="text-slate-500 block">Sub-County</span>
                        <span className="font-medium break-words">{subCounty}</span>
                      </div>
                    )}
                    {ward && (
                      <div>
                        <span className="text-slate-500 block">Ward</span>
                        <span className="font-medium break-words">{ward}</span>
                      </div>
                    )}
                    {village && (
                      <div>
                        <span className="text-slate-500 block">Village/Estate</span>
                        <span className="font-medium break-words">{village}</span>
                      </div>
                    )}
                    <div>
                      <span className="text-slate-500 block">Category</span>
                      <span className="font-medium break-words">
                        {categories.find(c => c.id === categoryId)?.name || categoryId}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Priority</span>
                      <span className="font-medium capitalize">{priority}</span>
                    </div>
                    {departmentId && (
                      <div className="col-span-2">
                        <span className="text-slate-500 block">Department</span>
                        <span className="font-medium break-words">
                          {departments.find(d => d.id === departmentId)?.name || 'Not selected'}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {files.length > 0 && (
                <div className="border-t pt-4">
                  <h4 className="font-medium text-slate-900 mb-2">Attachments ({files.length})</h4>
                  <ul className="text-sm list-disc pl-4 space-y-1">
                    {files.map((file, i) => (
                      <li key={i}>{file.name}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t">
              <Button type="button" variant="outline" onClick={() => setShowConfirmation(false)}>
                Edit Details
              </Button>
              <Button onClick={handleConfirmSubmit} disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  'Confirm & Submit'
                )}
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleFormSubmit} className="space-y-6">
            {error && (
              <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm flex items-center gap-2">
                <AlertCircle className="h-4 w-4" />
                {error}
              </div>
            )}

            {/* Citizen Information */}
            <div className="space-y-4">
              <h3 className="font-semibold text-slate-900">Citizen Information</h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="citizenName">Citizen Name *</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                      id="citizenName"
                      value={citizenName}
                      onChange={(e) => setCitizenName(e.target.value)}
                      placeholder="Full name"
                      className="pl-10"
                      required
                    />
                  </div>
                </div>

                <div>
                  <PhoneInput
                    id="citizenPhone"
                    label="Phone Number *"
                    value={citizenPhone}
                    onChange={(value) => setCitizenPhone(value || '')}
                    placeholder="07XX XXX XXX"
                    required
                  />
                </div>

                <div>
                  <Label htmlFor="citizenEmail">Email (Optional)</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                      id="citizenEmail"
                      type="email"
                      value={citizenEmail}
                      onChange={(e) => setCitizenEmail(e.target.value)}
                      placeholder="email@example.com"
                      className="pl-10"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Complaint Details */}
            <div className="space-y-4">
              <h3 className="font-semibold text-slate-900">Complaint Details</h3>

              <div>
                <Label htmlFor="description">Description *</Label>
                <textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the complaint in detail..."
                  className="w-full min-h-[120px] p-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-main/50 resize-y"
                  required
                />
              </div>

              <div>
                <Label htmlFor="address">Specific Address / Landmark *</Label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    id="address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="e.g. Near Sondu Market, Plot 45 Ojola Road"
                    className="pl-10"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="subCounty">Sub-County (Optional)</Label>
                  <select
                    id="subCounty"
                    value={subCounty}
                    onChange={(e) => { setSubCounty(e.target.value); setWard(''); }}
                    className="select-field"
                  >
                    <option value="">Select sub-county</option>
                    {KISUMU_SUB_COUNTIES.map(sc => (
                      <option key={sc.name} value={sc.name}>{sc.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <Label htmlFor="ward">Ward (Optional)</Label>
                  <select
                    id="ward"
                    value={ward}
                    onChange={(e) => setWard(e.target.value)}
                    className="select-field"
                    disabled={!subCounty}
                  >
                    <option value="">{subCounty ? 'Select ward' : 'Select sub-county first'}</option>
                    {getWardsForSubCounty(subCounty).map(w => (
                      <option key={w} value={w}>{w}</option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <Label htmlFor="village">Village / Estate (Optional)</Label>
                  <input
                    id="village"
                    type="text"
                    list="village-suggestions"
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    placeholder="e.g. Sondu, Ojola, Got Rateng, Awach..."
                    className="w-full h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-main/50"
                  />
                  <datalist id="village-suggestions">
                    {KISUMU_VILLAGE_SUGGESTIONS.map(v => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <Label htmlFor="category">Category *</Label>
                  <select
                    id="category"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="select-field"
                    required
                  >
                    <option value="">Select category</option>
                    {categories.map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <Label htmlFor="priority">Priority</Label>
                  <select
                    id="priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="select-field"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>

                <div>
                  <Label htmlFor="department">Department</Label>
                  <select
                    id="department"
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="select-field"
                  >
                    <option value="">Select department (optional)</option>
                    {departments.map(dept => (
                      <option key={dept.id} value={dept.id}>{dept.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Attachments */}
            <div className="space-y-4">
              <h3 className="font-semibold text-slate-900">Attachments</h3>
              
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-200 rounded-lg p-6 text-center cursor-pointer hover:border-main/50 transition-colors"
              >
                <Upload className="h-8 w-8 mx-auto text-slate-400 mb-2" />
                <p className="text-sm text-slate-600">
                  Click to upload files (photos, documents)
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Supports: JPG, PNG, PDF, DOC
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,.pdf,.doc,.docx"
                  onChange={handleFileSelect}
                  className="hidden"
                />
              </div>

              {files.length > 0 && (
                <div className="space-y-2">
                  {files.map((file, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between p-3 bg-slate-50 rounded-lg"
                    >
                      <span className="text-sm text-slate-700 truncate">{file.name}</span>
                      <button
                        type="button"
                        onClick={() => removeFile(index)}
                        className="text-slate-400 hover:text-red-500"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t">
              <Button type="button" variant="outline" onClick={handleClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  'Submit Complaint'
                )}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
