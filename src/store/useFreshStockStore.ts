import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { z } from 'zod';
import { createSeedState, SCHEMA_VERSION } from '@/data/seed';
import {
  computeLotTotalCost,
  computeNetWeight,
  computeOrderLine,
  computeOrderTotals,
  deriveInventoryStatus,
} from '@/lib/calculations';
import { addDaysIso, round2, uid } from '@/lib/utils';
import type {
  AccountLedgerEntry,
  ActivityLogEntry,
  AppSettings,
  Branch,
  DispatchManifest,
  DispatchStatus,
  FreshStockState,
  InventoryMovement,
  InventoryRecord,
  ModuleKey,
  OrderLineItem,
  PartyAccount,
  PaymentMethod,
  ProduceItem,
  ReceivingLot,
  UserRole,
  WastageReason,
  WholesaleOrder,
} from '@/types/models';

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

const backupSchema = z.object({
  schemaVersion: z.number(),
  branches: z.array(z.any()).min(1),
  produce: z.array(z.any()),
  parties: z.array(z.any()),
  lots: z.array(z.any()),
  inventory: z.array(z.any()),
  movements: z.array(z.any()),
  orders: z.array(z.any()),
  dispatches: z.array(z.any()),
  ledger: z.array(z.any()),
  activity: z.array(z.any()),
  settings: z.object({
    businessName: z.string(),
    activeRole: z.string(),
    activeBranchId: z.string(),
  }).passthrough(),
});

