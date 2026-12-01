export type RoleCode = "HAMU" | "AMUO" | "DACO" | "DASO" | "VAL" | "MSK" | "DSK" | "CUST" | "PROC" | "FACC" | "IA" | "DF" | "CECM" | "GOV" | "ICT";

export interface MeRole {
  role: RoleCode;
  name: string;
  scopeType: string;
  scopeIds: string[];
  actingForName: string | null;
}
export interface Me {
  user: { id: string; email: string; fullName: string; mfaEnabled: boolean; homeUnitId: string | null; roles: MeRole[] };
  permissions: string[];
  pending: "mfa" | "mfa_enrol" | "password" | null;
  stepUpValid: boolean;
  mfaRequired: boolean;
}

export interface Page<T> {
  data: T[];
  page: number;
  pageSize: number;
  total: number;
  pages: number;
}

export interface OrgUnit {
  id: string;
  parent_id: string | null;
  kind: string;
  unit_type: string | null;
  code: string;
  name: string;
  is_main_store: boolean;
  active: boolean;
  row_version: number;
}

export interface UserRow {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  personal_no: string | null;
  job_title: string | null;
  status: "pending" | "active" | "locked" | "deactivated";
  mfa_enabled: boolean;
  last_login_at: string | null;
  home_unit_id: string | null;
  row_version: number;
  locked_until: string | null;
  roles: { role: RoleCode; scopeType: string; scopeIds: string[] }[];
}

export interface NotificationRow {
  id: string;
  title: string;
  body: string;
  link: string | null;
  event_type: string;
  read_at: string | null;
  created_at: string;
}

export interface InstanceStep {
  id: string;
  seq: number;
  name: string;
  actionKind: string;
  roles: string[];
  slaHours: number;
  canReturn: boolean;
  esignRequired: boolean;
  status: "done" | "open" | "waiting";
  eligible: { id: string; name: string }[];
  openedAt: string | null;
  dueAt: string | null;
}
export interface TimelineEntry {
  id: string;
  at: string;
  action: string;
  comment: string | null;
  userId: string;
  userName: string | null;
  actingForName: string | null;
  signature: string | null;
}
export interface WorkflowInstance {
  id: string;
  documentType: string;
  documentId: string;
  documentNo: string | null;
  title: string | null;
  state: string;
  routeName: string;
  routeVersion: number;
  currentSeq: number | null;
  initiatorId: string;
  initiatorName: string;
  departmentId: string | null;
  amount: string | null;
  postError: string | null;
  startedAt: string;
  finishedAt: string | null;
  slaPaused: boolean;
  steps: InstanceStep[];
  timeline: TimelineEntry[];
  documentTypeName?: string;
  /** Where the document's supporting files are filed (owner type for /attachments), when it has any. */
  attachmentOwnerType?: string | null;
  /** What is being approved, supplied by the document's module. */
  document?: { details: { label: string; value: string }[]; lines: { columns: string[]; rows: string[][] } | null } | null;
}

export interface DatasetColumn {
  key: string;
  label: string;
  type: "text" | "number" | "money" | "date" | "datetime" | "enum" | "boolean" | "relation" | "json";
  enumValues?: string[];
  filterable: boolean;
  sortable: boolean;
  groupable: boolean;
  ops: string[];
  masked: boolean;
  /** How the filter bar asks for a value. */
  filterKind: "choices" | "date" | "range" | "text" | "none";
}
export interface DatasetDef {
  key: string;
  label: string;
  module: string;
  description?: string;
  defaultColumns: string[];
  defaultSort?: { field: string; dir: "asc" | "desc" }[];
  dateFields: string[];
  searchable: boolean;
  supportsAsAt: boolean;
  link?: string;
  /** Columns offered as filter buttons above the list. */
  mainFilters: string[];
  columns: DatasetColumn[];
}
export interface QueryFilter {
  field: string;
  op: string;
  value?: unknown;
}
export interface QueryState {
  dataset: string;
  columns?: string[];
  filters: QueryFilter[];
  search?: string;
  as_at?: string;
  sort?: { field: string; dir: "asc" | "desc" }[];
  page: number;
  page_size: number;
}
export interface QueryResult {
  dataset: string;
  columns: { key: string; label: string; type: string; width?: number }[];
  rows: Record<string, any>[];
  total: number;
  totals: Record<string, string>;
  page: number;
  pageSize: number;
  pages: number;
  link?: string;
}
