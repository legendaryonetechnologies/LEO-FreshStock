import type {
  AccountLedgerEntry,
  DispatchManifest,
  FreshStockState,
  InventoryRecord,
  OrderLineItem,
  PartyAccount,
  ReceivingLot,
  WholesaleOrder,
} from '@/types/models';
import { daysBetween, round2 } from './utils';

export function computeNetWeight(grossKg: number, tareKg: number): number {
  return round2(Math.max(0, grossKg - tareKg));
}

export function computeLotTotalCost(netKg: number, ratePerKg: number): number {
  return round2(Math.max(0, netKg) * Math.max(0, ratePerKg));
}

export function computeOrderLine(
  line: Omit<OrderLineItem, 'lineSubtotal' | 'lineDiscount' | 'lineNet'>
): OrderLineItem {
  const qty = Math.max(0, line.quantityKg);
  const rate = Math.max(0, line.sellingRatePerKg);
  const discPct = Math.min(100, Math.max(0, line.discountPercent));
  const lineSubtotal = round2(qty * rate);
  const lineDiscount = round2((lineSubtotal * discPct) / 100);
  const lineNet = round2(lineSubtotal - lineDiscount);
  return {
    ...line,
    quantityKg: qty,
    sellingRatePerKg: rate,
    discountPercent: discPct,
    lineSubtotal,
    lineDiscount,
    lineNet,
  };
}

export function computeOrderTotals(
  lines: OrderLineItem[],
  taxPercent: number,
  paidAmount: number
): {
  subtotal: number;
  discountTotal: number;
  taxAmount: number;
  grandTotal: number;
  paidAmount: number;
  balanceDue: number;
} {
  const subtotal = round2(lines.reduce((s, l) => s + l.lineSubtotal, 0));
  const discountTotal = round2(lines.reduce((s, l) => s + l.lineDiscount, 0));
  const taxable = round2(Math.max(0, subtotal - discountTotal));
  const safeTaxPct = Math.max(0, Math.min(28, taxPercent));
  const taxAmount = round2((taxable * safeTaxPct) / 100);
  const grandTotal = round2(taxable + taxAmount);
  const safePaid = round2(Math.max(0, paidAmount));
  const balanceDue = round2(Math.max(0, grandTotal - safePaid));
  return { subtotal, discountTotal, taxAmount, grandTotal, paidAmount: safePaid, balanceDue };
}

export function computeOrderMargin(order: WholesaleOrder): {
  revenue: number;
  cogs: number;
  marginAmount: number;
  marginPercent: number;
} {
  const revenue = round2(order.lines.reduce((s, l) => s + l.lineNet, 0));
  const cogs = round2(order.lines.reduce((s, l) => s + l.quantityKg * l.purchaseRateSnapshot, 0));
  const marginAmount = round2(revenue - cogs);
  const marginPercent = revenue > 0 ? round2((marginAmount / revenue) * 100) : 0;
  return { revenue, cogs, marginAmount, marginPercent };
}

/**
 * Computes net balance for a party from opening balance + ledger entries.
 * For buyers: positive = buyer owes us.
 * For suppliers: positive = we owe supplier.
 */
export function computePartyBalance(party: PartyAccount, entries: AccountLedgerEntry[]): number {
  const partyEntries = entries.filter((e) => e.partyId === party.id);
  let bal = party.openingBalance;
  for (const e of partyEntries) {
    if (party.type === 'supplier') {
      // Suppliers: credit increases payable (we owe more), debit decreases payable
      bal += e.direction === 'credit' ? e.amount : -e.amount;
    } else {
      // Buyers (or both defaulting to receivable view): debit increases receivable, credit decreases
      bal += e.direction === 'debit' ? e.amount : -e.amount;
    }
  }
  return round2(bal);
}

export function deriveInventoryStatus(
  inv: Pick<InventoryRecord, 'availableKg' | 'reservedKg' | 'expiryEstimate' | 'status'>
): InventoryRecord['status'] {
  if (inv.status === 'archived' || inv.status === 'quarantined') return inv.status;
  if (inv.availableKg <= 0 && inv.reservedKg <= 0) return 'depleted';
  const daysLeft = daysBetween(new Date().toISOString(), inv.expiryEstimate);
  if (daysLeft <= 1) return 'urgent';
  if (daysLeft <= 3) return 'aging';
  return 'fresh';
}

export function getFefoSortedInventory(
  inventory: InventoryRecord[],
  opts?: { branchId?: string; produceId?: string; onlyAvailable?: boolean }
): InventoryRecord[] {
  return inventory
    .filter((i) => i.status !== 'archived' && i.status !== 'quarantined')
    .filter((i) => (!opts?.branchId || opts.branchId === 'all' ? true : i.branchId === opts.branchId))
    .filter((i) => (!opts?.produceId ? true : i.produceId === opts.produceId))
    .filter((i) => (opts?.onlyAvailable ? i.availableKg > 0 : true))
    .slice()
    .sort((a, b) => new Date(a.expiryEstimate).getTime() - new Date(b.expiryEstimate).getTime());
}