function nextRef(prefix: string, existingCount: number): string {
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${String(existingCount + 1).padStart(3, '0')}`;
}

function makeActivity(
  actorRole: UserRole,
  module: ModuleKey,
  action: string,
  entityRef: string,
  summary: string
): ActivityLogEntry {
  return {
    id: uid('act'),
    timestamp: new Date().toISOString(),
    actorRole,
    module,
    action,
    entityRef,
    summary,
  };
}

interface FreshStockActions {
  // Settings & Navigation Context
  updateSettings: (patch: Partial<AppSettings>) => void;
  setActiveRole: (role: UserRole) => void;
  setActiveBranch: (branchId: string) => void;
  toggleTheme: () => void;
  toggleSidebar: () => void;
  addBranch: (branch: Omit<Branch, 'id'>) => ActionResult<Branch>;
  updateBranch: (id: string, patch: Partial<Branch>) => ActionResult;

  // Produce Catalogue
  addProduce: (input: Omit<ProduceItem, 'id' | 'refId' | 'createdAt' | 'updatedAt'>) => ActionResult<ProduceItem>;
  updateProduce: (id: string, patch: Partial<ProduceItem>) => ActionResult;
  archiveProduce: (id: string, archived: boolean) => ActionResult;

  // Receiving & Lots
  addLot: (
    input: Omit<ReceivingLot, 'id' | 'refId' | 'netWeightKg' | 'totalCost' | 'expiryEstimate' | 'status' | 'createdAt' | 'updatedAt'>,
    autoAccept?: boolean
  ) => ActionResult<ReceivingLot>;
  updateLot: (id: string, patch: Partial<ReceivingLot>) => ActionResult;
  acceptLot: (lotId: string) => ActionResult;
  rejectLot: (lotId: string, reason: string) => ActionResult;

  // Inventory & Wastage
  recordWastage: (inventoryId: string, qtyKg: number, reason: WastageReason, note?: string) => ActionResult;
  adjustInventory: (inventoryId: string, deltaKg: number, reason: string) => ActionResult;

  // Wholesale Orders
  createOrder: (input: {
    branchId: string;
    buyerId: string;
    dueDate: string;
    creditTerms: string;
    taxPercent: number;
    notes: string;
    lines: Array<{ lotRefId: string; quantityKg: number; sellingRatePerKg: number; discountPercent: number }>;
    confirmImmediately?: boolean;
  }) => ActionResult<WholesaleOrder>;
  confirmOrder: (orderId: string) => ActionResult;
  cancelOrder: (orderId: string, reason?: string) => ActionResult;
  postInvoice: (orderId: string) => ActionResult;
  recordOrderPayment: (orderId: string, amount: number, method: PaymentMethod, notes?: string) => ActionResult;
  returnOrder: (orderId: string, restock: boolean, note?: string) => ActionResult;
  archiveOrder: (orderId: string, archived: boolean) => ActionResult;

  // Dispatch & Crates
  createDispatch: (input: {
    orderId: string;
    vehicleNumber: string;
    routeLabel: string;
    driverName: string;
    driverPhone: string;
    cratesIssued: number;
    dispatchTime: string;
    receiverName: string;
    notes: string;
    markDispatchedNow?: boolean;
  }) => ActionResult<DispatchManifest>;
  updateDispatchStatus: (dispatchId: string, status: DispatchStatus, note?: string) => ActionResult;
  recordCrateReturn: (dispatchId: string, additionalReturned: number, note?: string) => ActionResult;

  // Parties & Accounts
  addParty: (input: Omit<PartyAccount, 'id' | 'refId' | 'createdAt' | 'updatedAt'>) => ActionResult<PartyAccount>;
  updateParty: (id: string, patch: Partial<PartyAccount>) => ActionResult;
  archiveParty: (id: string, archived: boolean) => ActionResult;
  recordPartyPayment: (input: {
    partyId: string;
    branchId: string;
    amount: number;
    entryType: 'payment_in' | 'payment_out';
    paymentMethod: PaymentMethod;
    notes: string;
  }) => ActionResult<AccountLedgerEntry>;

  // Backup & Reset
  exportStateJson: () => FreshStockState;
  restoreBackup: (raw: unknown) => ActionResult;
  resetDemoData: () => void;
}

export type FreshStockStore = FreshStockState & FreshStockActions;

const memoryFallback = new Map<string, string>();
const safeStorage = createJSONStorage(() => {
  try {
    if (typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // fallback below
  }
  return {
    getItem: (name: string) => memoryFallback.get(name) ?? null,
    setItem: (name: string, value: string) => {
      memoryFallback.set(name, value);
    },
    removeItem: (name: string) => {
      memoryFallback.delete(name);
    },
  };
});

export const useFreshStockStore = create<FreshStockStore>()(
  persist(
    (set, get) => ({
      ...createSeedState(),

      updateSettings: (patch) =>
        set((s) => ({
          settings: { ...s.settings, ...patch },
          activity: [
            makeActivity(s.settings.activeRole, 'settings', 'updated', 'SETTINGS', 'Updated application settings.'),
            ...s.activity,
          ].slice(0, 120),
        })),

      setActiveRole: (role) =>
        set((s) => ({ settings: { ...s.settings, activeRole: role } })),

      setActiveBranch: (branchId) =>
        set((s) => ({ settings: { ...s.settings, activeBranchId: branchId } })),

      toggleTheme: () =>
        set((s) => ({
          settings: { ...s.settings, theme: s.settings.theme === 'dark' ? 'light' : 'dark' },
        })),

      toggleSidebar: () =>
        set((s) => ({
          settings: { ...s.settings, sidebarCollapsed: !s.settings.sidebarCollapsed },
        })),

      addBranch: (branch) => {
        const s = get();
        if (s.branches.some((b) => b.code.toLowerCase() === branch.code.toLowerCase())) {
          return { ok: false, error: `Branch code "${branch.code}" already exists.` };
        }
        const created: Branch = { ...branch, id: uid('br') };
        set({
          branches: [...s.branches, created],
          activity: [makeActivity(s.settings.activeRole, 'settings', 'created', created.code, `Added branch ${created.name}.`), ...s.activity].slice(0, 120),
        });
        return { ok: true, data: created };
      },

      updateBranch: (id, patch) => {
        set((s) => ({
          branches: s.branches.map((b) => (b.id === id ? { ...b, ...patch } : b)),
        }));
        return { ok: true };
      },

      // PRODUCE CATALOGUE
      addProduce: (input) => {
        const s = get();
        const code = input.produceCode.trim().toUpperCase();
        if (!code || !input.name.trim()) {
          return { ok: false, error: 'Produce code and name are required.' };
        }
        if (s.produce.some((p) => p.produceCode.toUpperCase() === code)) {
          return { ok: false, error: `Produce code "${code}" already exists.` };
        }
        const now = new Date().toISOString();
        const created: ProduceItem = {
          ...input,
          produceCode: code,
          id: uid('prd'),
          refId: `${s.settings.refPrefixes.produce}-${String(s.produce.length + 1).padStart(3, '0')}`,
          createdAt: now,
          updatedAt: now,
        };
        set({
          produce: [created, ...s.produce],
          activity: [
            makeActivity(s.settings.activeRole, 'catalogue', 'created', created.refId, `Added produce ${created.name} (${created.produceCode}).`),
            ...s.activity,
          ].slice(0, 120),
        });
        return { ok: true, data: created };
      },

      updateProduce: (id, patch) => {
        const s = get();
        const existing = s.produce.find((p) => p.id === id);
        if (!existing) return { ok: false, error: 'Produce item not found.' };
        if (
          patch.produceCode &&
          s.produce.some((p) => p.id !== id && p.produceCode.toUpperCase() === patch.produceCode!.trim().toUpperCase())
        ) {
          return { ok: false, error: `Produce code "${patch.produceCode}" is already used.` };
        }
        const now = new Date().toISOString();
        set({
          produce: s.produce.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: now } : p)),
          activity: [
            makeActivity(s.settings.activeRole, 'catalogue', 'updated', existing.refId, `Updated produce ${existing.name}.`),
            ...s.activity,
          ].slice(0, 120),
        });
        return { ok: true };
      },

      archiveProduce: (id, archived) => {
        const s = get();
        const existing = s.produce.find((p) => p.id === id);
        if (!existing) return { ok: false, error: 'Produce item not found.' };
        const now = new Date().toISOString();
        set({
          produce: s.produce.map((p) =>
            p.id === id ? { ...p, status: archived ? 'archived' : 'active', updatedAt: now } : p
          ),
          activity: [
            makeActivity(s.settings.activeRole, 'catalogue', archived ? 'archived' : 'restored', existing.refId, `${archived ? 'Archived' : 'Restored'} ${existing.name}.`),
            ...s.activity,
          ].slice(0, 120),
        });
        return { ok: true };
      },

      // RECEIVING & LOTS
      addLot: (input, autoAccept = false) => {
        const s = get();
        const produceItem = s.produce.find((p) => p.id === input.produceId);
        if (!produceItem) return { ok: false, error: 'Please select a valid produce item.' };
        if (!s.parties.some((p) => p.id === input.supplierId)) {
          return { ok: false, error: 'Please select a valid supplier.' };
        }
        if (input.grossWeightKg <= 0) return { ok: false, error: 'Gross weight must be greater than zero.' };
        if (input.tareWeightKg < 0 || input.tareWeightKg >= input.grossWeightKg) {
          return { ok: false, error: 'Tare weight must be non-negative and less than gross weight.' };
        }
        if (input.purchaseRatePerKg < 0) return { ok: false, error: 'Purchase rate cannot be negative.' };
        const lotCode = input.lotId.trim().toUpperCase();
        if (s.lots.some((l) => l.lotId.toUpperCase() === lotCode)) {
          return { ok: false, error: `Lot ID "${lotCode}" already exists.` };
        }

        const netWeightKg = computeNetWeight(input.grossWeightKg, input.tareWeightKg);
        const totalCost = computeLotTotalCost(netWeightKg, input.purchaseRatePerKg);
        const expiryEstimate = addDaysIso(input.arrivalTime, produceItem.shelfLifeDays);
        const now = new Date().toISOString();

        const created: ReceivingLot = {
          ...input,
          lotId: lotCode,
          id: uid('lot'),
          refId: nextRef('RCV', s.lots.length),
          netWeightKg,
          totalCost,
          expiryEstimate,
          status: 'pending_inspection',
          createdAt: now,
          updatedAt: now,
        };

        set({
          lots: [created, ...s.lots],
          activity: [
            makeActivity(s.settings.activeRole, 'receiving', 'received', created.refId, `Received lot ${created.lotId} (${netWeightKg} kg net).`),
            ...s.activity,
          ].slice(0, 120),
        });

        if (autoAccept) {
          get().acceptLot(created.id);
        }
        return { ok: true, data: created };
      },

      updateLot: (id, patch) => {
        const s = get();
        const existing = s.lots.find((l) => l.id === id);
        if (!existing) return { ok: false, error: 'Lot not found.' };
        if (existing.status === 'in_stock' || existing.status === 'depleted') {
          return { ok: false, error: 'Cannot edit weights on an already-accepted stock lot. Use Inventory Adjustment instead.' };
        }
        const gross = patch.grossWeightKg ?? existing.grossWeightKg;
        const tare = patch.tareWeightKg ?? existing.tareWeightKg;
        if (tare >= gross) return { ok: false, error: 'Tare weight must be less than gross weight.' };
        const rate = patch.purchaseRatePerKg ?? existing.purchaseRatePerKg;
        const netWeightKg = computeNetWeight(gross, tare);
        const totalCost = computeLotTotalCost(netWeightKg, rate);
        set({
          lots: s.lots.map((l) =>
            l.id === id ? { ...l, ...patch, netWeightKg, totalCost, updatedAt: new Date().toISOString() } : l
          ),
        });
        return { ok: true };
      },

      acceptLot: (lotId) => {
        const s = get();
        const lot = s.lots.find((l) => l.id === lotId);
        if (!lot) return { ok: false, error: 'Lot not found.' };
        if (lot.status !== 'pending_inspection') {
          return { ok: false, error: `Only pending lots can be accepted (current: ${lot.status}).` };
        }
        if (s.inventory.some((i) => i.lotRefId === lot.id)) {
          return { ok: false, error: 'This lot is already posted to inventory.' };
        }
        const now = new Date().toISOString();
        const newInv: InventoryRecord = {
          id: uid('inv'),
          refId: `INV-STK-${String(s.inventory.length + 1).padStart(3, '0')}`,
          lotRefId: lot.id,
          branchId: lot.branchId,
          produceId: lot.produceId,
          availableKg: lot.netWeightKg,
          reservedKg: 0,
          soldKg: 0,
          damagedKg: 0,
          expiryEstimate: lot.expiryEstimate,
          status: deriveInventoryStatus({
            availableKg: lot.netWeightKg,
            reservedKg: 0,
            expiryEstimate: lot.expiryEstimate,
            status: 'fresh',
          }),
          createdAt: now,
          updatedAt: now,
        };
        const movement: InventoryMovement = {
          id: uid('mv'),
          timestamp: now,
          branchId: lot.branchId,
          lotRefId: lot.id,
          lotCode: lot.lotId,
          produceId: lot.produceId,
          type: 'receive',
          quantityKg: lot.netWeightKg,
          beforeAvailableKg: 0,
          afterAvailableKg: lot.netWeightKg,
          beforeReservedKg: 0,
          afterReservedKg: 0,
          referenceDocId: lot.refId,
          actorRole: s.settings.activeRole,
          note: `Accepted lot ${lot.lotId} into live stock.`,
        };
        const ledgerEntry: AccountLedgerEntry = {
          id: uid('ldg'),
          refId: `${s.settings.refPrefixes.ledger}-${String(s.ledger.length + 1).padStart(3, '0')}`,
          partyId: lot.supplierId,
          branchId: lot.branchId,
          date: now,
          dueDate: addDaysIso(now, 7),
          entryType: 'purchase',
          direction: 'credit',
          amount: lot.totalCost,
          referenceDoc: lot.refId,
          notes: `Lot ${lot.lotId} accepted (${lot.netWeightKg} kg @ ₹${lot.purchaseRatePerKg}/kg)`,
          createdAt: now,
        };
        set({
          lots: s.lots.map((l) => (l.id === lotId ? { ...l, status: 'in_stock', updatedAt: now } : l)),
          inventory: [newInv, ...s.inventory],
          movements: [movement, ...s.movements],
          ledger: [ledgerEntry, ...s.ledger],
          activity: [
            makeActivity(s.settings.activeRole, 'receiving', 'accepted', lot.refId, `Accepted ${lot.lotId} (${lot.netWeightKg} kg) into stock & posted supplier payable.`),
            ...s.activity,
          ].slice(0, 120),
        });
        return { ok: true };
      },

      rejectLot: (lotId, reason) => {
        const s = get();
        const lot = s.lots.find((l) => l.id === lotId);
        if (!lot) return { ok: false, error: 'Lot not found.' };
        if (lot.status !== 'pending_inspection') {
          return { ok: false, error: 'Only pending lots can be rejected.' };
        }
        const now = new Date().toISOString();
        set({
          lots: s.lots.map((l) =>
            l.id === lotId ? { ...l, status: 'rejected', notes: `${l.notes}\nRejected: ${reason}`.trim(), updatedAt: now } : l
          ),
          activity: [
            makeActivity(s.settings.activeRole, 'receiving', 'rejected', lot.refId, `Rejected lot ${lot.lotId}: ${reason}`),
            ...s.activity,
          ].slice(0, 120),
        });
        return { ok: true };
      },

      // INVENTORY & WASTAGE
      recordWastage: (inventoryId, qtyKg, reason, note) => {
        const s = get();
        const inv = s.inventory.find((i) => i.id === inventoryId);
        if (!inv) return { ok: false, error: 'Inventory record not found.' };
        if (qtyKg <= 0) return { ok: false, error: 'Wastage quantity must be greater than zero.' };
        if (qtyKg > inv.availableKg) {
          return { ok: false, error: `Cannot record ${qtyKg} kg wastage; only ${inv.availableKg} kg is available.` };
        }
        const lot = s.lots.find((l) => l.id === inv.lotRefId);
        const now = new Date().toISOString();
        const afterAvail = round2(inv.availableKg - qtyKg);
        const afterDamaged = round2(inv.damagedKg + qtyKg);
        const newStatus = deriveInventoryStatus({ ...inv, availableKg: afterAvail });

        const movement: InventoryMovement = {
          id: uid('mv'),
          timestamp: now,
          branchId: inv.branchId,
          lotRefId: inv.lotRefId,
          lotCode: lot?.lotId ?? inv.lotRefId,
          produceId: inv.produceId,
          type: 'wastage',
          quantityKg: qtyKg,
          beforeAvailableKg: inv.availableKg,
          afterAvailableKg: afterAvail,
          beforeReservedKg: inv.reservedKg,
          afterReservedKg: inv.reservedKg,
          reason,
          actorRole: s.settings.activeRole,
          note: note?.trim() || `Spoilage logged: ${reason}`,
        };

        set({
          inventory: s.inventory.map((i) =>
            i.id === inventoryId
              ? { ...i, availableKg: afterAvail, damagedKg: afterDamaged, lastWastageReason: reason, status: newStatus, updatedAt: now }
              : i
          ),
          lots:
            afterAvail <= 0 && inv.reservedKg <= 0
              ? s.lots.map((l) => (l.id === inv.lotRefId ? { ...l, status: 'depleted', updatedAt: now } : l))
              : s.lots,
          movements: [movement, ...s.movements],
          activity: [
            makeActivity(s.settings.activeRole, 'inventory', 'wastage', lot?.lotId ?? inv.refId, `Logged ${qtyKg} kg spoilage (${reason}).`),
            ...s.activity,
          ].slice(0, 120),
        });
        return { ok: true };
      },

      adjustInventory: (inventoryId, deltaKg, reason) => {
        const s = get();
        const inv = s.inventory.find((i) => i.id === inventoryId);
        if (!inv) return { ok: false, error: 'Inventory record not found.' };
        if (deltaKg === 0) return { ok: false, error: 'Adjustment cannot be zero.' };
        const afterAvail = round2(inv.availableKg + deltaKg);
        if (afterAvail < 0) {
          return { ok: false, error: `Adjustment would result in negative stock (${afterAvail} kg).` };
        }
        const lot = s.lots.find((l) => l.id === inv.lotRefId);
        const now = new Date().toISOString();
        const movement: InventoryMovement = {
          id: uid('mv'),
          timestamp: now,
          branchId: inv.branchId,
          lotRefId: inv.lotRefId,
          lotCode: lot?.lotId ?? inv.lotRefId,
          produceId: inv.produceId,
          type: 'adjustment',
          quantityKg: Math.abs(deltaKg),
          beforeAvailableKg: inv.availableKg,
          afterAvailableKg: afterAvail,
          beforeReservedKg: inv.reservedKg,
          afterReservedKg: inv.reservedKg,
          reason,
          actorRole: s.settings.activeRole,
          note: `Manual adjustment (${deltaKg > 0 ? '+' : ''}${deltaKg} kg): ${reason}`,
        };
        set({
          inventory: s.inventory.map((i) =>
            i.id === inventoryId
              ? { ...i, availableKg: afterAvail, status: deriveInventoryStatus({ ...i, availableKg: afterAvail }), updatedAt: now }
              : i
          ),
          movements: [movement, ...s.movements],
          activity: [
            makeActivity(s.settings.activeRole, 'inventory', 'adjusted', lot?.lotId ?? inv.refId, `Adjusted stock by ${deltaKg > 0 ? '+' : ''}${deltaKg} kg.`),
            ...s.activity,
          ].slice(0, 120),
        });
        return { ok: true };
      },

      // WHOLESALE ORDERS
      createOrder: (input) => {
        const s = get();
        if (!s.parties.some((p) => p.id === input.buyerId)) {
          return { ok: false, error: 'Please select a valid buyer.' };
        }
        if (input.lines.length === 0) {
          return { ok: false, error: 'Add at least one produce lot line item.' };
        }

        // Validate against available stock per lot (aggregate if duplicate lot lines)
        const demandByLot = new Map<string, number>();
        for (const line of input.lines) {
          if (line.quantityKg <= 0) return { ok: false, error: 'Line quantity must be greater than zero.' };
          demandByLot.set(line.lotRefId, (demandByLot.get(line.lotRefId) ?? 0) + line.quantityKg);
        }
        for (const [lotId, qty] of demandByLot.entries()) {
          const inv = s.inventory.find((i) => i.lotRefId === lotId);
          if (!inv) return { ok: false, error: 'Selected lot is not in active inventory.' };
          if (input.confirmImmediately && qty > inv.availableKg) {
            const lot = s.lots.find((l) => l.id === lotId);
            return {
              ok: false,
              error: `Insufficient stock for ${lot?.lotId ?? lotId}: requested ${qty} kg, available ${inv.availableKg} kg.`,
            };
          }
        }

        const builtLines: OrderLineItem[] = input.lines.map((l) => {
          const lot = s.lots.find((x) => x.id === l.lotRefId)!;
          const prod = s.produce.find((p) => p.id === lot.produceId)!;
          return computeOrderLine({
            id: uid('ln'),
            lotRefId: lot.id,
            lotCode: lot.lotId,
            produceId: prod.id,
            produceName: prod.name,
            grade: lot.grade,
            quantityKg: l.quantityKg,
            sellingRatePerKg: l.sellingRatePerKg,
            discountPercent: l.discountPercent,
            purchaseRateSnapshot: lot.purchaseRatePerKg,
          });
        });
        const totals = computeOrderTotals(builtLines, input.taxPercent, 0);
        const now = new Date().toISOString();
        const created: WholesaleOrder = {
          id: uid('ord'),
          refId: nextRef(s.settings.refPrefixes.order, s.orders.length),
          branchId: input.branchId,
          buyerId: input.buyerId,
          orderDate: now,
          dueDate: input.dueDate,
          creditTerms: input.creditTerms,
          lines: builtLines,
          ...totals,
          taxPercent: input.taxPercent,
          status: 'draft',
          notes: input.notes,
          archived: false,
          createdAt: now,
          updatedAt: now,
        };

        set({
          orders: [created, ...s.orders],
          activity: [
            makeActivity(s.settings.activeRole, 'orders', 'created', created.refId, `Created draft wholesale order (${builtLines.length} lines, ₹${created.grandTotal}).`),
            ...s.activity,
          ].slice(0, 120),
        });

        if (input.confirmImmediately) {
          const res = get().confirmOrder(created.id);
          if (!res.ok) return { ok: false, error: res.error, data: created };
        }
        return { ok: true, data: created };
      },

      confirmOrder: (orderId) => {
        const s = get();
        const order = s.orders.find((o) => o.id === orderId);
        if (!order) return { ok: false, error: 'Order not found.' };
        if (order.status !== 'draft') {
          return { ok: false, error: `Only draft orders can be confirmed (current: ${order.status}).` };
        }

        const demandByLot = new Map<string, number>();
        for (const l of order.lines) {
          demandByLot.set(l.lotRefId, round2((demandByLot.get(l.lotRefId) ?? 0) + l.quantityKg));
        }
        for (const [lotId, qty] of demandByLot.entries()) {
          const inv = s.inventory.find((i) => i.lotRefId === lotId);
          if (!inv || qty > inv.availableKg) {
            const lot = s.lots.find((l) => l.id === lotId);
            return {
              ok: false,
              error: `Cannot confirm: ${lot?.lotId ?? lotId} has only ${inv?.availableKg ?? 0} kg available (need ${qty} kg).`,
            };
          }
        }

        const now = new Date().toISOString();
        const newMovements: InventoryMovement[] = [];
        const updatedInventory = s.inventory.map((inv) => {
          const qty = demandByLot.get(inv.lotRefId);
          if (!qty) return inv;
          const afterAvail = round2(inv.availableKg - qty);
          const afterRes = round2(inv.reservedKg + qty);
          const lot = s.lots.find((l) => l.id === inv.lotRefId);
          newMovements.push({
            id: uid('mv'),
            timestamp: now,
            branchId: inv.branchId,
            lotRefId: inv.lotRefId,
            lotCode: lot?.lotId ?? inv.lotRefId,
            produceId: inv.produceId,
            type: 'reserve',
            quantityKg: qty,
            beforeAvailableKg: inv.availableKg,
            afterAvailableKg: afterAvail,
            beforeReservedKg: inv.reservedKg,
            afterReservedKg: afterRes,
            referenceDocId: order.refId,
            actorRole: s.settings.activeRole,
            note: `Reserved for wholesale order ${order.refId}`,
          });
          return {
            ...inv,
            availableKg: afterAvail,
            reservedKg: afterRes,
            status: deriveInventoryStatus({ ...inv, availableKg: afterAvail, reservedKg: afterRes }),
            updatedAt: now,
          };
        });

        set({
          inventory: updatedInventory,
          movements: [...newMovements, ...s.movements],
          orders: s.orders.map((o) =>
            o.id === orderId ? { ...o, status: 'confirmed', updatedAt: now } : o
          ),
          activity: [
            makeActivity(s.settings.activeRole, 'orders', 'confirmed', order.refId, `Confirmed order & reserved allocated lot stock.`),
            ...s.activity,
          ].slice(0, 120),
        });
        return { ok: true };
      },

      cancelOrder: (orderId, reason) => {
        const s = get();
        const order = s.orders.find((o) => o.id === orderId);
        if (!order) return { ok: false, error: 'Order not found.' };
        if (order.status === 'cancelled' || order.status === 'returned') {
          return { ok: false, error: 'Order is already cancelled or returned.' };
        }
        if (order.status === 'dispatched' || order.status === 'invoiced' || order.status === 'partial_paid' || order.status === 'paid') {
          return { ok: false, error: 'Dispatched/invoiced orders cannot be cancelled directly. Use Return / Reversal instead.' };
        }
        const now = new Date().toISOString();
        let updatedInv = s.inventory;
        const newMovements: InventoryMovement[] = [];

        if (order.status === 'confirmed') {
          const releaseByLot = new Map<string, number>();
          for (const l of order.lines) {
            releaseByLot.set(l.lotRefId, round2((releaseByLot.get(l.lotRefId) ?? 0) + l.quantityKg));
          }
          updatedInv = s.inventory.map((inv) => {
            const qty = releaseByLot.get(inv.lotRefId);
            if (!qty) return inv;
            const releaseQty = Math.min(qty, inv.reservedKg);
            const afterAvail = round2(inv.availableKg + releaseQty);
            const afterRes = round2(inv.reservedKg - releaseQty);
            const lot = s.lots.find((l) => l.id === inv.lotRefId);
            newMovements.push({
              id: uid('mv'),
              timestamp: now,
              branchId: inv.branchId,
              lotRefId: inv.lotRefId,
              lotCode: lot?.lotId ?? inv.lotRefId,
              produceId: inv.produceId,
              type: 'release',
              quantityKg: releaseQty,
              beforeAvailableKg: inv.availableKg,
              afterAvailableKg: afterAvail,
              beforeReservedKg: inv.reservedKg,
              afterReservedKg: afterRes,
              referenceDocId: order.refId,
              actorRole: s.settings.activeRole,
              note: `Released reservation: order ${order.refId} cancelled${reason ? ` (${reason})` : ''}`,
            });
            return {
              ...inv,
              availableKg: afterAvail,
              reservedKg: afterRes,
              status: deriveInventoryStatus({ ...inv, availableKg: afterAvail, reservedKg: afterRes }),
              updatedAt: now,
            };
          });
        }

        set({
          inventory: updatedInv,
          movements: [...newMovements, ...s.movements],
          orders: s.orders.map((o) =>
            o.id === orderId
              ? { ...o, status: 'cancelled', notes: `${o.notes}\nCancelled: ${reason || 'No reason given'}`.trim(), updatedAt: now }
              : o
          ),
          activity: [
            makeActivity(s.settings.activeRole, 'orders', 'cancelled', order.refId, `Cancelled order ${order.refId}${order.status === 'confirmed' ? ' and released reserved stock.' : '.'}`),
            ...s.activity,
          ].slice(0, 120),
        });
        return { ok: true };
      },

      postInvoice: (orderId) => {
        const s = get();
        const order = s.orders.find((o) => o.id === orderId);
        if (!order) return { ok: false, error: 'Order not found.' };
        if (order.invoiceNo) return { ok: false, error: `Invoice ${order.invoiceNo} is already posted.` };
        if (order.status !== 'confirmed' && order.status !== 'dispatched') {
          return { ok: false, error: 'Only confirmed or dispatched orders can be invoiced.' };
        }
        const now = new Date().toISOString();
        const invoiceNo = nextRef(s.settings.refPrefixes.invoice, s.orders.filter((o) => Boolean(o.invoiceNo)).length);
        const ledgerEntry: AccountLedgerEntry = {
          id: uid('ldg'),
          refId: `${s.settings.refPrefixes.ledger}-${String(s.ledger.length + 1).padStart(3, '0')}`,
          partyId: order.buyerId,
          branchId: order.branchId,
          date: now,
          dueDate: order.dueDate,
          entryType: 'sale',
          direction: 'debit',
          amount: order.grandTotal,
          referenceDoc: invoiceNo,
          notes: `Wholesale invoice posted for ${order.refId}`,
          createdAt: now,
        };
        set({
          orders: s.orders.map((o) =>
            o.id === orderId ? { ...o, invoiceNo, status: o.status === 'confirmed' ? 'invoiced' : o.status, updatedAt: now } : o
          ),
          ledger: [ledgerEntry, ...s.ledger],
          activity: [
            makeActivity(s.settings.activeRole, 'orders', 'invoiced', invoiceNo, `Posted invoice ${invoiceNo} for order ${order.refId}.`),
            ...s.activity,
          ].slice(0, 120),
        });
        return { ok: true };
      },

      recordOrderPayment: (orderId, amount, method, notes) => {
        const s = get();
        const order = s.orders.find((o) => o.id === orderId);
        if (!order) return { ok: false, error: 'Order not found.' };
        if (order.status === 'cancelled' || order.status === 'draft' || order.status === 'returned') {
          return { ok: false, error: 'Payments can only be recorded on active confirmed/dispatched/invoiced orders.' };
        }
        if (amount <= 0) return { ok: false, error: 'Payment amount must be greater than zero.' };
        if (amount > order.balanceDue + 0.01) {
          return { ok: false, error: `Amount exceeds remaining balance of ₹${order.balanceDue.toFixed(2)}.` };
        }

        const now = new Date().toISOString();
        const newPaid = round2(order.paidAmount + amount);
        const newDue = round2(Math.max(0, order.grandTotal - newPaid));
        const newStatus: WholesaleOrder['status'] = newDue <= 0 ? 'paid' : 'partial_paid';
        const invoiceNo =
          order.invoiceNo ??
          nextRef(s.settings.refPrefixes.invoice, s.orders.filter((o) => Boolean(o.invoiceNo)).length);

        const newLedger: AccountLedgerEntry[] = [];
        if (!order.invoiceNo) {
          newLedger.push({
            id: uid('ldg'),
            refId: `${s.settings.refPrefixes.ledger}-${String(s.ledger.length + 1).padStart(3, '0')}`,
            partyId: order.buyerId,
            branchId: order.branchId,
            date: now,
            dueDate: order.dueDate,
            entryType: 'sale',
            direction: 'debit',
            amount: order.grandTotal,
            referenceDoc: invoiceNo,
            notes: `Auto-posted invoice for ${order.refId}`,
            createdAt: now,
          });
        }
        newLedger.unshift({
          id: uid('ldg'),
          refId: `${s.settings.refPrefixes.ledger}-${String(s.ledger.length + newLedger.length + 1).padStart(3, '0')}`,
          partyId: order.buyerId,
          branchId: order.branchId,
          date: now,
          entryType: 'payment_in',
          direction: 'credit',
          amount,
          referenceDoc: `${invoiceNo} (${method})`,
          paymentMethod: method,
          simulated: true,
          notes: notes?.trim() || `Demo ${method} receipt against ${order.refId}`,
          createdAt: now,
        });

        set({
          orders: s.orders.map((o) =>
            o.id === orderId ? { ...o, invoiceNo, paidAmount: newPaid, balanceDue: newDue, status: newStatus, updatedAt: now } : o
          ),
          ledger: [...newLedger, ...s.ledger],
          activity: [
            makeActivity(s.settings.activeRole, 'orders', 'payment', order.refId, `Recorded simulated ₹${amount.toFixed(2)} (${method}) receipt.`),
            ...s.activity,
          ].slice(0, 120),
        });
        return { ok: true };
      },

      returnOrder: (orderId, restock, note) => {
        const s = get();
        const order = s.orders.find((o) => o.id === orderId);
        if (!order) return { ok: false, error: 'Order not found.' };
        if (order.status === 'returned' || order.status === 'cancelled' || order.status === 'draft') {
          return { ok: false, error: 'This order cannot be returned.' };
        }
        const now = new Date().toISOString();
        const qtyByLot = new Map<string, number>();
        for (const l of order.lines) {
          qtyByLot.set(l.lotRefId, round2((qtyByLot.get(l.lotRefId) ?? 0) + l.quantityKg));
        }
        const newMovements: InventoryMovement[] = [];
        let updatedInv = s.inventory;

        if (restock) {
          updatedInv = s.inventory.map((inv) => {
            const qty = qtyByLot.get(inv.lotRefId);
            if (!qty) return inv;
            const lot = s.lots.find((l) => l.id === inv.lotRefId);
            const afterAvail = round2(inv.availableKg + qty);
            const afterSold = round2(Math.max(0, inv.soldKg - qty));
            newMovements.push({
              id: uid('mv'),
              timestamp: now,
              branchId: inv.branchId,
              lotRefId: inv.lotRefId,
              lotCode: lot?.lotId ?? inv.lotRefId,
              produceId: inv.produceId,
              type: 'return',
              quantityKg: qty,
              beforeAvailableKg: inv.availableKg,
              afterAvailableKg: afterAvail,
              beforeReservedKg: inv.reservedKg,
              afterReservedKg: inv.reservedKg,
              referenceDocId: order.refId,
              actorRole: s.settings.activeRole,
              note: note?.trim() || `Buyer return restocked from ${order.refId}`,
            });
            return {
              ...inv,
              availableKg: afterAvail,
              soldKg: afterSold,
              status: deriveInventoryStatus({ ...inv, availableKg: afterAvail }),
              updatedAt: now,
            };
          });
        }

        const ledgerEntry: AccountLedgerEntry = {
          id: uid('ldg'),
          refId: `${s.settings.refPrefixes.ledger}-${String(s.ledger.length + 1).padStart(3, '0')}`,
          partyId: order.buyerId,
          branchId: order.branchId,
          date: now,
          entryType: 'return_credit',
          direction: 'credit',
          amount: order.grandTotal,
          referenceDoc: order.invoiceNo ?? order.refId,
          notes: note?.trim() || `Return credit note for ${order.refId}`,
          createdAt: now,
        };

        set({
          inventory: updatedInv,
          movements: [...newMovements, ...s.movements],
          ledger: [ledgerEntry, ...s.ledger],
          orders: s.orders.map((o) =>
            o.id === orderId ? { ...o, status: 'returned', balanceDue: 0, updatedAt: now } : o
          ),
          activity: [
            makeActivity(s.settings.activeRole, 'orders', 'returned', order.refId, `Processed order return & issued credit note${restock ? ' (restocked).' : '.'}`),
            ...s.activity,
          ].slice(0, 120),
        });
        return { ok: true };
      },

      archiveOrder: (orderId, archived) => {
        set((s) => ({
          orders: s.orders.map((o) =>
            o.id === orderId ? { ...o, archived, updatedAt: new Date().toISOString() } : o
          ),
        }));
        return { ok: true };
      },

      // DISPATCH & CRATES
      createDispatch: (input) => {
        const s = get();
        const order = s.orders.find((o) => o.id === input.orderId);
        if (!order) return { ok: false, error: 'Please select a valid wholesale order.' };
        if (order.status === 'draft' || order.status === 'cancelled' || order.status === 'returned') {
          return { ok: false, error: `Cannot dispatch a ${order.status} order.` };
        }
        if (input.cratesIssued < 0) return { ok: false, error: 'Crates issued cannot be negative.' };

        const now = new Date().toISOString();
        const created: DispatchManifest = {
          id: uid('dsp'),
          refId: nextRef(s.settings.refPrefixes.dispatch, s.dispatches.length),
          orderId: order.id,
          branchId: order.branchId,
          vehicleNumber: input.vehicleNumber.trim().toUpperCase(),
          routeLabel: input.routeLabel.trim(),
          driverName: input.driverName.trim(),
          driverPhone: input.driverPhone.trim(),
          cratesIssued: input.cratesIssued,
          cratesReturned: 0,
          dispatchTime: input.dispatchTime || now,
          receiverName: input.receiverName.trim(),
          notes: input.notes,
          status: input.markDispatchedNow ? 'in_transit' : 'scheduled',
          archived: false,
          createdAt: now,
          updatedAt: now,
        };

        let updatedInv = s.inventory;
        const newMovements: InventoryMovement[] = [];
        let updatedOrders = s.orders;
        let updatedLedger = s.ledger;

        if (input.markDispatchedNow && order.status === 'confirmed') {
          // Move reserved -> sold atomically (no double deduction)
          const soldByLot = new Map<string, number>();
          for (const l of order.lines) {
            soldByLot.set(l.lotRefId, round2((soldByLot.get(l.lotRefId) ?? 0) + l.quantityKg));
          }
          updatedInv = s.inventory.map((inv) => {
            const qty = soldByLot.get(inv.lotRefId);
            if (!qty) return inv;
            const takeFromReserved = Math.min(qty, inv.reservedKg);
            const afterRes = round2(inv.reservedKg - takeFromReserved);
            const afterSold = round2(inv.soldKg + qty);
            const lot = s.lots.find((l) => l.id === inv.lotRefId);
            newMovements.push({
              id: uid('mv'),
              timestamp: now,
              branchId: inv.branchId,
              lotRefId: inv.lotRefId,
              lotCode: lot?.lotId ?? inv.lotRefId,
              produceId: inv.produceId,
              type: 'sell',
              quantityKg: qty,
              beforeAvailableKg: inv.availableKg,
              afterAvailableKg: inv.availableKg,
              beforeReservedKg: inv.reservedKg,
              afterReservedKg: afterRes,
              referenceDocId: created.refId,
              actorRole: s.settings.activeRole,
              note: `Dispatched ${created.refId} (${order.refId})`,
            });
            return {
              ...inv,
              reservedKg: afterRes,
              soldKg: afterSold,
              status: deriveInventoryStatus({ ...inv, reservedKg: afterRes }),
              updatedAt: now,
            };
          });

          const invoiceNo =
            order.invoiceNo ??
            nextRef(s.settings.refPrefixes.invoice, s.orders.filter((o) => Boolean(o.invoiceNo)).length);

          if (!order.invoiceNo) {
            updatedLedger = [
              {
                id: uid('ldg'),
                refId: `${s.settings.refPrefixes.ledger}-${String(s.ledger.length + 1).padStart(3, '0')}`,
                partyId: order.buyerId,
                branchId: order.branchId,
                date: now,
                dueDate: order.dueDate,
                entryType: 'sale',
                direction: 'debit',
                amount: order.grandTotal,
                referenceDoc: invoiceNo,
                notes: `Auto-invoiced on dispatch ${created.refId}`,
                createdAt: now,
              },
              ...s.ledger,
            ];
          }

          updatedOrders = s.orders.map((o) =>
            o.id === order.id ? { ...o, invoiceNo, status: 'dispatched', updatedAt: now } : o
          );
        }

        set({
          dispatches: [created, ...s.dispatches],
          inventory: updatedInv,
          movements: [...newMovements, ...s.movements],
          orders: updatedOrders,
          ledger: updatedLedger,
          activity: [
            makeActivity(s.settings.activeRole, 'dispatch', input.markDispatchedNow ? 'dispatched' : 'scheduled', created.refId, `${input.markDispatchedNow ? 'Dispatched' : 'Scheduled'} ${order.refId} via ${created.vehicleNumber} (${created.cratesIssued} crates).`),
            ...s.activity,
          ].slice(0, 120),
        });
        return { ok: true, data: created };
      },

      updateDispatchStatus: (dispatchId, status, note) => {
        const s = get();
        const dsp = s.dispatches.find((d) => d.id === dispatchId);
        if (!dsp) return { ok: false, error: 'Dispatch manifest not found.' };
        const now = new Date().toISOString();
        set({
          dispatches: s.dispatches.map((d) =>
            d.id === dispatchId
              ? {
                  ...d,
                  status,
                  deliveredTime: status === 'delivered' || status === 'crates_pending' || status === 'closed' ? d.deliveredTime ?? now : d.deliveredTime,
                  notes: note ? `${d.notes}\n${note}`.trim() : d.notes,
                  updatedAt: now,
                }
              : d
          ),
          activity: [
            makeActivity(s.settings.activeRole, 'dispatch', status, dsp.refId, `Updated dispatch ${dsp.refId} status to ${status.replace('_', ' ')}.`),
            ...s.activity,
          ].slice(0, 120),
        });
        return { ok: true };
      },

      recordCrateReturn: (dispatchId, additionalReturned, note) => {
        const s = get();
        const dsp = s.dispatches.find((d) => d.id === dispatchId);
        if (!dsp) return { ok: false, error: 'Dispatch manifest not found.' };
        if (additionalReturned <= 0) return { ok: false, error: 'Return count must be greater than zero.' };
        const newReturned = dsp.cratesReturned + additionalReturned;
        if (newReturned > dsp.cratesIssued) {
          return {
            ok: false,
            error: `Returned crates (${newReturned}) cannot exceed issued crates (${dsp.cratesIssued}).`,
          };
        }
        const now = new Date().toISOString();
        const newStatus: DispatchStatus = newReturned === dsp.cratesIssued ? 'closed' : 'crates_pending';
        set({
          dispatches: s.dispatches.map((d) =>
            d.id === dispatchId
              ? {
                  ...d,
                  cratesReturned: newReturned,
                  status: newStatus,
                  notes: note ? `${d.notes}\nCrate return: +${additionalReturned} (${note})`.trim() : d.notes,
                  updatedAt: now,
                }
              : d
          ),
          activity: [
            makeActivity(s.settings.activeRole, 'dispatch', 'crates_returned', dsp.refId, `Returned ${additionalReturned} crates (${newReturned}/${dsp.cratesIssued}).`),
            ...s.activity,
          ].slice(0, 120),
        });
        return { ok: true };
      },

      // PARTIES & ACCOUNTS
      addParty: (input) => {
        const s = get();
        if (!input.name.trim() || !input.phone.trim()) {
          return { ok: false, error: 'Party name and phone number are required.' };
        }
        const now = new Date().toISOString();
        const created: PartyAccount = {
          ...input,
          id: uid('pty'),
          refId: `${s.settings.refPrefixes.account}-${String(s.parties.length + 101)}`,
          createdAt: now,
          updatedAt: now,
        };
        set({
          parties: [created, ...s.parties],
          activity: [
            makeActivity(s.settings.activeRole, 'accounts', 'created', created.refId, `Added ${created.type} account ${created.name}.`),
            ...s.activity,
          ].slice(0, 120),
        });
        return { ok: true, data: created };
      },

      updateParty: (id, patch) => {
        const s = get();
        const existing = s.parties.find((p) => p.id === id);
        if (!existing) return { ok: false, error: 'Account not found.' };
        set({
          parties: s.parties.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p)),
          activity: [
            makeActivity(s.settings.activeRole, 'accounts', 'updated', existing.refId, `Updated account ${existing.name}.`),
            ...s.activity,
          ].slice(0, 120),
        });
        return { ok: true };
      },

      archiveParty: (id, archived) => {
        set((s) => ({
          parties: s.parties.map((p) =>
            p.id === id ? { ...p, status: archived ? 'archived' : 'active', updatedAt: new Date().toISOString() } : p
          ),
        }));
        return { ok: true };
      },

      recordPartyPayment: (input) => {
        const s = get();
        const party = s.parties.find((p) => p.id === input.partyId);
        if (!party) return { ok: false, error: 'Account not found.' };
        if (input.amount <= 0) return { ok: false, error: 'Payment amount must be greater than zero.' };
        const now = new Date().toISOString();
        const created: AccountLedgerEntry = {
          id: uid('ldg'),
          refId: `${s.settings.refPrefixes.ledger}-${String(s.ledger.length + 1).padStart(3, '0')}`,
          partyId: party.id,
          branchId: input.branchId,
          date: now,
          entryType: input.entryType,
          direction: input.entryType === 'payment_in' ? 'credit' : 'debit',
          amount: round2(input.amount),
          referenceDoc: `SIM-${input.paymentMethod.replace(/\W+/g, '').slice(0, 4).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`,
          paymentMethod: input.paymentMethod,
          simulated: true,
          notes: input.notes.trim() || `Simulated ${input.entryType === 'payment_in' ? 'receipt' : 'payout'} via ${input.paymentMethod}`,
          createdAt: now,
        };
        set({
          ledger: [created, ...s.ledger],
          activity: [
            makeActivity(s.settings.activeRole, 'accounts', 'settlement', party.refId, `Recorded simulated ₹${input.amount.toFixed(2)} ${input.entryType === 'payment_in' ? 'receipt' : 'payout'} (${party.name}).`),
            ...s.activity,
          ].slice(0, 120),
        });
        return { ok: true, data: created };
      },

      // BACKUP & RESET
      exportStateJson: () => {
        const s = get();
        const now = new Date().toISOString();
        set({ lastBackupAt: now });
        return {
          schemaVersion: SCHEMA_VERSION,
          branches: s.branches,
          produce: s.produce,
          parties: s.parties,
          lots: s.lots,
          inventory: s.inventory,
          movements: s.movements,
          orders: s.orders,
          dispatches: s.dispatches,
          ledger: s.ledger,
          activity: s.activity,
          settings: s.settings,
          lastBackupAt: now,
        };
      },

      restoreBackup: (raw) => {
        const parsed = backupSchema.safeParse(raw);
        if (!parsed.success) {
          return { ok: false, error: 'Invalid backup file format or missing required collections.' };
        }
        const data = parsed.data as unknown as FreshStockState;
        set({
          ...data,
          schemaVersion: SCHEMA_VERSION,
          activity: [
            makeActivity(data.settings.activeRole, 'settings', 'restored', 'BACKUP', 'Restored workspace state from JSON backup.'),
            ...(data.activity ?? []),
          ].slice(0, 120),
        });
        return { ok: true };
      },

      resetDemoData: () => {
        set({ ...createSeedState() });
      },
    }),
    {
      name: 'leo_freshstock_v1',
      storage: safeStorage,
      version: SCHEMA_VERSION,
      partialize: (s) => ({
        schemaVersion: s.schemaVersion,
        branches: s.branches,
        produce: s.produce,
        parties: s.parties,
        lots: s.lots,
        inventory: s.inventory,
        movements: s.movements,
        orders: s.orders,
        dispatches: s.dispatches,
        ledger: s.ledger,
        activity: s.activity,
        settings: s.settings,
        lastBackupAt: s.lastBackupAt,
      }),
    }
  )
);
