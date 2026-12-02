import { EvidenceGallery } from '@/components/EvidenceGallery';

export function LossEvidence({ id, at, uploadedBy }: { id: string; at?: string; uploadedBy?: string }) {
  return <EvidenceGallery items={[{ id, label: 'Evidencia de la baja', at, uploadedBy }]} />;
}
