import { useTheme } from '@/theme/theme';

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  return (
    <div className={`theme-switch${compact ? ' compact' : ''}`} role="group" aria-label="Tema de la aplicación">
      <button
        type="button"
        className={theme === 'light' ? 'active' : ''}
        aria-pressed={theme === 'light'}
        onClick={() => setTheme('light')}
      >
        <SunIcon />
        {compact ? <span className="sr-only">Tema claro</span> : <span>Claro</span>}
      </button>
      <button
        type="button"
        className={theme === 'dark' ? 'active' : ''}
        aria-pressed={theme === 'dark'}
        onClick={() => setTheme('dark')}
      >
        <MoonIcon />
        {compact ? <span className="sr-only">Tema oscuro</span> : <span>Oscuro</span>}
      </button>
    </div>
  );
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <circle cx="12" cy="12" r="4" fill="currentColor" />
      <path fill="currentColor" d="M12 3.2a1 1 0 0 1 1 1V6a1 1 0 1 1-2 0V4.2a1 1 0 0 1 1-1Zm0 12.8a1 1 0 0 1 1 1v1.8a1 1 0 1 1-2 0V17a1 1 0 0 1 1-1Zm8.8-6A1 1 0 0 1 20 12h-1.8a1 1 0 1 1 0-2H20a1 1 0 0 1 .8 1ZM6.8 11a1 1 0 0 1-1 1H4a1 1 0 1 1 0-2h1.8a1 1 0 0 1 1 1Zm11.1-5.3a1 1 0 0 1 0 1.4l-1.3 1.3a1 1 0 1 1-1.4-1.4l1.3-1.3a1 1 0 0 1 1.4 0ZM8.8 15.2a1 1 0 0 1 0 1.4l-1.3 1.3a1 1 0 1 1-1.4-1.4l1.3-1.3a1 1 0 0 1 1.4 0Zm9.6 0 1.3 1.3a1 1 0 1 1-1.4 1.4l-1.3-1.3a1 1 0 1 1 1.4-1.4ZM7.5 5.7 8.8 7A1 1 0 1 1 7.4 8.4L6.1 7.1A1 1 0 0 1 7.5 5.7Z" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path fill="currentColor" d="M15.2 3.1a1 1 0 0 1 1.2 1.4A7.2 7.2 0 1 0 19.5 16a1 1 0 0 1 1.7.9A9.2 9.2 0 1 1 14.3 2.8a1 1 0 0 1 .9.3Z" />
    </svg>
  );
}
