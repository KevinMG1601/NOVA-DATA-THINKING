import { useEffect, useState, type FormEvent } from 'react';
import { isDemoMode } from '@/context/AuthContext';
import { changePassword } from '@/services/authService';
import { Modal } from '@/components/Modal';
import { PasswordField } from '@/components/PasswordField';

export function ChangePasswordModal({
  open,
  onClose,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setError('');
      setBusy(false);
    }
  }, [open]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const current = String(form.get('current') || '');
    const next = String(form.get('next') || '');
    const confirm = String(form.get('confirm') || '');
    setError('');
    if (isDemoMode()) {
      setError('En la demo no se cambia la contraseña.');
      return;
    }
    if (next.length < 6) {
      setError('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (next !== confirm) {
      setError('La confirmación no coincide.');
      return;
    }
    if (next === current) {
      setError('La nueva contraseña debe ser distinta a la actual.');
      return;
    }
    setBusy(true);
    try {
      await changePassword(current, next);
      onChanged();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No fue posible cambiar la contraseña.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Cambiar contraseña" onClose={onClose}>
      <form className="stack" onSubmit={(event) => void submit(event)}>
        <p className="help">La contraseña se actualiza en tu cuenta de Firebase. Quienes ya la conocían dejarán de poder entrar.</p>
        <PasswordField name="current" required autoComplete="current-password" label="Contraseña actual" />
        <PasswordField name="next" required minLength={6} autoComplete="new-password" label="Nueva contraseña" />
        <PasswordField name="confirm" required minLength={6} autoComplete="new-password" label="Confirmar nueva contraseña" />
        {error ? <div className="error">{error}</div> : null}
        <div className="actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
          <button className="btn btn-primary" type="submit" disabled={busy}>Guardar contraseña</button>
        </div>
      </form>
    </Modal>
  );
}
