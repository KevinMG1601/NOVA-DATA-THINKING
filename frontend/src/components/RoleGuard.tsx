import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import type { Role } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { can } from '@/utils/roles';
import { ErrorState } from '@/components/ErrorState';

interface RoleGuardProps {
  roles: Role[];
  children: ReactNode;
  fallback?: 'hide' | 'redirect' | 'message';
}

export function RoleGuard({ roles, children, fallback = 'message' }: RoleGuardProps) {
  const { role } = useAuth();
  if (can(role ?? undefined, ...roles)) return children;
  if (fallback === 'hide') return null;
  if (fallback === 'redirect') return <Navigate to="/app" replace />;
  return <ErrorState title="Sin acceso" message="Tu rol no tiene permiso para esta pantalla. La autorización real la confirma el servidor." />;
}
