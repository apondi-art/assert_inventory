import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import { AxiosError } from "axios"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const ERROR_MESSAGES: Record<string, string> = {
  'User is not a staff member': 'Your account does not have a staff profile. Please contact your administrator.',
  'Complaint not found': 'This complaint could not be found. It may have been deleted.',
  'Committee member not found': 'The committee member could not be found. Please refresh and try again.',
  "Cannot resolve complaint in status: submitted": 'This complaint must be reviewed before it can be resolved.',
  "Cannot resolve complaint in status: resolved": 'This complaint has already been resolved.',
  "Cannot resolve complaint in status: closed": 'This complaint is already closed and cannot be resolved again.',
  "Cannot close complaint in status: submitted": 'This complaint must be resolved before it can be closed.',
  "Cannot close complaint in status: closed": 'This complaint is already closed.',
  'At least one resolution document is required before resolving a complaint': 'Please upload at least one resolution document before marking this complaint as resolved.',
  'Access denied. Complaint Officer or Admin role required.': 'You do not have permission to manage complaints. Contact your administrator.',
  'Only admins can restore complaints': 'Only administrators can restore deleted complaints.',
  'Category already exists': 'A category with this name already exists.',
  'Only admins or complaint officers can create categories': 'Only administrators or complaint officers can create categories.',
  'Only admins can update categories': 'Only administrators can update categories.',
  'Only admins can delete categories': 'Only administrators can delete categories.',
  'No file uploaded': 'Please select a file to upload.',
  'Invalid complaint ID': 'The complaint ID is invalid.',
  'Invalid attachment ID': 'The attachment ID is invalid.',
  'Invalid member index': 'The committee member index is invalid.',
};

export function getErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (err instanceof AxiosError) {
    const serverMessage = err.response?.data?.error || err.response?.data?.message;
    if (serverMessage && typeof serverMessage === 'string') {
      return ERROR_MESSAGES[serverMessage] || serverMessage;
    }
    if (err.response?.status === 401) return 'Your session has expired. Please log in again.';
    if (err.response?.status === 403) return 'You do not have permission to perform this action.';
    if (err.response?.status === 404) return 'The requested resource was not found.';
    if (err.response?.status === 413) return 'The file you are trying to upload is too large.';
    if (err.response?.status === 429) return 'Too many requests. Please wait a moment and try again.';
    if (err.response?.status && err.response?.status >= 500) return 'A server error occurred. Please try again later.';
    return fallback;
  }

  if (err instanceof Error) {
    return ERROR_MESSAGES[err.message] || (err.message.includes(' ') ? err.message : fallback);
  }

  if (typeof err === 'string') {
    return ERROR_MESSAGES[err] || (err.includes(' ') ? err : fallback);
  }

  return fallback;
}
