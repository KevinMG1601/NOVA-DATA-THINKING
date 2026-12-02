import { forwardRef, useState, type ChangeEvent, type InputHTMLAttributes } from 'react';
import { formatCOPGrouped, rawCOPFromInput } from '@/utils/money';

interface CurrencyInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'defaultValue'> {
  label: string;
  value?: string;
  defaultValue?: string;
  allowNegative?: boolean;
  help?: string;
}

export const CurrencyInput = forwardRef<HTMLInputElement, CurrencyInputProps>(function CurrencyInput(
  { label, className, value, defaultValue, onChange, onBlur, name, allowNegative = false, help, ...props },
  ref,
) {
  const controlled = value !== undefined;
  const [inner, setInner] = useState(() => rawCOPFromInput(String(defaultValue ?? ''), allowNegative));
  const raw = controlled ? rawCOPFromInput(String(value ?? ''), allowNegative) : inner;

  function commit(next: string) {
    if (!controlled) setInner(next);
    onChange?.({
      target: { name: name ?? '', value: next },
      currentTarget: { name: name ?? '', value: next },
    } as ChangeEvent<HTMLInputElement>);
  }

  return (
    <label className={`field ${className ?? ''}`.trim()}>
      {label}
      <div className="money-input">
        <span className="money-affix" aria-hidden="true">$</span>
        {name ? <input type="hidden" name={name} value={raw === '-' ? '' : raw} /> : null}
        <input
          {...props}
          ref={ref}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          placeholder="0"
          value={formatCOPGrouped(raw)}
          onChange={(event) => commit(rawCOPFromInput(event.target.value, allowNegative))}
          onBlur={onBlur}
        />
      </div>
      {help ? <small>{help}</small> : null}
    </label>
  );
});
