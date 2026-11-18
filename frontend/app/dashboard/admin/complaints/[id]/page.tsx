'use client';

import { use } from 'react';
import { ComplaintDetail } from '@/components/complaints/ComplaintDetail';

export default function AdminComplaintDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  return (
    <ComplaintDetail
      complaintId={id}
      backUrl="/dashboard/admin/complaints"
    />
  );
}
