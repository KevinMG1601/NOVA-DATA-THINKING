import { apiClient } from '@/services/apiClient';
import type { Branch, Employee, EmployeeImportResult, Product, ProductImportResult, Role, UserProfile } from '@/types';

export const userService = {
  list: () => apiClient<UserProfile[]>('/api/users'),
  save: (payload: {
    id?: string;
    uid?: string;
    email?: string;
    password?: string;
    name: string;
    role: Role;
    branches: string[];
    active: boolean;
  }) => apiClient<UserProfile>('/api/catalog/users', { method: 'POST', body: JSON.stringify(payload) }),
  remove: (id: string) =>
    apiClient<{ ok: boolean; id: string }>(`/api/catalog/users/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export const catalogService = {
  branches: () => apiClient<Branch[]>('/api/branches'),
  employees: () => apiClient<Employee[]>('/api/employees'),
  products: () => apiClient<Product[]>('/api/products'),
  saveBranch: (payload: { id?: string; name: string }) =>
    apiClient<Branch>('/api/catalog/branches', { method: 'POST', body: JSON.stringify(payload) }),
  saveEmployee: (payload: {
    id?: string;
    name: string;
    branch: string;
    document: string;
    siigo_contract: string;
    job?: string;
    zone?: 'Cocina' | 'Servicio';
    active: boolean;
  }) => apiClient<Employee>('/api/catalog/employees', { method: 'POST', body: JSON.stringify(payload) }),
  importEmployees: (csv: string) =>
    apiClient<EmployeeImportResult>('/api/catalog/employees/import', { method: 'POST', body: JSON.stringify({ csv }) }),
  saveProduct: (payload: {
    id?: string;
    name: string;
    price_unit: number | string;
    price_kg: number | string;
    active: boolean;
  }) => apiClient<Product>('/api/catalog/products', { method: 'POST', body: JSON.stringify(payload) }),
  importProducts: (csv: string) =>
    apiClient<ProductImportResult>('/api/catalog/products/import', { method: 'POST', body: JSON.stringify({ csv }) }),
};
