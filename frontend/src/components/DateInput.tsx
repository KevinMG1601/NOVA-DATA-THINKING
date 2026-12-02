import type { InputHTMLAttributes } from 'react';

interface DateInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
}

export function DateInput({ label, className, ...props }: DateInputProps) {
  return (
    <label className={['field', className].filter(Boolean).join(' ')}>
      {label}
      <input type="date" {...props} />
    </label>
  );
}
