import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      gcTime: 1000 * 60 * 60 * 12,
      retry: 1,
      refetchOnWindowFocus: true,
      networkMode: 'online',
    },
    mutations: {
      networkMode: 'online',
    },
  },
});

export const queryKeys = {
  me: ['me'] as const,
  cash: ['cash'] as const,
  cashDrafts: ['cash', 'drafts'] as const,
  pendingCorrections: ['cash', 'pending-corrections'] as const,
  cashDetail: (id: string) => ['cash', id] as const,
  expenses: ['expenses'] as const,
  losses: ['losses'] as const,
  lossDetail: (id: string) => ['losses', id] as const,
  notifications: ['notifications'] as const,
  pushPreferences: ['push-preferences'] as const,
  products: ['products'] as const,
  users: ['users'] as const,
  employees: ['employees'] as const,
  branches: ['branches'] as const,
  vps: ['system', 'vps'] as const,
  cashPhotoLimits: ['settings', 'cash-photo-limits'] as const,
  epicoDashboard: (date: string) => ['epico', 'dashboard', date] as const,
  epicoRange: (from: string, to: string) => ['epico', 'range', from, to] as const,
  epicoIntegrations: ['epico', 'integrations'] as const,
};
