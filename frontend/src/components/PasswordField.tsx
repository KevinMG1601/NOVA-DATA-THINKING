import { useState, type InputHTMLAttributes } from 'react';

interface PasswordFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
}

export function PasswordField({ label, className, id, ...props }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const inputId = id ?? props.name ?? 'password';
  return (
    <label className={className ?? 'field'} htmlFor={inputId}>
      {label}
      <span className="password-field">
        <input id={inputId} {...props} type={visible ? 'text' : 'password'} />
        <button
          type="button"
          className="password-toggle"
          onClick={() => setVisible((open) => !open)}
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          aria-pressed={visible}
          title={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        >
          {visible ? (
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M3 3l18 18M10.6 10.6A3 3 0 0 0 12 15a3 3 0 0 0 2.5-4.4M9.9 5.1A10.8 10.8 0 0 1 12 5c5.5 0 9.5 4.5 10.5 7-.4.9-1.2 2.2-2.5 3.4M6.1 6.1C4 7.6 2.6 9.6 1.5 12 2.5 14.5 6.5 19 12 19c1.4 0 2.7-.3 3.9-.8" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M1.5 12C2.5 9.5 6.5 5 12 5s9.5 4.5 10.5 7c-1 2.5-5 7-10.5 7S2.5 14.5 1.5 12Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          )}
        </button>
      </span>
    </label>
  );
}
