import type { ReservationStatus } from '@/lib/stays/types';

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

/** Business settings (GET /api/admin/settings). `canSave` is false until migration 0010 is applied. */
export interface AdminSettings {
  contactEmail: string | null;
  contactPhone: string | null;
  contactWhatsapp: string | null;
  contactAddress: string | null;
  staffAlertEmail: string | null;
  hotelReservationsOpen: boolean;
  apartmentReservationsOpen: boolean;
  primaryCurrency: string;
  lowStockThreshold: number;
  deliveryCharge: string | null;
  taxPercent: string | null;
  canSave: boolean;
  /** False until migration 0011 is applied. */
  canSetCharges: boolean;
  paystackReady: boolean;
  paystackTest: boolean;
  emailReady: boolean;
}

export interface AdminOwnSession {
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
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
  actorName?: string | null;
  actorRole?: AdminRole | null;
}

export interface AdminAuditFacets {
  actions: { value: string; count: number }[];
  entityTypes: { value: string; count: number }[];
  actors: { id: string; email: string; name: string; role: AdminRole }[];
}

export interface OffsetMeta {
  total: number;
  limit: number;
  offset: number;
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
  operationalStatus: 'demo_catalogue' | 'showcase_only' | 'drafts_only' | 'listings_live';
  label: string;
  summary: string;
}

export interface AdminStockAlert {
  variantId: string;
  productId: string;
  productName: string;
  sku: string;
  optionValues: Record<string, string>;
  stockQuantity: number;
  stockStatus: 'low_stock' | 'out_of_stock';
  isPublished: boolean;
}

export interface AdminActivityEntry {
  id: string;
  type: 'order_status' | 'handover' | 'stock';
  orderReference: string | null;
  status: string | null;
  sku: string | null;
  productId: string | null;
  delta: number | null;
  actorLabel: string;
  createdAt: string;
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
    productStock: { lowStock: number; outOfStock: number };
    lowStockThreshold: number;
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
      new: number;
      awaitingPayment: number;
      paidToProcess: number;
      preparing: number;
      handedOver: number;
      fulfilled: number;
      cancelled: number;
      demoOrders: number;
    };
  };
  recentOrders: (AdminOrderSummary & { stage: OrderStage })[];
  stockAlerts: AdminStockAlert[];
  recentActivity: AdminActivityEntry[];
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

// ---- Phase 3C: Store Operational Management -----------------------------------------------

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface AdminCategoryOption {
  id: string;
  slug: string;
  name: string;
  groupName: string | null;
  groupSlug: string | null;
  presentationMode: string;
  isActive: boolean;
  productCount: number;
}

export interface AdminCategoryTreeNode {
  id: string;
  parentId: string | null;
  slug: string;
  name: string;
  description: string;
  presentationMode: 'fashion' | 'beauty' | 'appliance' | 'general';
  imageSrc: string | null;
  imageAlt: string | null;
  sortOrder: number;
  isActive: boolean;
  productCount: number;
  publishedProductCount: number;
  childCount: number;
  activeChildCount: number;
  updatedAt: string;
  children: Omit<AdminCategoryTreeNode, 'children'>[];
}

export interface AdminProductImage {
  id: string;
  src: string;
  alt: string;
  width: number;
  height: number;
  focalPoint?: string | null;
  sortOrder: number;
  /** Hotel images only. */
  isIllustrative?: boolean;
}

