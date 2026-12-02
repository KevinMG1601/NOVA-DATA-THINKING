import { Outlet } from 'react-router-dom';
import { Toast } from '@/components/Toast';

export function AuthLayout() {
  return (
    <>
      <Outlet />
      <Toast />
    </>
  );
}
