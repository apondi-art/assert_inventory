export type Role = 'admin' | 'dept_head' | 'officer';

export type StaffRole = 'OFFICER' | 'INITIATOR' | 'FINANCE_CONTROLLER' | 'IMPLEMENTATION_OFFICER' | 'COMPLAINT_OFFICER' | 'ASSET_OFFICER';

export const STAFF_ROLES: StaffRole[] = [
  'OFFICER',
  'INITIATOR',
  'FINANCE_CONTROLLER',
  'IMPLEMENTATION_OFFICER',
  'COMPLAINT_OFFICER',
  'ASSET_OFFICER',
];

export interface User {
  id: string;
  email: string;
  full_name: string;
  phone?: string;
  role: Role;
  department_id?: string;
  staffDepartment?: Department;
  is_active: boolean;
  isDeptHead?: boolean;
  created_at: string;
  updated_at: string;
  staffRoles?: StaffRole[];
}

export interface Invitation {
  id: string;
  email: string;
  department_id?: string | null;
  department_name?: string | null;
  position: string;
  roles: StaffRole[];
  expires_at: string;
  created_at: string;
}

export interface Department {
  id: string;
  name: string;
  description?: string;
  head_user_id?: string;
  head_name?: string;
  head_email?: string;
  staff_count?: number;
  available_roles?: StaffRole[];
  created_at: string;
  updated_at: string;
}

