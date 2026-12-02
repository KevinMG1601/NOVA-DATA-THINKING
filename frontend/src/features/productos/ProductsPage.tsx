import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/app/queryClient';
import { catalogService } from '@/services/userService';
import { formatCOP } from '@/utils/money';
import { CurrencyInput } from '@/components/CurrencyInput';
import { RoleGuard } from '@/components/RoleGuard';
import { PRODUCT_ROLES } from '@/utils/routeAccess';
import { Modal } from '@/components/Modal';
import { useToast } from '@/context/ToastContext';
import type { Product, ProductImportResult } from '@/types';

const PRODUCT_TEMPLATE = 'nombre,precio_unidad,precio_kg,activo\nCostilla,18500,42000,si\n';

export function ProductsPage() {
  return (
    <RoleGuard roles={PRODUCT_ROLES}>
      <ProductsPanel />
    </RoleGuard>
  );
}

function ProductsPanel() {
  const { data: products = [] } = useQuery({ queryKey: queryKeys.products, queryFn: catalogService.products });
  const [editing, setEditing] = useState<Product | null | 'new'>(null);
  const [importOpen, setImportOpen] = useState(false);
  return (
    <div>
      <div className="heading">
        <div>
          <h1>Productos y precios</h1>
          <p>Cada producto tiene precio por unidad y por kilo. Los reportes conservan el precio histórico.</p>
        </div>
        <div className="actions" style={{ marginTop: 0 }}>
          <button type="button" className="btn btn-secondary" onClick={() => setImportOpen(true)}>Subir archivo plano</button>
          <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>+ Nuevo producto</button>
        </div>
      </div>
      <section className="panel">
        <div className="table-wrap product-table">
          <table className="data">
            <thead><tr><th>Producto</th><th>Precio / unidad</th><th>Precio / kg</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.id}>
                  <td data-label="Producto">{product.name}</td>
                  <td data-label="Precio / unidad">{product.price_unit_cents ? formatCOP(product.price_unit_cents) : 'Por configurar'}</td>
                  <td data-label="Precio / kg">{product.price_kg_cents ? formatCOP(product.price_kg_cents) : 'Por configurar'}</td>
                  <td data-label="Estado">{product.active ? 'Activo' : 'Inactivo'}</td>
                  <td><button type="button" className="btn btn-ghost" onClick={() => setEditing(product)}>Editar precios →</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="product-cards">
          {products.map((product) => (
            <article className="product-card" key={product.id}>
              <div>
                <h3>{product.name}</h3>
                <span className={`pill ${product.active ? 'ok' : ''}`}>{product.active ? 'Activo' : 'Inactivo'}</span>
              </div>
              <p><small>Por unidad</small>{product.price_unit_cents ? formatCOP(product.price_unit_cents) : 'Por configurar'}</p>
              <p><small>Por kilogramo</small>{product.price_kg_cents ? formatCOP(product.price_kg_cents) : 'Por configurar'}</p>
              <button type="button" className="btn btn-secondary" onClick={() => setEditing(product)}>Editar precios</button>
            </article>
          ))}
        </div>
      </section>
      <ProductModal product={editing === 'new' ? null : editing} open={editing !== null} onClose={() => setEditing(null)} />
      <ProductImportModal open={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  );
}

function ProductModal({ product, open, onClose }: { product: Product | null; open: boolean; onClose: () => void }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await catalogService.saveProduct({
        id: product?.id,
        name: String(form.get('name')),
        price_unit: String(form.get('price_unit')),
        price_kg: String(form.get('price_kg')),
        active: form.get('active') === 'true',
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.products });
      push('Producto guardado.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
    }
  }
  return (
    <Modal open={open} title={product ? 'Editar producto' : 'Nuevo producto'} onClose={onClose}>
      <form className="stack" key={product?.id ?? 'new'} onSubmit={(event) => void submit(event)}>
        <label className="field">Nombre<input name="name" required maxLength={150} defaultValue={product?.name} /></label>
        <CurrencyInput
          label="Precio por unidad (COP)"
          name="price_unit"
          required
          defaultValue={product?.price_unit_cents ? String(Math.round(product.price_unit_cents / 100)) : ''}
        />
        <CurrencyInput
          label="Precio por kilogramo (COP)"
          name="price_kg"
          required
          defaultValue={product?.price_kg_cents ? String(Math.round(product.price_kg_cents / 100)) : ''}
        />
        <label className="field">Estado
          <select name="active" defaultValue={String(product?.active ?? true)}>
            <option value="true">Activo</option>
            <option value="false">Inactivo</option>
          </select>
        </label>
        {error ? <div className="error">{error}</div> : null}
        <div className="actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cerrar</button>
          <button className="btn btn-primary">Guardar ambos precios</button>
        </div>
      </form>
    </Modal>
  );
}

function ProductImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ProductImportResult | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get('file');
    if (!(file instanceof File) || !file.size) return;
    setBusy(true);
    setError('');
    try {
      const imported = await catalogService.importProducts(await file.text());
      setResult(imported);
      await queryClient.invalidateQueries({ queryKey: queryKeys.products });
      push(`Importación lista: ${imported.created} nuevos, ${imported.updated} actualizados.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo importar.');
    } finally {
      setBusy(false);
    }
  }

  function downloadTemplate() {
    const blob = new Blob([PRODUCT_TEMPLATE], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'productos.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Modal open={open} title="Subir productos" onClose={onClose}>
      <form className="stack" onSubmit={(event) => void submit(event)}>
        <p className="lead">Archivo plano CSV o TXT. Columnas: nombre, precio_unidad, precio_kg y activo.</p>
        <label className="field">
          Archivo
          <input name="file" type="file" accept=".csv,.txt,text/csv,text/plain" required />
        </label>
        <button type="button" className="btn btn-ghost" onClick={downloadTemplate}>Descargar plantilla</button>
        {result ? (
          <div className="note-block">
            <small>Resultado</small>
            <p>{result.created} creados · {result.updated} actualizados</p>
            {result.errors.length ? (
              <ul className="import-errors">
                {result.errors.map((item) => (
                  <li key={`${item.line}-${item.message}`}>Fila {item.line}: {item.message}</li>
                ))}
              </ul>
            ) : <p className="help">Sin errores.</p>}
          </div>
        ) : null}
        {error ? <div className="error">{error}</div> : null}
        <div className="actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cerrar</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Subiendo…' : 'Importar'}</button>
        </div>
      </form>
    </Modal>
  );
}
