export type AdminRole = 'admin' | 'super_admin';
export type AdminStatus = 'active' | 'inactive' | 'suspended';

export interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  role: AdminRole;
  status: AdminStatus;
  permissions: string[];
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AdminUserSummary {
  id: string;
  email: string;
  fullName: string;
  role: AdminRole;
  status: AdminStatus;
  activeSessions: number;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AdminAuditEntry {
  id: string;
  actorAdminId?: string | null;
  actorLabel: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  ipAddress?: string | null;
  createdAt: string;
}

export interface CurrencySubtotal {
  currency: string;
  amount: string;
  orderCount: number;
  containsOnlyDemo: boolean;
}

export interface AdminOrderSummary {
  reference: string;
  contactName: string;
  contactEmail?: string;
  status: string;
  paymentStatus: string;
  currency: string;
  itemsSubtotal: string;
  fulfilmentMethod: string;
  countryCode: string | null;
  containsDemoItems: boolean;
  itemCount: number;
  createdAt: string;
}

export interface AdminProductSnapshot {
  id: string;
  slug: string;
  name: string;
  categoryName: string;
  groupName?: string | null;
  currency: string;
  basePrice: string;
  isPublished: boolean;
  isDemo: boolean;
  variantCount: number;
  stockUnits: number;
  updatedAt?: string;
}

export interface AdminDivisionStatus {
  key: 'store' | 'hotels' | 'apartments';
  name: string;
  operationalStatus: 'demo_catalogue' | 'showcase_only';
  label: string;
  summary: string;
}

export interface AdminOverviewData {
  store: {
    products: {
      total: number;
      published: number;
      drafts: number;
      demoCount: number;
    };
    variants: {
      total: number;
      inStock: number;
      lowStock: number;
      outOfStock: number;
      totalUnits: number;
    };
    categories: {
      groups: number;
      leaf: number;
    };
    carts: {
      activeCarts: number;
      cartsWithItems: number;
    };
    fulfilmentMethodsEnabled: number;
    orders: {
      total: number;
      pendingReview: number;
      confirmed: number;
      fulfilled: number;
      cancelled: number;
      demoOrders: number;
      requestedSubtotalsByCurrency: CurrencySubtotal[];
    };
  };
  recentOrders: AdminOrderSummary[];
  catalogueSnapshot: AdminProductSnapshot[];
  divisions: AdminDivisionStatus[];
  auditAccess: boolean;
  recentAudit: AdminAuditEntry[];
  generatedAt: string;
}

export interface AdminStoreSummaryData {
  products: AdminProductSnapshot[];
  orders: AdminOrderSummary[];
  fulfilmentMethods: {
    code: string;
    label: string;
    requiresAddress: boolean;
    isEnabled: boolean;
  }[];
}