export interface Staff {
  id: string;
  user_id: string;
  department_id: string;
  position?: string;
  is_head: boolean;
  roles?: StaffRole[];
  full_name?: string;
  email?: string;
  phone?: string;
  user_role?: Role;
  department_name?: string;
  is_active?: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserBasic {
  id: string;
  full_name: string;
  email: string;
  role: Role;
}

export interface AuthResponse {
  message: string;
  token: string;
  user: User;
}

export interface ApiResponse<T> {
  data?: T;
  error?: string;
  message?: string;
}

export interface PasswordStrength {
  score: number;
  label: 'weak' | 'fair' | 'good' | 'strong';
  feedback: string[];
}

export type RequisitionStatus = 'initiated' | 'submitted' | 'reviewed' | 'pending_approval' | 'rejected' | 'awarded' | 'implementation' | 'completed';

export interface Requisition {
  id: string;
  requisition_number: string;
  department_id: string;
  department_name?: string;
  item_description: string;
  quantity: number;
  unit: string;
  estimated_budget: number;
  justification: string;
  requested_by: string;
  requested_by_name?: string;
  approved_by?: string;
  approved_by_name?: string;
  rejection_reason?: string;
  status: RequisitionStatus;
  created_at: string;
  updated_at: string;
  // Review fields
  reviewed_by?: string;
  reviewed_by_name?: string;
  reviewed_at?: string;
  reviewed_reason?: string;
  // Assigned reviewer fields (dept head assigns officer)
  assigned_reviewer_id?: string;
  assigned_reviewer_name?: string;
  assigned_reviewer_at?: string;
  assigned_reviewer_by?: string;
  // Implementation fields
  implementation_started_by?: string;
  implementation_started_by_name?: string;
  implementation_started_at?: string;
  implementation_completed_by?: string;
  implementation_completed_by_name?: string;
  implementation_completed_at?: string;
  implementation_completion_reason?: string;
  implementation_completion_files?: string;
  // Finance fields
  finance_action?: 'submit_for_approval' | 'reject';
  finance_action_by?: string;
  finance_action_by_name?: string;
  finance_action_at?: string;
  finance_reason?: string;
}

export interface RequisitionAudit {
  id: string;
  requisition_id: string;
  action: string;
  performed_by: string;
  performed_by_name?: string;
  performed_at: string;
  details?: Record<string, unknown>;
}

export type ProjectStatus = 'planned' | 'in_progress' | 'delayed' | 'completed' | 'cancelled';

export type ProjectDocumentType = 'contract' | 'addendum' | 'lpo' | 'invoice' | 'report' | 'other';

export interface Project {
  id: string;
  project_number: string;
  requisition_id: string;
  requisition_number?: string;
  title: string;
  objectives: string | null;
  description: string | null;
  company_name: string | null;
  supplier_contact: string | null;
  external_pm_name: string | null;
  external_pm_contact: string | null;
  budget: number | null;
  tender_reference: string | null;
  award_date: string | null;
  start_date: string;
  end_date: string;
  department_id: string;
  department_name?: string;
  project_manager_id: string | null;
  project_manager_name: string;
  signed_by: string | null;
  signed_by_name?: string;
  status: ProjectStatus;
  progress_percent: number;
  risk_notes: string | null;
  completion_date: string | null;
  completed_by: string | null;
  completed_by_name?: string;
  closure_reason: string | null;
  // Cancellation workflow fields
  cancellation_requested_by?: string | null;
  cancellation_requested_at?: string | null;
  cancellation_reason?: string | null;
  cancellation_approved_by?: string | null;
  cancellation_approved_at?: string | null;
  cancellation_rejection_reason?: string | null;
  // Completion approval fields (Issue #109)
  completion_requested_by?: string | null;
  completion_requested_at?: string | null;
  completion_notes?: string | null;
  completion_rejection_reason?: string | null;
  completion_requested_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectDocument {
  id: string;
  project_id: string;
  document_type: ProjectDocumentType;
  file_name: string;
  file_path: string;
  description: string | null;
  uploaded_by: string;
  uploaded_by_name?: string;
  uploaded_at: string;
}

export interface ProjectActivity {
  id: string;
  project_id: string;
  action: string;
  from_status: string | null;
  to_status: string | null;
  description: string | null;
  performed_by: string;
  details: unknown;
  created_at: string;
  performed_by_name?: string;
}

// Report types
export type ReportType = 'site_visit' | 'progress' | 'completion' | 'other';

export interface ProjectReport {
  id: string;
  project_id: string;
  implementation_id: string | null;
  report_type: ReportType;
  title: string;
  content: string;
  reporting_officer_id: string;
  report_date: string;
  created_at: string;
  updated_at: string;
  reporting_officer_name?: string;
}

// Note types
export type NoteType = 'risk' | 'challenge' | 'observation' | 'general';

export interface EditHistoryEntry {
  edited_by: string;
  edited_by_name?: string;
  edited_at: string;
  previous_content: string;
}

export interface ProjectNote {
  id: string;
  project_id: string;
  note_type: NoteType;
  content: string;
  created_by: string;
  edit_history: EditHistoryEntry[];
  created_at: string;
  updated_at: string;
  created_by_name?: string;
}

// Milestone types
export type MilestoneStatus = 'pending' | 'in_progress' | 'completed';

export interface MilestoneDocument {
  id: string;
  milestone_id: string;
  stage: 'creation' | 'start' | 'completion';
  file_name: string;
  file_path: string;
  uploaded_by: string | null;
  uploaded_at: string;
  uploaded_by_name?: string;
}

export interface MilestoneActivity {
  id: string;
  milestone_id: string;
  action: 'created' | 'assigned' | 'started' | 'completed' | 'updated';
  performed_by: string | null;
  performed_at: string;
  notes: string | null;
  performed_by_name?: string;
}

export interface Milestone {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  status: MilestoneStatus;
  assigned_to: string | null;
  created_by: string | null;
  started_by: string | null;
  started_at: string | null;
  completed_by: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  assigned_to_name?: string;
  created_by_name?: string;
  started_by_name?: string;
  completed_by_name?: string;
  documents?: MilestoneDocument[];
  activity?: MilestoneActivity[];
}

// Payment types
export type PaymentStatus = 'pending' | 'confirmed' | 'approved' | 'awaiting_payment' | 'paid' | 'cancelled';
export type PaymentType = 'milestone' | 'final' | 'advance';
export type PaymentMethod = 'bank_transfer' | 'cheque' | 'mpesa' | 'cash';
export type PaymentDocumentType = 'invoice' | 'receipt' | 'voucher' | 'other';

export interface ProjectPayment {
  id: string;
  project_id: string;
  payment_number: string;
  payment_type: PaymentType;
  description: string | null;
  amount: number;
  status: PaymentStatus;
  recorded_by: string;
  authorized_by: string | null;
  payment_date: string | null;
  payment_method: PaymentMethod | null;
  milestone_id: string | null;
  confirmed_by: string | null;
  confirmed_at: string | null;
  admin_approved_by: string | null;
  admin_approved_at: string | null;
  created_at: string;
  updated_at: string;
  recorded_by_name?: string;
  authorized_by_name?: string;
  milestone_title?: string;
  confirmed_by_name?: string;
  admin_approved_by_name?: string;
}

export interface PaymentDocument {
  id: string;
  payment_id: string;
  document_type: PaymentDocumentType;
  file_name: string;
  file_path: string;
  uploaded_by: string;
  uploaded_at: string;
  uploaded_by_name?: string;
}

// Notification types
export interface Notification {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

// Complaint types
export type ComplaintStatus = 'submitted' | 'resolved' | 'closed';
export type ComplaintPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface CommitteeMember {
  name: string;
  role?: string;
  contact?: string;
}

export interface ComplaintCategory {
  id: string;
  name: string;
  description?: string;
  is_active: boolean;
  display_order: number;
  created_at: string;
}

export interface CitizenContact {
  name: string;
  phone: string;
  email?: string;
}

export interface ComplaintLocation {
  address: string;
  ward?: string;
  coordinates?: [number, number];
}

export interface ComplaintAttachment {
  id: number;
  complaint_id: number;
  file_path: string;
  description?: string;
  type: 'submission' | 'resolution' | 'supporting_evidence' | 'other';
  created_at: string;
}

export interface ComplaintActivity {
  id: number;
  complaint_id: number;
  actor_id: string;
  actor_name?: string;
  action: string;
  comment?: string;
  created_at: string;
}

export interface Complaint {
  id: number;
  complaint_number: string;
  citizen_contact: CitizenContact;
  description: string;
  location: ComplaintLocation;
  status: ComplaintStatus;
  category_id?: string;
  category_name?: string;
  priority: ComplaintPriority;
  department_id?: string;
  department_name?: string;
  complaint_officer_id?: string;
  complaint_officer_name?: string;
  committee_members?: CommitteeMember[];
  resolution_details?: string;
  handling_notes?: string;
  resolution?: string;
  resolved_at?: string;
  resolved_by?: string;
  resolved_by_name?: string;
  closed_at?: string;
  closed_by?: string;
  closed_by_name?: string;
  resolution_documents?: unknown;
  created_at: string;
  updated_at: string;
  attachments?: ComplaintAttachment[];
  activity?: ComplaintActivity[];
}

export interface ComplaintStats {
  total: number;
  submitted: number;
  resolved: number;
  closed: number;
  urgent: number;
  high: number;
  avg_resolution_hours: number;
}

// Asset types
export type AssetCategory = 'Land' | 'Vehicle' | 'Building' | 'Equipment' | 'Furniture' | 'Other';
export type AssetCondition = 'good' | 'fair' | 'poor' | 'condemned';
export type AssetVerificationStatus = 'pending' | 'dept_verified' | 'verified';
export type AssetLifecycleStatus = 'active' | 'disposed' | 'retired' | 'maintenance';
export type AssetTransactionType = 'transfer' | 'disposal' | 'lease' | 'retirement';
export type AssetTransactionStatus = 'initiated' | 'admin_approved' | 'awaiting_acceptance' | 'in_progress' | 'completed' | 'rejected';

export interface Asset {
  id: string;
  asset_number: string;
  name: string;
  category: AssetCategory;
  dept_id: string;
  department_name?: string;
  condition: AssetCondition;
  verification_status: AssetVerificationStatus;
  status: AssetLifecycleStatus;
  dept_verified_by?: string;
  dept_verified_by_name?: string;
  dept_verified_at?: string;
  admin_verified_by?: string;
  admin_verified_by_name?: string;
  admin_verified_at?: string;
  metadata?: Record<string, unknown>;
  created_by: string;
  created_by_name?: string;
  created_at: string;
  updated_at: string;
}

export interface AssetActivity {
  id: string;
  asset_id: string;
  action: string;
  description: string | null;
  performed_by: string | null;
  performed_by_name?: string;
  details: unknown;
  created_at: string;
}

export interface AssetDocument {
  id: string;
  asset_id: string;
  document_type: string;
  file_name: string;
  file_path: string;
  description?: string;
  uploaded_by: string;
  uploaded_at: string;
  uploaded_by_name?: string;
}

export interface AssetConditionHistory {
  id: string;
  asset_id: string;
  from_condition: string;
  to_condition: string;
  changed_by: string;
  changed_by_name?: string;
  notes?: string;
  created_at: string;
}

export interface AssetTransaction {
  id: string;
  asset_id: string;
  asset_name?: string;
  asset_number?: string;
  type: AssetTransactionType;
  status: AssetTransactionStatus;
  from_dept_id: string | null;
  from_dept_name?: string;
  to_dept_id: string | null;
  to_dept_name?: string;
  initiated_by: string | null;
  initiated_by_name?: string;
  initiated_at: string;
  accepted_by: string | null;
  accepted_by_name?: string;
  accepted_at: string | null;
  admin_approved_by: string | null;
  admin_approved_by_name?: string;
  admin_approved_at: string | null;
  reason: string | null;
  admin_notes: string | null;
  memo_file_path: string | null;
  created_at: string;
  updated_at: string;
}
