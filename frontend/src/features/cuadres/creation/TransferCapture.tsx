import { EvidenceUploader } from '@/components/EvidenceUploader';
import { useCashPhotoLimits } from '@/hooks/useCashPhotoLimits';
import { MAX_EVIDENCE_MB } from '@/types';
import { formatCOPGrouped } from '@/utils/money';
import { syncTransferItems, transferItemsTotalCOP, type TransferCaptureItem } from './transferItems';

export function TransferCapture({
  branch,
  items,
  onChange,
}: {
  branch: string;
  items: TransferCaptureItem[];
  onChange: (items: TransferCaptureItem[]) => void;
}) {
  const limits = useCashPhotoLimits();
  const total = transferItemsTotalCOP(items);
  const decorations = items.filter((item) => item.label === 'decoracion').length;

  return (
    <>
      <p className="lead">Sube cada comprobante. El valor y la etiqueta se piden con la foto grande, antes de recortar.</p>
      <EvidenceUploader
        label="Fotos de transferencias"
        dropzone
        branch={branch}
        capture
        captureTransfer
        multiple
        maxFiles={limits.transfer}
        accept="image/png,image/jpeg"
        value={items.map((item) => item.id)}
        onChange={(ids) => onChange(syncTransferItems(items, ids))}
        transferDetails={items}
        onTransferReady={(detail) => onChange(syncTransferItems(
          [...items.filter((item) => item.id !== detail.id), detail],
          [...items.map((item) => item.id).filter((id) => id !== detail.id), detail.id],
        ))}
        help={`Hasta ${limits.transfer} fotos de ${MAX_EVIDENCE_MB} MB. El total es la suma de los valores.`}
      />
      {items.length ? (
        <div className="transfer-total">
          <div>
            <strong>Total de transferencias</strong>
            <small>{items.length} comprobantes - {decorations} decoración</small>
          </div>
          <p><span>$</span><b>{formatCOPGrouped(String(total))}</b></p>
        </div>
      ) : (
        <p className="help">Sin comprobantes el total de transferencias queda en 0.</p>
      )}
    </>
  );
}
