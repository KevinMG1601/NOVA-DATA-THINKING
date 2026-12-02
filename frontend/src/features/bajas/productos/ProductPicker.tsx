import { useMemo, useState } from 'react';
import type { Product } from '@/types';
import { formatCOP } from '@/utils/money';

interface ProductPickerProps {
  products: Product[];
  productId: string;
  customName: string;
  unit: 'kg' | 'unidad';
  quantity: string;
  onProduct: (id: string) => void;
  onCustomName: (name: string) => void;
  onUnit: (unit: 'kg' | 'unidad') => void;
  onQuantity: (value: string) => void;
}

function matchesQuery(haystack: string, query: string): boolean {
  const needle = query.trim().normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
  if (!needle) return true;
  const hay = haystack.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
  return hay.includes(needle);
}

export function ProductPicker({
  products,
  productId,
  customName,
  unit,
  quantity,
  onProduct,
  onCustomName,
  onUnit,
  onQuantity,
}: ProductPickerProps) {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'catalog' | 'custom'>(customName && !productId ? 'custom' : 'catalog');
  const useCustom = mode === 'custom';
  const catalog = useMemo(() => products.filter((item) => item.active), [products]);
  const filtered = catalog.filter((item) => matchesQuery(item.name, query));
  const product = catalog.find((item) => item.id === productId);
  const price = useCustom ? 0 : (unit === 'kg' ? product?.price_kg_cents : product?.price_unit_cents);
  const qty = Number(quantity || 0);
  const estimate = price && qty ? Math.round(price * qty) : 0;

  function chooseCatalog() {
    setMode('catalog');
    onCustomName('');
    setQuery('');
  }

  function chooseCustom() {
    setMode('custom');
    onProduct('');
    setQuery('');
  }

  return (
    <>
      <div className="choice-switch full" role="group" aria-label="Tipo de producto">
        <button type="button" className={useCustom ? '' : 'active'} onClick={chooseCatalog}>
          Producto creado
        </button>
        <button type="button" className={useCustom ? 'active' : ''} onClick={chooseCustom}>
          Producto nuevo
        </button>
      </div>
      {useCustom ? (
        <label className="field full">
          Nombre del producto
          <input
            value={customName}
            onChange={(event) => onCustomName(event.target.value)}
            required
            maxLength={150}
            placeholder="Escribe el nombre"
          />
        </label>
      ) : (
        <div className="stack full">
          <label className="field">
            Buscar producto
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Escribe para buscar…"
            />
          </label>
          <div className="check-list">
            {filtered.length ? filtered.map((item) => (
              <label className={`check-row${productId === item.id ? ' selected' : ''}`} key={item.id}>
                <input
                  type="radio"
                  name="baja-product"
                  checked={productId === item.id}
                  onChange={() => {
                    onProduct(item.id);
                    onCustomName('');
                  }}
                />
                <span>
                  <b>{item.name}</b>
                  <small>
                    {[
                      item.price_unit_cents ? `${formatCOP(item.price_unit_cents)} / unidad` : 'Unidad por configurar',
                      item.price_kg_cents ? `${formatCOP(item.price_kg_cents)} / kg` : 'Kg por configurar',
                    ].join(' · ')}
                  </small>
                </span>
              </label>
            )) : <p className="help">{catalog.length ? 'No hay productos que coincidan con esa búsqueda.' : 'Aún no hay productos activos.'}</p>}
          </div>
        </div>
      )}
      <label className="field">
        Reportar por
        <select value={unit} onChange={(event) => onUnit(event.target.value as 'kg' | 'unidad')}>
          <option value="unidad">Cantidad de unidades</option>
          <option value="kg">Peso en kilogramos</option>
        </select>
      </label>
      <label className="field">
        Cantidad o peso
        <input type="number" required min={unit === 'kg' ? '0.001' : '1'} step={unit === 'kg' ? '0.001' : '1'} value={quantity} onChange={(event) => onQuantity(event.target.value)} />
      </label>
      <div className="note full">
        {useCustom
          ? 'Se creará el producto con este nombre. La ingeniera puede ponerle precio después; esta baja queda en 0 si aún no hay precio.'
          : price
            ? `${formatCOP(price)} por ${unit === 'kg' ? 'kg' : 'unidad'} · Total estimado: ${formatCOP(estimate)}`
            : 'La ingeniera debe configurar el precio de esta unidad. Puedes reportar igual; el valor quedará en 0.'}
      </div>
    </>
  );
}
