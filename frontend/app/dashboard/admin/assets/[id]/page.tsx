import { use } from 'react';
import { AssetDetail } from '@/components/assets/AssetDetail';

interface Props {
  params: Promise<{ id: string }>;
}

export default function AdminAssetDetailPage({ params }: Props) {
  const { id } = use(params);
  return <AssetDetail assetId={id} isAdmin backUrl="/dashboard/admin/assets" />;
}