export interface DashboardMetrics {
  dailyArrivalsKg: number;
  dailyArrivalsCount: number;
  avgStockAgeDays: number;
  totalAvailableKg: number;
  totalReservedKg: number;
  spoilageKg: number;
  spoilageValue: number;
  grossSales: number;
  activeOrdersCount: number;
  customerDues: number;
  overdueCustomersCount: number;
  dispatchesCount: number;
  pendingCrates: number;
  urgentLotsCount: number;
  grossMarginAmount: number;
  grossMarginPercent: number;
}

export function computeDashboardMetrics(
  state: FreshStockState,
  branchId: string,
  rangeDays: number
): DashboardMetrics {
  const cutoffMs = Date.now() - rangeDays * 24 * 60 * 60 * 1000;
  const inBranch = (bId: string) => branchId === 'all' || bId === branchId;
  const inRange = (iso: string) => new Date(iso).getTime() >= cutoffMs;

  const lotsMap = new Map<string, ReceivingLot>(state.lots.map((l) => [l.id, l]));

  const rangeLots = state.lots.filter(
    (l) => inBranch(l.branchId) && l.status !== 'rejected' && l.status !== 'archived' && inRange(l.arrivalTime)
  );
  const dailyArrivalsKg = round2(rangeLots.reduce((s, l) => s + l.netWeightKg, 0));

  const activeInv = state.inventory.filter((i) => inBranch(i.branchId) && i.status !== 'archived');
  const inStockInv = activeInv.filter((i) => i.availableKg > 0 || i.reservedKg > 0);
  const totalAvailableKg = round2(inStockInv.reduce((s, i) => s + i.availableKg, 0));
  const totalReservedKg = round2(inStockInv.reduce((s, i) => s + i.reservedKg, 0));

  const ages = inStockInv.map((i) => {
    const lot = lotsMap.get(i.lotRefId);
    return Math.max(0, daysBetween(lot?.arrivalTime ?? i.createdAt));
  });
  const avgStockAgeDays = ages.length > 0 ? round2(ages.reduce((s, a) => s + a, 0) / ages.length) : 0;

  const wastageMovements = state.movements.filter(
    (m) => inBranch(m.branchId) && m.type === 'wastage' && inRange(m.timestamp)
  );
  const spoilageKg = round2(wastageMovements.reduce((s, m) => s + m.quantityKg, 0));
  const spoilageValue = round2(
    wastageMovements.reduce((s, m) => {
      const lot = lotsMap.get(m.lotRefId);
      return s + m.quantityKg * (lot?.purchaseRatePerKg ?? 0);
    }, 0)
  );

  const validOrders = state.orders.filter(
    (o) =>
      inBranch(o.branchId) &&
      !o.archived &&
      o.status !== 'cancelled' &&
      o.status !== 'draft' &&
      o.status !== 'returned' &&
      inRange(o.orderDate)
  );
  const grossSales = round2(validOrders.reduce((s, o) => s + o.grandTotal, 0));

  let revSum = 0;
  let cogsSum = 0;
  for (const o of validOrders) {
    const m = computeOrderMargin(o);
    revSum += m.revenue;
    cogsSum += m.cogs;
  }
  const grossMarginAmount = round2(revSum - cogsSum);
  const grossMarginPercent = revSum > 0 ? round2((grossMarginAmount / revSum) * 100) : 0;

  const allUnpaidOrders = state.orders.filter(
    (o) =>
      inBranch(o.branchId) &&
      !o.archived &&
      o.status !== 'cancelled' &&
      o.status !== 'draft' &&
      o.status !== 'returned' &&
      o.balanceDue > 0
  );
  const customerDues = round2(allUnpaidOrders.reduce((s, o) => s + o.balanceDue, 0));
  const overdueSet = new Set(
    allUnpaidOrders
      .filter((o) => new Date(o.dueDate).getTime() < Date.now())
      .map((o) => o.buyerId)
  );

  const dispatches: DispatchManifest[] = state.dispatches.filter(
    (d) => inBranch(d.branchId) && !d.archived && d.status !== 'cancelled' && inRange(d.dispatchTime)
  );
  const pendingCrates = state.dispatches
    .filter((d) => inBranch(d.branchId) && !d.archived && d.status !== 'cancelled')
    .reduce((s, d) => s + Math.max(0, d.cratesIssued - d.cratesReturned), 0);

  const urgentLotsCount = inStockInv.filter((i) => {
    const dLeft = daysBetween(new Date().toISOString(), i.expiryEstimate);
    return dLeft <= state.settings.fefoAlertDays;
  }).length;

  return {
    dailyArrivalsKg,
    dailyArrivalsCount: rangeLots.length,
    avgStockAgeDays,
    totalAvailableKg,
    totalReservedKg,
    spoilageKg,
    spoilageValue,
    grossSales,
    activeOrdersCount: validOrders.length,
    customerDues,
    overdueCustomersCount: overdueSet.size,
    dispatchesCount: dispatches.length,
    pendingCrates,
    urgentLotsCount,
    grossMarginAmount,
    grossMarginPercent,
  };
}
