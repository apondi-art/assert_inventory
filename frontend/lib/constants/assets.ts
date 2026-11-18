import { AssetCondition, AssetVerificationStatus } from '../types';

/**
 * Asset condition status colors for badges
 */
export const conditionColors: Record<AssetCondition, { bg: string; text: string; label: string }> = {
  good: { bg: 'bg-green-100', text: 'text-green-800', label: 'Good' },
  fair: { bg: 'bg-yellow-100', text: 'text-yellow-800', label: 'Fair' },
  poor: { bg: 'bg-orange-100', text: 'text-orange-800', label: 'Poor' },
  condemned: { bg: 'bg-red-100', text: 'text-red-800', label: 'Condemned' },
};

/**
 * Asset verification status colors and labels
 */
export const verificationColors: Record<AssetVerificationStatus, { bg: string; text: string; label: string }> = {
  pending: { bg: 'bg-gray-100', text: 'text-gray-800', label: 'Pending' },
  dept_verified: { bg: 'bg-blue-100', text: 'text-blue-800', label: 'Dept Verified' },
  verified: { bg: 'bg-green-100', text: 'text-green-800', label: 'Verified' },
};

/**
 * Asset lifecycle status colors
 */
export const lifecycleColors: Record<string, { bg: string; text: string; label: string }> = {
  active: { bg: 'bg-emerald-100', text: 'text-emerald-800', label: 'Active' },
  disposed: { bg: 'bg-slate-100', text: 'text-slate-800', label: 'Disposed' },
  retired: { bg: 'bg-red-100', text: 'text-red-800', label: 'Retired' },
  maintenance: { bg: 'bg-amber-100', text: 'text-amber-800', label: 'Maintenance' },
};
