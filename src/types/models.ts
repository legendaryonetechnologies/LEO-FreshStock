export type UserRole =
  | 'owner'
  | 'buyer'
  | 'warehouse_supervisor'
  | 'sales_agent'
  | 'dispatch_clerk';

export type ModuleKey =
  | 'dashboard'
  | 'catalogue'
  | 'receiving'
  | 'inventory'
  | 'orders'
  | 'dispatch'
  | 'accounts'
  | 'reports'
  | 'settings';

export type PermissionAction = 'view' | 'create' | 'edit' | 'approve' | 'archive' | 'export';

export type ProduceCategory =
  | 'Leafy Greens'
  | 'Vegetables'
  | 'Fruits'
  | 'Root Crops'
  | 'Herbs & Spices'
  | 'Exotic';

export type ProduceGrade = 'A+' | 'A' | 'B' | 'Processing';

export type ProduceUnit = 'kg' | 'crate' | 'sack' | 'box' | 'bunch';

export type LotStatus = 'pending_inspection' | 'accepted' | 'in_stock' | 'depleted' | 'rejected' | 'archived';

export type WastageReason =
  | 'Wilting'
  | 'Bruising'
  | 'Rot / Decay'
  | 'Transit Damage'
  | 'Weight Shrinkage'
  | 'Overripe';

export type MovementType =
  | 'receive'
  | 'reserve'
  | 'release'
  | 'sell'
  | 'wastage'
  | 'return'
  | 'adjustment';

export type OrderStatus =
  | 'draft'
  | 'confirmed'
  | 'dispatched'
  | 'invoiced'
  | 'partial_paid'
  | 'paid'
  | 'cancelled'
  | 'returned';

export type DispatchStatus = 'scheduled' | 'in_transit' | 'delivered' | 'crates_pending' | 'closed' | 'cancelled';

export type AccountType = 'supplier' | 'buyer' | 'both';

export type PaymentMethod = 'Cash' | 'UPI' | 'NEFT / RTGS' | 'Cheque';

export interface Branch {
  id: string;
  code: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  active: boolean;
}

export interface ProduceItem {
  id: string;
  refId: string;
  produceCode: string;
  name: string;
  category: ProduceCategory;
  grade: ProduceGrade;
  unit: ProduceUnit;
  crateCapacityKg: number;
  shelfLifeDays: number;
  handlingNotes: string;
  defaultPurchaseRate: number;
  defaultSellingRate: number;
  status: 'active' | 'seasonal' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export interface PartyAccount {
  id: string;
  refId: string;
  name: string;
  type: AccountType;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  gstin: string;
  creditTerms: string;
  openingBalance: number; // positive = they owe us (buyer) or we owe them (supplier) depending on type
  status: 'active' | 'on_hold' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export interface ReceivingLot {
  id: string;
  refId: string;
  lotId: string;
  branchId: string;
  supplierId: string;
  produceId: string;
  arrivalTime: string;
  grossWeightKg: number;
  tareWeightKg: number;
  netWeightKg: number;
  grade: ProduceGrade;
  purchaseRatePerKg: number;
  totalCost: number;
  cratesCount: number;
  vehicleNumber: string;
  notes: string;
  expiryEstimate: string;
  status: LotStatus;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryRecord {
  id: string;
  refId: string;
  lotRefId: string; // ReceivingLot.id
  branchId: string;
  produceId: string;
  availableKg: number;
  reservedKg: number;
  soldKg: number;
  damagedKg: number;
  expiryEstimate: string;
  lastWastageReason?: WastageReason;
  status: 'fresh' | 'aging' | 'urgent' | 'depleted' | 'quarantined' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export interface InventoryMovement {
  id: string;
  timestamp: string;
  branchId: string;
  lotRefId: string;
  lotCode: string;
  produceId: string;
  type: MovementType;
  quantityKg: number; // positive magnitude; direction inferred by type
  beforeAvailableKg: number;
  afterAvailableKg: number;
  beforeReservedKg: number;
  afterReservedKg: number;
  reason?: WastageReason | string;
  referenceDocId?: string;
  actorRole: UserRole;
  note: string;
}

export interface OrderLineItem {
  id: string;
  lotRefId: string;
  lotCode: string;
  produceId: string;
  produceName: string;
  grade: ProduceGrade;
  quantityKg: number;
  sellingRatePerKg: number;
  discountPercent: number;
  lineSubtotal: number;
  lineDiscount: number;
  lineNet: number;
  purchaseRateSnapshot: number; // snapshot for margin calculations
}

export interface WholesaleOrder {
  id: string;
  refId: string;
  invoiceNo?: string;
  branchId: string;
  buyerId: string;
  orderDate: string;
  dueDate: string;
  creditTerms: string;
  lines: OrderLineItem[];
  subtotal: number;
  discountTotal: number;
  taxPercent: number;
  taxAmount: number;
  grandTotal: number;
  paidAmount: number;
  balanceDue: number;
  status: OrderStatus;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DispatchManifest {
  id: string;
  refId: string;
  orderId: string;
  branchId: string;
  vehicleNumber: string;
  routeLabel: string;
  driverName: string;
  driverPhone: string;
  cratesIssued: number;
  cratesReturned: number;
  dispatchTime: string;
  deliveredTime?: string;
  receiverName: string;
  notes: string;
  status: DispatchStatus;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AccountLedgerEntry {
  id: string;
  refId: string;
  partyId: string;
  branchId: string;
  date: string;
  dueDate?: string;
  entryType: 'purchase' | 'sale' | 'payment_in' | 'payment_out' | 'return_credit' | 'adjustment';
  direction: 'debit' | 'credit'; // for buyers: sale=debit, payment_in=credit. for suppliers: purchase=credit, payment_out=debit
  amount: number;
  referenceDoc: string;
  paymentMethod?: PaymentMethod;
  simulated?: boolean;
  notes: string;
  createdAt: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actorRole: UserRole;
  module: ModuleKey;
  action: string;
  entityRef: string;
  summary: string;
}

export interface AppSettings {
  businessName: string;
  tagline: string;
  gstin: string;
  address: string;
  phone: string;
  email: string;
  defaultTaxPercent: number;
  defaultCrateTareKg: number;
  lowStockThresholdKg: number;
  fefoAlertDays: number;
  currency: 'INR';
  dateFormat: 'dd MMM yyyy' | 'dd/MM/yyyy';
  theme: 'light' | 'dark';
  activeRole: UserRole;
  activeBranchId: string; // 'all' or branch.id
  refPrefixes: {
    produce: string;
    lot: string;
    order: string;
    dispatch: string;
    account: string;
    invoice: string;
    ledger: string;
  };
  gradeOptions: ProduceGrade[];
  unitOptions: ProduceUnit[];
  operatingHours: string;
  weeklyHoliday: string;
  demoNotificationsEnabled: boolean;
  sidebarCollapsed: boolean;
}

export interface FreshStockState {
  schemaVersion: number;
  branches: Branch[];
  produce: ProduceItem[];
  parties: PartyAccount[];
  lots: ReceivingLot[];
  inventory: InventoryRecord[];
  movements: InventoryMovement[];
  orders: WholesaleOrder[];
  dispatches: DispatchManifest[];
  ledger: AccountLedgerEntry[];
  activity: ActivityLogEntry[];
  settings: AppSettings;
  lastBackupAt?: string;
}
