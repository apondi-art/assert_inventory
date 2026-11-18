import { use } from 'react';
import { AssetDetail } from '@/components/assets/AssetDetail';

interface Props {
  params: Promise<{ id: string }>;
}

export default function UserAssetDetailPage({ params }: Props) {
  const { id } = use(params);
  return <AssetDetail assetId={id} backUrl="/dashboard/user/assets" />;
}
