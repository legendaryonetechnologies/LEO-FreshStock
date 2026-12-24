import type { ModuleKey, PermissionAction, UserRole } from '@/types/models';

export interface RoleMeta {
  id: UserRole;
  label: string;
  shortLabel: string;
  description: string;
  badgeColor: string;
}

export const ROLES: RoleMeta[] = [
  {
    id: 'owner',
    label: 'Owner / Admin',
    shortLabel: 'Owner',
    description: 'Full access across all branches, approvals, pricing, accounts, settings and backups.',
    badgeColor: 'bg-forest-800 text-limefresh-200',
  },
  {
    id: 'buyer',
    label: 'Produce Buyer',
    shortLabel: 'Buyer',
    description: 'Manages suppliers, produce catalogue specs, receiving lots and purchase accounts.',
    badgeColor: 'bg-emerald-700 text-white',
  },
  {
    id: 'warehouse_supervisor',
    label: 'Warehouse Supervisor',
    shortLabel: 'Supervisor',
    description: 'Inspects incoming lots, manages FEFO inventory, wastage adjustments and dispatch checks.',
    badgeColor: 'bg-limefresh-600 text-forest-950',
  },
  {
    id: 'sales_agent',
    label: 'Sales Agent',
    shortLabel: 'Sales',
    description: 'Creates wholesale orders, checks live available stock, manages buyers and invoices.',
    badgeColor: 'bg-teal-700 text-white',
  },
  {
    id: 'dispatch_clerk',
    label: 'Dispatch Clerk',
    shortLabel: 'Dispatch',
    description: 'Prepares dispatch manifests, vehicle routes, crate issue/return tracking and delivery proof.',
    badgeColor: 'bg-amber-600 text-white',
  },
];

type Matrix = Record<UserRole, Partial<Record<ModuleKey, PermissionAction[]>>>;

const ALL: PermissionAction[] = ['view', 'create', 'edit', 'approve', 'archive', 'export'];

export const PERMISSION_MATRIX: Matrix = {
  owner: {
    dashboard: ['view', 'export'],
    catalogue: ALL,
    receiving: ALL,
    inventory: ALL,
    orders: ALL,
    dispatch: ALL,
    accounts: ALL,
    reports: ['view', 'export'],
    settings: ALL,
  },
  buyer: {
    dashboard: ['view'],
    catalogue: ['view', 'create', 'edit', 'export'],
    receiving: ['view', 'create', 'edit', 'approve', 'export'],
    inventory: ['view', 'export'],
    orders: ['view'],
    dispatch: ['view'],
    accounts: ['view', 'create', 'edit', 'export'],
    reports: ['view', 'export'],
    settings: ['view'],
  },
  warehouse_supervisor: {
    dashboard: ['view'],
    catalogue: ['view', 'edit'],
    receiving: ['view', 'create', 'edit', 'approve', 'export'],
    inventory: ['view', 'create', 'edit', 'approve', 'export'],
    orders: ['view'],
    dispatch: ['view', 'create', 'edit', 'approve', 'export'],
    accounts: ['view'],
    reports: ['view', 'export'],
    settings: ['view'],
  },
  sales_agent: {
    dashboard: ['view'],
    catalogue: ['view'],
    receiving: ['view'],
    inventory: ['view'],
    orders: ['view', 'create', 'edit', 'approve', 'export'],
    dispatch: ['view'],
    accounts: ['view', 'create', 'export'],
    reports: ['view', 'export'],
    settings: ['view'],
  },
  dispatch_clerk: {
    dashboard: ['view'],
    catalogue: ['view'],
    receiving: ['view'],
    inventory: ['view'],
    orders: ['view'],
    dispatch: ['view', 'create', 'edit', 'approve', 'export'],
    accounts: ['view'],
    reports: ['view'],
    settings: ['view'],
  },
};

export function can(role: UserRole, module: ModuleKey, action: PermissionAction): boolean {
  const allowed = PERMISSION_MATRIX[role]?.[module];
  if (!allowed) return false;
  return allowed.includes(action);
}

export function getRoleMeta(role: UserRole): RoleMeta {
  return ROLES.find((r) => r.id === role) ?? ROLES[0];
}
