import { useMemo, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Header } from '@/components/Header';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Sidebar, readSidebarCollapsed } from '@/components/Sidebar';
import { Toast } from '@/components/Toast';
import { UpdateBanner } from '@/components/UpdateBanner';
import { useAuth } from '@/context/AuthContext';
import { useForegroundPush } from '@/hooks/usePushNotifications';
import { useMediaQuery } from '@/hooks/useMediaQuery';

const titles: Record<string, string> = {
  '/app': 'Resumen de operación',
  '/app/cuadres': 'Cuadres de caja',
  '/app/cuadres/nuevo': 'Nuevo cuadre',
  '/app/bajas': 'Reporte de bajas',
  '/app/bajas/nueva': 'Nueva baja',
  '/app/gastos': 'Gastos de caja',
  '/app/gastos/nuevo': 'Registrar gasto',
  '/app/reportes': 'Reportes',
  '/app/notificaciones': 'Notificaciones',
  '/app/admin': 'Usuarios y sedes',
  '/app/sistema': 'Servidor',
  '/app/sistema/epico': 'Integración Epico',
  '/app/ventas-epico': 'Venta comparativa',
  '/app/productos': 'Productos y precios',
};

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readSidebarCollapsed);
  const location = useLocation();
  const { config } = useAuth();
  const mobile = useMediaQuery('(max-width: 860px)');
  useForegroundPush();
  const title = useMemo(() => {
    const mapped = titles[location.pathname];
    if (mapped) return mapped;
    if (location.pathname.startsWith('/app/reportes')) return 'Reportes';
    if (location.pathname.startsWith('/app/cuadres/')) return 'Detalle de cuadre';
    if (location.pathname.startsWith('/app/bajas/')) return 'Detalle de baja';
    return 'Carbones';
  }, [location.pathname]);

  const wizard = location.pathname === '/app/cuadres/nuevo';

  return (
    <div className={`shell ${collapsed && !mobile ? 'shell-collapsed' : ''}${wizard ? ' shell-wizard' : ''}`}>
      {menuOpen ? <button type="button" className="backdrop" aria-label="Cerrar menú" onClick={() => setMenuOpen(false)} /> : null}
      <Sidebar
        open={menuOpen}
        collapsed={!mobile && collapsed}
        onNavigate={() => setMenuOpen(false)}
        onToggleCollapsed={() => setCollapsed((value) => !value)}
      />
      <div className="main">
        {mobile ? <Header title={title} onMenu={() => setMenuOpen(true)} /> : null}
        <UpdateBanner />
        <OfflineBanner />
        <div className="content">
          {config?.demo ? (
            <div className="demo-banner">
              <span>ENTORNO DE PRUEBA · Datos locales de demostración</span>
              <span>Sin conexión a la operación real</span>
            </div>
          ) : null}
          <Outlet />
        </div>
      </div>
      <Toast />
    </div>
  );
}
