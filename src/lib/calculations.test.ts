import { describe, expect, it, beforeEach } from 'vitest';
import {
  computeLotTotalCost,
  computeNetWeight,
  computeOrderLine,
  computeOrderMargin,
  computeOrderTotals,
  computePartyBalance,
  getFefoSortedInventory,
} from './calculations';
import { useFreshStockStore } from '@/store/useFreshStockStore';
import type { AccountLedgerEntry, PartyAccount } from '@/types/models';

describe('LEO FreshStock calculations', () => {
  it('computes net weight and lot cost safely without negatives', () => {
    expect(computeNetWeight(545, 36)).toBe(509);
    expect(computeNetWeight(20, 35)).toBe(0);
    expect(computeLotTotalCost(509, 23)).toBe(11707);
    expect(computeLotTotalCost(100, 33.335)).toBe(3333.5);
  });

  it('computes order line totals, GST/tax, and balance due', () => {
    const line1 = computeOrderLine({
      id: 'ln1',
      lotRefId: 'lot_1',
      lotCode: 'LOT-001',
      produceId: 'prd_1',
      produceName: 'Hybrid Tomato',
      grade: 'A',
      quantityKg: 100,
      sellingRatePerKg: 35,
      discountPercent: 10,
      purchaseRateSnapshot: 24,
    });
    expect(line1.lineSubtotal).toBe(3500);
    expect(line1.lineDiscount).toBe(350);
    expect(line1.lineNet).toBe(3150);

    const totals = computeOrderTotals([line1], 5, 1000);
    expect(totals.subtotal).toBe(3500);
    expect(totals.discountTotal).toBe(350);
    expect(totals.taxAmount).toBe(157.5);
    expect(totals.grandTotal).toBe(3307.5);
    expect(totals.balanceDue).toBe(2307.5);

    const margin = computeOrderMargin({
      id: 'o1',
      refId: 'ORD-1',
      branchId: 'br_cbe',
      buyerId: 'buy_1',
      orderDate: new Date().toISOString(),
      dueDate: new Date().toISOString(),
      creditTerms: 'Net 7',
      lines: [line1],
      ...totals,
      taxPercent: 5,
      status: 'confirmed',
      notes: '',
      archived: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    expect(margin.cogs).toBe(2400);
    expect(margin.marginAmount).toBe(750);
    expect(margin.marginPercent).toBe(23.81);
  });

  it('computes buyer receivable and supplier payable balances accurately', () => {
    const buyer: PartyAccount = {
      id: 'b1', refId: 'ACC-1', name: 'Test Buyer', type: 'buyer',
      contactPerson: 'A', phone: '999', email: '', city: 'CBE', address: '', gstin: '',
      creditTerms: 'Net 7', openingBalance: 1000, status: 'active',
      createdAt: '', updatedAt: '',
    };
    const entries: AccountLedgerEntry[] = [
      { id: 'e1', refId: 'L1', partyId: 'b1', branchId: 'br_cbe', date: '', entryType: 'sale', direction: 'debit', amount: 5000, referenceDoc: 'INV-1', notes: '', createdAt: '' },
      { id: 'e2', refId: 'L2', partyId: 'b1', branchId: 'br_cbe', date: '', entryType: 'payment_in', direction: 'credit', amount: 2500, referenceDoc: 'RCP-1', notes: '', createdAt: '' },
    ];
    expect(computePartyBalance(buyer, entries)).toBe(3500);

    const supplier: PartyAccount = { ...buyer, id: 's1', type: 'supplier', openingBalance: 2000 };
    const supEntries: AccountLedgerEntry[] = [
      { id: 'e3', refId: 'L3', partyId: 's1', branchId: 'br_cbe', date: '', entryType: 'purchase', direction: 'credit', amount: 8000, referenceDoc: 'RCV-1', notes: '', createdAt: '' },
      { id: 'e4', refId: 'L4', partyId: 's1', branchId: 'br_cbe', date: '', entryType: 'payment_out', direction: 'debit', amount: 3000, referenceDoc: 'PAY-1', notes: '', createdAt: '' },
    ];
    expect(computePartyBalance(supplier, supEntries)).toBe(7000);
  });

  it('sorts FEFO inventory by earliest expiry first', () => {
    const store = useFreshStockStore.getState();
    const sorted = getFefoSortedInventory(store.inventory, { onlyAvailable: true });
    for (let i = 1; i < sorted.length; i++) {
      const prev = new Date(sorted[i - 1].expiryEstimate).getTime();
      const curr = new Date(sorted[i].expiryEstimate).getTime();
      expect(curr).toBeGreaterThanOrEqual(prev);
    }
  });
});

describe('LEO FreshStock end-to-end store journey', () => {
  beforeEach(() => {
    useFreshStockStore.getState().resetDemoData();
  });

  it('completes lot receive → accept → confirm order → dispatch (no double deduction) → wastage', () => {
    const store = useFreshStockStore.getState();
    const lotRes = store.addLot(
      {
        branchId: 'br_cbe',
        supplierId: 'sup_1',
        produceId: 'prd_tom_a',
        lotId: 'LOT-TEST-999',
        arrivalTime: new Date().toISOString(),
        grossWeightKg: 118,
        tareWeightKg: 18,
        cratesCount: 10,
        grade: 'A',
        purchaseRatePerKg: 25,
        vehicleNumber: 'TN 38 TEST',
        notes: 'Unit test lot',
      },
      true
    );
    expect(lotRes.ok).toBe(true);

    const invAfterReceive = useFreshStockStore.getState().inventory.find((i) => i.lotRefId === lotRes.data!.id)!;
    expect(invAfterReceive.availableKg).toBe(100);
    expect(invAfterReceive.reservedKg).toBe(0);

    // Block negative stock
    const badOrder = useFreshStockStore.getState().createOrder({
      branchId: 'br_cbe',
      buyerId: 'buy_1',
      dueDate: new Date().toISOString(),
      creditTerms: 'Net 7',
      taxPercent: 5,
      notes: '',
      confirmImmediately: true,
      lines: [{ lotRefId: lotRes.data!.id, quantityKg: 150, sellingRatePerKg: 40, discountPercent: 0 }],
    });
    expect(badOrder.ok).toBe(false);

    // Valid order for 40 kg (reserves stock)
    const ordRes = useFreshStockStore.getState().createOrder({
      branchId: 'br_cbe',
      buyerId: 'buy_1',
      dueDate: new Date().toISOString(),
      creditTerms: 'Net 7',
      taxPercent: 5,
      notes: 'Valid test order',
      confirmImmediately: true,
      lines: [{ lotRefId: lotRes.data!.id, quantityKg: 40, sellingRatePerKg: 40, discountPercent: 0 }],
    });
    expect(ordRes.ok).toBe(true);

    const invAfterReserve = useFreshStockStore.getState().inventory.find((i) => i.lotRefId === lotRes.data!.id)!;
    expect(invAfterReserve.availableKg).toBe(60);
    expect(invAfterReserve.reservedKg).toBe(40);

    // Dispatch moves reserved -> sold with NO double deduction from available
    const dspRes = useFreshStockStore.getState().createDispatch({
      orderId: ordRes.data!.id,
      vehicleNumber: 'TN 38 CV 9999',
      routeLabel: 'Test Route',
      driverName: 'Driver',
      driverPhone: '9999999999',
      cratesIssued: 4,
      dispatchTime: new Date().toISOString(),
      receiverName: 'Receiver',
      notes: '',
      markDispatchedNow: true,
    });
    expect(dspRes.ok).toBe(true);

    const invAfterDispatch = useFreshStockStore.getState().inventory.find((i) => i.lotRefId === lotRes.data!.id)!;
    expect(invAfterDispatch.availableKg).toBe(60);
    expect(invAfterDispatch.reservedKg).toBe(0);
    expect(invAfterDispatch.soldKg).toBe(40);

    // Log 5 kg wastage
    const wasteRes = useFreshStockStore.getState().recordWastage(invAfterDispatch.id, 5, 'Wilting', 'Heat damage');
    expect(wasteRes.ok).toBe(true);

    const invFinal = useFreshStockStore.getState().inventory.find((i) => i.lotRefId === lotRes.data!.id)!;
    expect(invFinal.availableKg).toBe(55);
    expect(invFinal.damagedKg).toBe(5);
    expect(invFinal.soldKg).toBe(40);
    // Conservation of mass: 55 + 0 + 40 + 5 === 100 kg
    expect(invFinal.availableKg + invFinal.reservedKg + invFinal.soldKg + invFinal.damagedKg).toBe(100);
  });
});