export interface AdminProductVariant {
  id: string;
  sku: string;
  optionValues: Record<string, string>;
  priceOverride: string | null;
  effectivePrice: string;
  stockQuantity: number;
  stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminProductListItem {
  id: string;
  slug: string;
  name: string;
  shortDescription: string;
  categoryId: string;
  categorySlug: string;
  categoryName: string;
  groupName: string | null;
  currency: string;
  basePrice: string;
  isPublished: boolean;
  isFeatured: boolean;
  isDemo: boolean;
  /** Marked as a demonstration, so customers cannot see it even when it is published. */
  hiddenAsDemo: boolean;
  archivedAt: string | null;
  sortOrder: number;
  variantCount: number;
  activeVariantCount: number;
  stockUnits: number;
  stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
  image: { src: string; alt: string } | null;
  updatedAt: string;
}

export interface AdminProductDetail {
  id: string;
  categoryId: string;
  categorySlug: string;
  categoryName: string;
  groupName: string | null;
  slug: string;
  name: string;
  shortDescription: string;
  description: string;
  editorialNote: string | null;
  highlightSpec: string | null;
  careNotes: string | null;
  specifications: { label: string; value: string }[];
  options: { key: string; label: string; display: 'pill' | 'swatch'; values: { value: string; hex?: string }[] }[];
  currency: string;
  /** False for a code saved before ISO 4217 validation, for example GHC. */
  currencyIsValid: boolean;
  basePrice: string;
  isPublished: boolean;
  isFeatured: boolean;
  isDemo: boolean;
  /** Marked as a demonstration, so customers cannot see it even when it is published. */
  hiddenAsDemo: boolean;
  archivedAt: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  images: AdminProductImage[];
  variants: AdminProductVariant[];
}

export interface AdminInventoryItem {
  variantId: string;
  productId: string;
  productName: string;
  productSlug: string;
  isPublished: boolean;
  archivedAt: string | null;
  categoryName: string;
  sku: string;
  optionValues: Record<string, string>;
  currency: string;
  effectivePrice: string;
  stockQuantity: number;
  stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
  isActive: boolean;
  updatedAt: string;
}

export interface AdminStockAdjustment {
  id: string;
  variantId: string;
  productId: string;
  sku: string;
  productName: string;
  previousQuantity: number;
  newQuantity: number;
  delta: number;
  reason: string;
  note: string | null;
  actorLabel: string;
  orderReference?: string | null;
  createdAt: string;
}

export type OrderStatus = 'PENDING_REVIEW' | 'CONFIRMED' | 'FULFILLED' | 'CANCELLED';

export type OrderStage = 'new' | 'preparing' | 'handed_over' | 'fulfilled' | 'cancelled';

export interface AdminStoreReport {
  range: { from: string | null; to: string | null; timeZone: string };
  orders: {
    total: number;
    byStage: Record<OrderStage, number>;
    byPaymentStatus: { paymentStatus: string; count: number }[];
    requestedValues: {
      currency: string;
      isDemo: boolean;
      orderCount: number;
      amount: string;
      cancelledCount: number;
      cancelledAmount: string;
    }[];
    verifiedRevenue: null;
  };
  topProducts: { productId: string; name: string; isDemo: boolean; units: number; orders: number }[];
  stockMovements: { reason: string; entries: number; added: number; removed: number }[];
  inventory: {
    catalogue: { published: number; drafts: number; archived: number };
    variants: { total: number; inStock: number; lowStock: number; outOfStock: number; totalUnits: number };
    products: { lowStock: number; outOfStock: number };
    lowStockThreshold: number;
  };
  generatedAt: string;
}

export interface AdminOrderListItem {
  reference: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  status: OrderStatus;
  paymentStatus: string;
  currency: string;
  itemsSubtotal: string;
  fulfilmentMethod: string;
  fulfilmentLabel: string;
  countryCode: string | null;
  containsDemoItems: boolean;
  itemCount: number;
  itemsSummary: string | null;
  stage: OrderStage;
  handoverAt: string | null;
  fulfilmentCharge: string | null;
  taxAmount: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminOrderDetail {
  id: string;
  reference: string;
  status: OrderStatus;
  allowedTransitions: OrderStatus[];
  paymentStatus: string;
  payments: {
    reference: string;
    amount: string;
    currency: string;
    status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'ABANDONED' | 'REVIEW' | 'REFUNDED';
    channel: string | null;
    isTest: boolean;
    paidAt: string | null;
    createdAt: string;
  }[];
  emails: {
    type: string;
    recipient: string | null;
    status: 'PENDING' | 'NOT_CONFIGURED' | 'SENT' | 'FAILED';
    failure: string | null;
    createdAt: string;
    deliveredAt: string | null;
  }[];
  currency: string;
  itemsSubtotal: string;
  fulfilmentCharge: string | null;
  taxAmount: string | null;
  contact: {
    name: string;
    email: string;
    phone: string;
  };
  fulfilment: {
    method: string;
    label: string;
    address: {
      line1: string;
      line2: string | null;
      locality: string | null;
      administrativeArea: string | null;
      postalCode: string | null;
      countryCode: string | null;
    } | null;
  };
  internalFulfilment: {
    note: string | null;
    handoverStatus: 'NOT_RECORDED' | 'RECORDED';
    handoverAt: string | null;
    handoverRecordedBy: { id: string; label: string | null } | null;
  };
  notes: string | null;
  containsDemoItems: boolean;
  createdAt: string;
  updatedAt: string;
  items: {
    id: string;
    productId: string;
    variantId: string;
    sku: string;
    productName: string;
    optionValues: Record<string, string>;
    unitPrice: string;
    quantity: number;
    lineTotal: string;
    currency: string;
  }[];
  history: {
    id: string;
    status: OrderStatus;
    note: string | null;
    changedBy: string;
    createdAt: string;
  }[];
  fulfilmentHistory: {
    id: string;
    activityType: 'INTERNAL_NOTE_UPDATED' | 'HANDOVER_RECORDED';
    note: string | null;
    actorAdminId: string | null;
    actorLabel: string;
    createdAt: string;
  }[];
  stockRestoration?: {
    restored: boolean;
    items: { sku: string; quantity: number; restoredAt: string; restoredBy: string }[];
  };
}

export type EnquiryStatus = 'NEW' | 'IN_PROGRESS' | 'RESOLVED';

export interface AdminEnquiryListItem {
  id: string;
  reference: string;
  name: string;
  email: string;
  phone: string | null;
  category: string;
  messagePreview: string;
  status: EnquiryStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AdminEnquiryDetail extends AdminEnquiryListItem {
  message: string;
  internalNotes: string | null;
  history: {
    id: string;
    status: EnquiryStatus;
    note: string | null;
    changedBy: string;
    createdAt: string;
  }[];
  outbox: {
    id: string;
    notificationType: string;
    eventReference: string;
    recipientAddress: string | null;
    templateId: string;
    deliveryStatus: 'PENDING' | 'NOT_CONFIGURED' | 'SENT' | 'FAILED';
    attemptCount: number;
    failureMessage: string | null;
    createdAt: string;
    updatedAt: string;
    deliveredAt: string | null;
  }[];
}

// ---- Hotels -----------------------------------------------------------------

/** What hotels and apartments both record. */
export interface AdminListing {
  id: string;
  slug: string;
  name: string;
  location: string | null;
  summary: string | null;
  description: string | null;
  facilities: string[];
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

interface AdminApartmentFacts {
  apartmentType: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  maxGuests: number | null;
}

export interface AdminListingItem extends AdminListing, Partial<AdminApartmentFacts> {
  image: { src: string; alt: string } | null;
  imageCount: number;
  /** Hotels only. */
  roomTypeCount?: number;
  openRequests: number;
}

export interface AdminRoomType {
  id: string;
  name: string;
  description: string | null;
  maxGuests: number | null;
  features: string[];
  sortOrder: number;
  isActive: boolean;
  requestCount: number;
}

interface AdminListingDetail extends AdminListing {
  images: AdminProductImage[];
  reservationsOpen: boolean;
}

export interface AdminHotelDetail extends AdminListingDetail {
  roomTypes: AdminRoomType[];
}

export interface AdminApartmentDetail extends AdminListingDetail, AdminApartmentFacts {
  otherDetails: string | null;
}

export type { ReservationStatus };

export interface AdminReservationListItem {
  id: string;
  reference: string;
  status: ReservationStatus;
  /** Set for the division the request belongs to. */
  hotelName?: string;
  roomTypeName?: string | null;
  apartmentName?: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  guestName: string;
  guestEmail: string;
  createdAt: string;
}

export interface AdminReservationDetail extends AdminReservationListItem {
  guestPhone: string;
  specialRequests: string | null;
  internalNotes: string | null;
  updatedAt: string;
  allowedStatuses: ReservationStatus[];
  history: { id: string; status: ReservationStatus; note: string | null; changedBy: string; createdAt: string }[];
  outbox: { id: string; notificationType: string; deliveryStatus: 'PENDING' | 'NOT_CONFIGURED' | 'SENT' | 'FAILED'; failure: string | null; createdAt: string }[];
  /** True while the API can send emails. */
  emailReady: boolean;
}
