'use client';

import { use } from 'react';
import { ProjectDetail } from '@/components/projects';

export default function AdminProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  return (
    <ProjectDetail
      projectId={id}
      isAdmin={true}
      backUrl="/dashboard/admin/projects"
    />
  );
}
