'use client';

import { use } from 'react';
import { ProjectDetail } from '@/components/projects';

export default function UserProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  return (
    <ProjectDetail
      projectId={id}
      isAdmin={false}
      backUrl="/dashboard/user/projects"
    />
  );
}
