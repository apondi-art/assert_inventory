import { downloadFrom } from "@/lib/api";

export type ExportFormat = "csv" | "xlsx" | "pdf";
export type Orientation = "portrait" | "landscape";
export const FORMATS: { value: ExportFormat; label: string }[] = [{ value: "xlsx", label: "Excel" }, { value: "csv", label: "CSV" }, { value: "pdf", label: "PDF" }];
export const formatLabel = (format: string) => FORMATS.find((f) => f.value === format)?.label ?? format.toUpperCase();

export const NO_APPROVER = "Nobody can approve this yet. The Head of AMU has been told and will assign someone.";

export interface ExportRequest {
  id: string;
  requestNo: string | null;
  dataset: string;
  datasetLabel: string;
  format: ExportFormat;
  /** PDF page; null for the other formats. */
  orientation: Orientation | null;
  purpose: string;
  rows: number;
  status: "preparing" | "in_approval" | "ready" | "returned" | "rejected" | "cancelled" | "failed" | "expired";
  releasedBy: string | null;
  instanceId: string | null;
  waitingOn: string | null;
  /** In approval, but nobody is eligible until the Head of AMU assigns someone. */
  noApprover: boolean;
  decisionNote: string | null;
  error: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export const downloadRequest = (r: ExportRequest) => downloadFrom(`/reporting/export-requests/${r.id}/download`, { fallbackName: `${r.dataset}.${r.format}` });

/** The first rows of the file as it would come out: one of the three, by format. */
export interface SampleFile {
  text?: string;
  pdf?: string;
  sheets?: { name: string; rows: string[][] }[];
}

export interface ExportPreview {
  columns: { key: string; label: string; type: string }[];
  total: number;
  /** How many rows the sample holds. */
  shown: number;
  totals: Record<string, string>;
  personalData: boolean;
  /** Name of the download rule that releases it without approval. */
  released: string | null;
  approval: { name: string; roles: string[] }[];
  /** The person's departments, when they have more than one to choose between. */
  departments: { id: string; name: string }[];
  departmentId: string | null;
  /** Approval is needed and the department that decides who approves is not chosen yet. */
  needsDepartment: boolean;
  orientation: Orientation;
  /** What the page would be if the person did not choose. */
  defaultOrientation: Orientation;
  file: SampleFile;
}
