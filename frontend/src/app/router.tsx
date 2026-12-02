import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { LoadingScreen } from '@/components/LoadingScreen';
import { AppLayout } from '@/layouts/AppLayout';
import { LoginPage } from '@/pages/LoginPage';
import { NotFoundPage } from '@/pages/NotFoundPage';

const DashboardPage = lazy(() => import('@/pages/DashboardPage').then((module) => ({ default: module.DashboardPage })));
const CashListPage = lazy(() => import('@/features/cuadres/CashListPage').then((module) => ({ default: module.CashListPage })));
const CashCreatePage = lazy(() => import('@/features/cuadres/creation/CashCreatePage').then((module) => ({ default: module.CashCreatePage })));
const CashDetailPage = lazy(() => import('@/features/cuadres/CashDetailPage').then((module) => ({ default: module.CashDetailPage })));
const LowListPage = lazy(() => import('@/features/bajas/LowListPage').then((module) => ({ default: module.LowListPage })));
const LowCreatePage = lazy(() => import('@/features/bajas/creation/LowCreatePage').then((module) => ({ default: module.LowCreatePage })));
const LowDetailPage = lazy(() => import('@/features/bajas/LowDetailPage').then((module) => ({ default: module.LowDetailPage })));
const NotificationsPage = lazy(() => import('@/features/notificaciones/NotificationsPage').then((module) => ({ default: module.NotificationsPage })));
const AdminPage = lazy(() => import('@/features/usuarios/AdminPage').then((module) => ({ default: module.AdminPage })));
const ProductsPage = lazy(() => import('@/features/productos/ProductsPage').then((module) => ({ default: module.ProductsPage })));
const ExpenseListPage = lazy(() => import('@/features/gastos/ExpenseListPage').then((module) => ({ default: module.ExpenseListPage })));
const ExpenseCreatePage = lazy(() => import('@/features/gastos/ExpenseForm').then((module) => ({ default: module.ExpenseCreatePage })));
const ReportsPage = lazy(() => import('@/features/reportes/ReportsPage').then((module) => ({ default: module.ReportsPage })));
const VpsMetricsPage = lazy(() => import('@/features/sistema/VpsMetricsPage').then((module) => ({ default: module.VpsMetricsPage })));
const EpicoSettingsPage = lazy(() => import('@/features/sistema/EpicoSettingsPage').then((module) => ({ default: module.EpicoSettingsPage })));
const EpicoDashboardPage = lazy(() => import('@/features/ventas/EpicoDashboardPage').then((module) => ({ default: module.EpicoDashboardPage })));

export function AppRouter() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/app" element={<DashboardPage />} />
            <Route path="/app/cuadres" element={<CashListPage />} />
            <Route path="/app/cuadres/nuevo" element={<CashCreatePage />} />
            <Route path="/app/cuadres/:id" element={<CashDetailPage />} />
            <Route path="/app/bajas" element={<LowListPage />} />
            <Route path="/app/bajas/nueva" element={<LowCreatePage />} />
            <Route path="/app/bajas/:id" element={<LowDetailPage />} />
            <Route path="/app/gastos" element={<ExpenseListPage />} />
            <Route path="/app/gastos/nuevo" element={<ExpenseCreatePage />} />
            <Route path="/app/reportes" element={<ReportsPage />} />
            <Route path="/app/cierre-dia" element={<Navigate to="/app/reportes" replace />} />
            <Route path="/app/cierre-dia/*" element={<Navigate to="/app/reportes" replace />} />
            <Route path="/app/notificaciones" element={<NotificationsPage />} />
            <Route path="/app/admin" element={<AdminPage />} />
            <Route path="/app/sistema" element={<VpsMetricsPage />} />
            <Route path="/app/sistema/epico" element={<EpicoSettingsPage />} />
            <Route path="/app/ventas-epico" element={<EpicoDashboardPage />} />
            <Route path="/app/productos" element={<ProductsPage />} />
          </Route>
        </Route>
        <Route path="/" element={<Navigate to="/app" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
