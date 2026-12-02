import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { queryKeys } from '@/app/queryClient';
import { notificationService } from '@/services/notificationService';
import { can, ROLE_LABELS } from '@/utils/roles';
import { navLinks } from '@/utils/routeAccess';
import { arrangeNav, navGroupMatches } from '@/utils/navGroups';
import { BrandLockup } from '@/components/BrandLockup';
import { NavIcon } from '@/components/NavIcon';
import { SIDEBAR_KEY } from '@/config/constants';
import { ThemeToggle } from '@/components/ThemeToggle';
import { ChangePasswordModal } from '@/components/ChangePasswordModal';

interface SidebarProps {
  open: boolean;
  collapsed: boolean;
  onNavigate: () => void;
  onToggleCollapsed: () => void;
}

const links = navLinks();

function branchCode(name?: string) {
  if (!name) return 'TO';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export function readSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === '1';
  } catch {
    return false;
  }
}

export function Sidebar({ open, collapsed, onNavigate, onToggleCollapsed }: SidebarProps) {
  const { role, branches, profile, activeBranchId, setActiveBranchId, logout } = useAuth();
  const { push } = useToast();
  const { data: notifications = [] } = useQuery({
    queryKey: queryKeys.notifications,
    queryFn: notificationService.list,
  });
  const unread = notifications.filter((item) => !item.read).length;
  const [menuOpen, setMenuOpen] = useState(false);
  const [branchOpen, setBranchOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [groupOpen, setGroupOpen] = useState<Record<string, boolean>>({});
  const location = useLocation();
  const menuRef = useRef<HTMLDivElement>(null);
  const branchRef = useRef<HTMLDivElement>(null);
  const initials = (profile?.name || '?').slice(0, 2).toUpperCase();
  const activeBranch = branches.find((branch) => branch.id === activeBranchId);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [collapsed]);

  useEffect(() => {
    function onPointer(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
      if (!branchRef.current?.contains(event.target as Node)) setBranchOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        setBranchOpen(false);
      }
    }
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <aside className={`sidebar ${open ? 'open' : ''} ${collapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-brand">
        <BrandLockup compact={collapsed} />
        <button
          type="button"
          className="sidebar-collapse"
          onClick={onToggleCollapsed}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expandir menú' : 'Contraer menú'}
          title={collapsed ? 'Expandir menú' : 'Contraer menú'}
        >
          {collapsed ? '»' : '«'}
        </button>
      </div>

      <div className="sidebar-branch" ref={branchRef}>
        {collapsed ? <span className="sr-only">Sede activa</span> : <span>Sede</span>}
        {branches.length > 1 ? (
          <>
            <button
              type="button"
              className="sidebar-branch-trigger"
              aria-haspopup="listbox"
              aria-expanded={branchOpen}
              aria-label="Sede activa"
              title={activeBranch?.name || 'Todas las sedes'}
              onClick={() => setBranchOpen((open) => !open)}
            >
              {collapsed ? (
                <span className="sidebar-branch-compact">
                  <NavIcon name="pin" />
                  <span>{branchCode(activeBranch?.name)}</span>
                </span>
              ) : (activeBranch?.name || 'Todas')}
            </button>
            {branchOpen ? (
              <div className="sidebar-branch-menu" role="listbox" aria-label="Sedes">
                <button
                  type="button"
                  role="option"
                  aria-selected={!activeBranchId}
                  onClick={() => {
                    setActiveBranchId('');
                    setBranchOpen(false);
                  }}
                >
                  Todas
                </button>
                {branches.map((branch) => (
                  <button
                    key={branch.id}
                    type="button"
                    role="option"
                    aria-selected={activeBranchId === branch.id}
                    onClick={() => {
                      setActiveBranchId(branch.id);
                      setBranchOpen(false);
                    }}
                  >
                    {branch.name}
                  </button>
                ))}
              </div>
            ) : null}
          </>
        ) : (
          <b title={activeBranch?.name || 'Sin sede'}>
            {collapsed ? (
              <span className="sidebar-branch-compact">
                <NavIcon name="pin" />
                <span>{branchCode(activeBranch?.name) || '—'}</span>
              </span>
            ) : (activeBranch?.name || 'Sin sede')}
          </b>
        )}
      </div>

      <nav>
        {arrangeNav(links.filter((link) => !link.roles || can(role ?? undefined, ...link.roles))).map((entry) => {
          if (entry.kind === 'link' || collapsed) {
            const items = entry.kind === 'link' ? [entry.link] : entry.links;
            return items.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/app'}
                className={({ isActive }) => isActive ? 'active' : ''}
                onClick={onNavigate}
                title={collapsed ? link.label : undefined}
              >
                <span className="nav-item">
                  <span className="nav-icon-wrap">
                    <NavIcon name={link.icon} />
                    {collapsed && link.to === '/app/notificaciones' && unread ? (
                      <span className="nav-count">{unread > 9 ? '9+' : unread}</span>
                    ) : null}
                  </span>
                  {collapsed ? <span className="sr-only">{link.label}</span> : link.label}
                </span>
                {!collapsed && link.to === '/app/notificaciones' && unread ? (
                  <span className="nav-count">{unread}</span>
                ) : null}
              </NavLink>
            ));
          }
          const paths = entry.links.map((link) => link.to);
          const parent = entry.links[0];
          if (!parent) return null;
          const here = navGroupMatches(location.pathname, paths);
          const openGroup = groupOpen[entry.id] ?? here;
          return (
            <div className="nav-group" key={entry.id}>
              <button
                type="button"
                className={here ? 'active' : ''}
                aria-expanded={openGroup}
                onClick={() => setGroupOpen((current) => ({ ...current, [entry.id]: !(current[entry.id] ?? here) }))}
              >
                <span className="nav-item">
                  <span className="nav-icon-wrap"><NavIcon name={parent.icon} /></span>
                  {entry.label}
                </span>
                <span className={`nav-chevron ${openGroup ? 'open' : ''}`} aria-hidden="true" />
              </button>
              {openGroup ? (
                <div className="nav-group-children">
                  {entry.links.map((link) => (
                    <NavLink
                      key={link.to}
                      to={link.to}
                      className={({ isActive }) => isActive ? 'active' : ''}
                      onClick={onNavigate}
                    >
                      <span className="nav-item">
                        <span className="nav-icon-wrap"><NavIcon name={link.icon} /></span>
                        {link.label}
                      </span>
                    </NavLink>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </nav>

      <div className="side-foot">
        <div className="profile-menu" ref={menuRef}>
          <button
            type="button"
            className="profile-trigger"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            title={collapsed ? profile?.name : undefined}
            onClick={() => setMenuOpen((value) => !value)}
          >
            <span className="avatar" aria-hidden="true">{initials}</span>
            {collapsed ? <span className="sr-only">{profile?.name}</span> : (
              <div className="topbar-user">
                {profile?.name}
                <small>{role ? ROLE_LABELS[role] : ''}</small>
              </div>
            )}
          </button>
          {menuOpen ? (
            <div className="profile-dropdown" role="menu">
              <div className="profile-dropdown-meta">
                <b>{profile?.name}</b>
                <small>{role ? ROLE_LABELS[role] : ''}{activeBranch ? ` · ${activeBranch.name}` : branches.length > 1 ? ' · Todas' : ''}</small>
              </div>
              <div className="profile-dropdown-theme">
                <ThemeToggle />
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setPasswordOpen(true);
                }}
              >
                Cambiar contraseña
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  void logout();
                }}
              >
                Cerrar sesión
              </button>
            </div>
          ) : null}
        </div>
      </div>
      <ChangePasswordModal
        open={passwordOpen}
        onClose={() => setPasswordOpen(false)}
        onChanged={() => push('Contraseña actualizada.')}
      />
    </aside>
  );
}
