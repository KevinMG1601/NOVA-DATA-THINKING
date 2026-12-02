interface HeaderProps {
  title: string;
  onMenu: () => void;
}

export function Header({ title, onMenu }: HeaderProps) {
  return (
    <header className="topbar topbar-mobile">
      <div className="topbar-start">
        <button type="button" className="btn btn-secondary menu-toggle" onClick={onMenu} aria-label="Abrir menú">
          <span className="hamburger" aria-hidden="true" />
        </button>
        <h1 className="topbar-title">{title}</h1>
      </div>
    </header>
  );
}
