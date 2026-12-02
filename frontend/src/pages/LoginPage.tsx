import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { loginErrorMessage } from '@/services/authService';
import { ROLE_LABELS } from '@/utils/roles';
import { LoadingScreen } from '@/components/LoadingScreen';
import { ErrorState } from '@/components/ErrorState';
import { BrandLockup } from '@/components/BrandLockup';
import { ThemeToggle } from '@/components/ThemeToggle';
import { PasswordField } from '@/components/PasswordField';

export function LoginPage() {
  const { loading, sessionActive, config, login, loginWithDemo } = useAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading) return <LoadingScreen />;
  if (sessionActive) return <Navigate to="/app" replace />;
  if (!config) {
    return <ErrorState message="No se pudo iniciar la aplicación. Recarga la página para reintentar." actionLabel="Recargar" onAction={() => window.location.reload()} />;
  }
  const appConfig = config;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      if (appConfig.demo) await loginWithDemo(String(form.get('profile')));
      else await login(String(form.get('email') ?? '').trim(), String(form.get('password')));
    } catch (error) {
      console.error('Ingreso fallido', error);
      setError(loginErrorMessage(
        error,
        appConfig.demo ? 'No fue posible ingresar con ese perfil.' : 'No fue posible ingresar. Revisa tu correo y contraseña.',
      ));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <div className="login-art">
        <BrandLockup />
        <h1>Carbones y Parrilla.<br />Operación en orden.</h1>
        <p>Cuadres de caja y bajas para el equipo de cada sede.</p>
      </div>
      <div className="login-box">
        <div className="login-theme">
          <ThemeToggle compact />
        </div>
        <form onSubmit={(event) => void submit(event)}>
          <img className="login-wordmark" src="/logo.png" alt="Carbones y Parrilla" />
          <h1>Bienvenido</h1>
          <p>
            {config.demo
              ? 'Prueba los flujos con un perfil de ejemplo. Los datos se guardan únicamente en el entorno local.'
              : 'Ingresa con tu cuenta del restaurante.'}
          </p>
          {config.demo ? (
            <label className="field">Perfil de demostración
              <select name="profile" defaultValue="gerencia">
                {(config.profiles || []).map((profile) => (
                  <option key={profile.id} value={profile.id}>{ROLE_LABELS[profile.role]} · {profile.name}</option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label className="field">Correo electrónico<input name="email" type="email" required autoComplete="username" /></label>
              <PasswordField name="password" required autoComplete="current-password" label="Contraseña" />
            </>
          )}
          {error ? <div className="error">{error}</div> : null}
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {config.demo ? 'Ingresar a la demo' : 'Ingresar'}
          </button>
        </form>
      </div>
    </div>
  );
}
