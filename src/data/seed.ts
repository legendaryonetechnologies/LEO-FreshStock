import type {
  AccountLedgerEntry,
  ActivityLogEntry,
  AppSettings,
  Branch,
  DispatchManifest,
  FreshStockState,
  InventoryMovement,
  InventoryRecord,
  PartyAccount,
  ProduceItem,
  ReceivingLot,
  WholesaleOrder,
} from '@/types/models';
import { computeLotTotalCost, computeNetWeight, computeOrderLine, computeOrderTotals } from '@/lib/calculations';
import { round2 } from '@/lib/utils';

export const SCHEMA_VERSION = 1;

function relIso(daysOffset: number, hour = 7, minute = 30): string {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString();
}

export function createDefaultSettings(): AppSettings {
  return {
    businessName: 'LEO FreshStock',
    tagline: 'Where Innovation Meets Excellence',
    gstin: '33AAACL9821F1Z4',
    address: 'No. 42, Gandhi Market Yard, Coimbatore, Tamil Nadu 641001',
    phone: '+91 422 245 8100',
    email: 'ops@leofreshstock.demo',
    defaultTaxPercent: 5,
    defaultCrateTareKg: 1.8,
    lowStockThresholdKg: 60,
    fefoAlertDays: 2,
    currency: 'INR',
    dateFormat: 'dd MMM yyyy',
    theme: 'light',
    activeRole: 'owner',
    activeBranchId: 'all',
    refPrefixes: {
      produce: 'PRD',
      lot: 'LOT',
      order: 'ORD',
      dispatch: 'DSP',
      account: 'ACC',
      invoice: 'INV',
      ledger: 'LDG',
    },
    gradeOptions: ['A+', 'A', 'B', 'Processing'],
    unitOptions: ['kg', 'crate', 'sack', 'box', 'bunch'],
    operatingHours: '04:30 AM – 06:30 PM',
    weeklyHoliday: 'Sunday (Reduced Morning Slot)',
    demoNotificationsEnabled: true,
    sidebarCollapsed: false,
  };
}

export function createSeedState(): FreshStockState {
  const branches: Branch[] = [
    {
      id: 'br_cbe',
      code: 'CBE',
      name: 'Coimbatore Market Yard',
      city: 'Coimbatore',
      address: 'No. 42, Gandhi Market Yard, Mettupalayam Rd, Coimbatore 641001',
      phone: '+91 422 245 8100',
      active: true,
    },
    {
      id: 'br_mdu',
      code: 'MDU',
      name: 'Madurai Mattuthavani Hub',
      city: 'Madurai',
      address: 'Bay 14, Mattuthavani Central Market, Madurai 625020',
      phone: '+91 452 258 3420',
      active: true,
    },
    {
      id: 'br_chn',
      code: 'CHN',
      name: 'Chennai Koyambedu Depot',
      city: 'Chennai',
      address: 'Block D-18, Koyambedu Wholesale Market, Chennai 600107',
      phone: '+91 44 2479 6610',
      active: true,
    },
    {
      id: 'br_slm',
      code: 'SLM',
      name: 'Salem Agro Center',
      city: 'Salem',
      address: 'Shed 7, Shevapet Agri Complex, Salem 636002',
      phone: '+91 427 226 1940',
      active: true,
    },
  ];

  const produce: ProduceItem[] = [
    {
      id: 'prd_tom_a',
      refId: 'PRD-001',
      produceCode: 'TOM-HYB-A',
      name: 'Hybrid Tomato (Nattu)',
      category: 'Vegetables',
      grade: 'A',
      unit: 'crate',
      crateCapacityKg: 25,
      shelfLifeDays: 6,
      handlingNotes: 'Store at 12–15°C. Avoid stacking more than 5 crates high.',
      defaultPurchaseRate: 24,
      defaultSellingRate: 34,
      status: 'active',
      createdAt: relIso(-45),
      updatedAt: relIso(-2),
    },
    {
      id: 'prd_oni_a',
      refId: 'PRD-002',
      produceCode: 'ONI-SM-AP',
      name: 'Small Onion (Sambar Shallot)',
      category: 'Root Crops',
      grade: 'A+',
      unit: 'sack',
      crateCapacityKg: 40,
      shelfLifeDays: 18,
      handlingNotes: 'Dry, well-ventilated mesh sacks. Keep off damp floor.',
      defaultPurchaseRate: 58,
      defaultSellingRate: 76,
      status: 'active',
      createdAt: relIso(-45),
      updatedAt: relIso(-5),
    },
    {
      id: 'prd_ban_a',
      refId: 'PRD-003',
      produceCode: 'BAN-POOV-A',
      name: 'Poovan Banana',
      category: 'Fruits',
      grade: 'A',
      unit: 'crate',
      crateCapacityKg: 18,
      shelfLifeDays: 5,
      handlingNotes: 'Padded crate liners. Separate ripe bunches for immediate dispatch.',
      defaultPurchaseRate: 32,
      defaultSellingRate: 46,
      status: 'active',
      createdAt: relIso(-40),
      updatedAt: relIso(-1),
    },
    {
      id: 'prd_pot_a',
      refId: 'PRD-004',
      produceCode: 'POT-OOTY-A',
      name: 'Ooty Potato',
      category: 'Root Crops',
      grade: 'A',
      unit: 'sack',
      crateCapacityKg: 50,
      shelfLifeDays: 21,
      handlingNotes: 'Cool dark storage. Prevent direct sunlight to avoid greening.',
      defaultPurchaseRate: 28,
      defaultSellingRate: 38,
      status: 'active',
      createdAt: relIso(-40),
      updatedAt: relIso(-3),
    },
    {
      id: 'prd_car_ap',
      refId: 'PRD-005',
      produceCode: 'CAR-OOTY-AP',
      name: 'Nilgiri Carrot',
      category: 'Root Crops',
      grade: 'A+',
      unit: 'crate',
      crateCapacityKg: 25,
      shelfLifeDays: 8,
      handlingNotes: 'Washed & hydro-cooled before dispatch. Keep moist liners.',
      defaultPurchaseRate: 44,
      defaultSellingRate: 60,
      status: 'active',
      createdAt: relIso(-38),
      updatedAt: relIso(-1),
    },
    {
      id: 'prd_bea_a',
      refId: 'PRD-006',
      produceCode: 'BEA-FRN-A',
      name: 'French Beans',
      category: 'Vegetables',
      grade: 'A',
      unit: 'crate',
      crateCapacityKg: 20,
      shelfLifeDays: 5,
      handlingNotes: 'Breathable crates only; prone to heating if sealed tightly.',
      defaultPurchaseRate: 52,
      defaultSellingRate: 70,
      status: 'active',
      createdAt: relIso(-35),
      updatedAt: relIso(-2),
    },
    {
      id: 'prd_cor_a',
      refId: 'PRD-007',
      produceCode: 'COR-LVS-A',
      name: 'Coriander Leaves',
      category: 'Leafy Greens',
      grade: 'A',
      unit: 'bunch',
      crateCapacityKg: 8,
      shelfLifeDays: 3,
      handlingNotes: 'High spoilage risk. Dispatch via morning cold van under FEFO.',
      defaultPurchaseRate: 35,
      defaultSellingRate: 54,
      status: 'active',
      createdAt: relIso(-30),
      updatedAt: relIso(0),
    },
    {
      id: 'prd_min_a',
      refId: 'PRD-008',
      produceCode: 'MIN-LVS-A',
      name: 'Mint Leaves (Pudina)',
      category: 'Herbs & Spices',
      grade: 'A',
      unit: 'bunch',
      crateCapacityKg: 6,
      shelfLifeDays: 3,
      handlingNotes: 'Light misting; avoid standing water inside crate liner.',
      defaultPurchaseRate: 40,
      defaultSellingRate: 62,
      status: 'active',
      createdAt: relIso(-30),
      updatedAt: relIso(-1),
    },
    {
      id: 'prd_cap_ap',
      refId: 'PRD-009',
      produceCode: 'CAP-GRN-AP',
      name: 'Green Capsicum',
      category: 'Exotic',
      grade: 'A+',
      unit: 'box',
      crateCapacityKg: 15,
      shelfLifeDays: 7,
      handlingNotes: 'Cardboard vent boxes with tissue divider. 8–10°C recommended.',
      defaultPurchaseRate: 62,
      defaultSellingRate: 85,
      status: 'active',
      createdAt: relIso(-28),
      updatedAt: relIso(-2),
    },
    {
      id: 'prd_tom_b',
      refId: 'PRD-010',
      produceCode: 'TOM-HYB-B',
      name: 'Hybrid Tomato (Bulk)',
      category: 'Vegetables',
      grade: 'B',
      unit: 'crate',
      crateCapacityKg: 25,
      shelfLifeDays: 4,
      handlingNotes: 'Suitable for catering & hotel kitchens. Prioritize quick turnover.',
      defaultPurchaseRate: 17,
      defaultSellingRate: 25,
      status: 'active',
      createdAt: relIso(-25),
      updatedAt: relIso(-1),
    },
    {
      id: 'prd_dru_a',
      refId: 'PRD-011',
      produceCode: 'DRU-STCK-A',
      name: 'Drumstick (Murungakkai)',
      category: 'Vegetables',
      grade: 'A',
      unit: 'sack',
      crateCapacityKg: 30,
      shelfLifeDays: 6,
      handlingNotes: 'Tie in 2kg bundles inside ventilated gunny sack.',
      defaultPurchaseRate: 68,
      defaultSellingRate: 92,
      status: 'active',
      createdAt: relIso(-22),
      updatedAt: relIso(-3),
    },
    {
      id: 'prd_man_ap',
      refId: 'PRD-012',
      produceCode: 'MAN-MAL-AP',
      name: 'Malgova Mango (Seasonal)',
      category: 'Fruits',
      grade: 'A+',
      unit: 'box',
      crateCapacityKg: 12,
      shelfLifeDays: 6,
      handlingNotes: 'Straw-cushioned 12kg carton boxes. Handle gently.',
      defaultPurchaseRate: 95,
      defaultSellingRate: 132,
      status: 'seasonal',
      createdAt: relIso(-20),
      updatedAt: relIso(-4),
    },
  ];

  const parties: PartyAccount[] = [
    // Suppliers
    {
      id: 'sup_1',
      refId: 'ACC-101',
      name: 'Kovai Hill Farms Producer Co.',
      type: 'supplier',
      contactPerson: 'Senthil Murugan',
      phone: '+91 98422 11204',
      email: 'senthil@kovaihill.demo',
      city: 'Mettupalayam',
      address: 'SF 210, Ooty Main Road, Mettupalayam, TN 641301',
      gstin: '33AAACK2214A1Z2',
      creditTerms: 'Net 7 days from lot acceptance',
      openingBalance: 18500,
      status: 'active',
      createdAt: relIso(-90),
      updatedAt: relIso(-1),
    },
    {
      id: 'sup_2',
      refId: 'ACC-102',
      name: 'Theni Cauvery Agro Collective',
      type: 'supplier',
      contactPerson: 'Karthikeyan R.',
      phone: '+91 94431 77890',
      email: 'karthik@theniagro.demo',
      city: 'Theni',
      address: 'No. 88, Cumbum Valley Rd, Theni, TN 625531',
      gstin: '33AABCT8930K1Z7',
      creditTerms: 'Net 10 days',
      openingBalance: 12000,
      status: 'active',
      createdAt: relIso(-85),
      updatedAt: relIso(-2),
    },
    {
      id: 'sup_3',
      refId: 'ACC-103',
      name: 'Nilgiri Fresh Growers FPO',
      type: 'supplier',
      contactPerson: 'Lakshmi Narayanan',
      phone: '+91 98940 55312',
      email: 'orders@nilgirigrowers.demo',
      city: 'Coonoor',
      address: '12, Bedford Market Lane, Coonoor, TN 643101',
      gstin: '33AAACN4482D1Z9',
      creditTerms: 'Net 7 days',
      openingBalance: 0,
      status: 'active',
      createdAt: relIso(-80),
      updatedAt: relIso(-3),
    },
    {
      id: 'sup_4',
      refId: 'ACC-104',
      name: 'Dindigul Red Shallot Traders',
      type: 'supplier',
      contactPerson: 'Manikandan V.',
      phone: '+91 97890 33145',
      email: 'mani@dindigulshallot.demo',
      city: 'Oddanchatram',
      address: 'Stall 22, Vegetable Commission Market, Oddanchatram 624619',
      gstin: '33AABCD1098P1Z5',
      creditTerms: 'Net 14 days',
      openingBalance: 24000,
      status: 'active',
      createdAt: relIso(-75),
      updatedAt: relIso(-1),
    },
    {
      id: 'sup_5',
      refId: 'ACC-105',
      name: 'Pollachi Green Valley Estates',
      type: 'supplier',
      contactPerson: 'Aravind Swaminathan',
      phone: '+91 98430 66219',
      email: 'aravind@pollachigreen.demo',
      city: 'Pollachi',
      address: 'Plot 9, Udumalpet Rd, Pollachi, TN 642003',
      gstin: '33AAACP7712L1Z1',
      creditTerms: 'Net 5 days',
      openingBalance: 6500,
      status: 'active',
      createdAt: relIso(-70),
      updatedAt: relIso(-2),
    },
    // Buyers
    {
      id: 'buy_1',
      refId: 'ACC-201',
      name: 'Annapoorna Super Market Chain',
      type: 'buyer',
      contactPerson: 'Prakash Rajendran',
      phone: '+91 98422 90451',
      email: 'procurement@annapoornamart.demo',
      city: 'Coimbatore',
      address: 'Avinashi Rd, Peelamedu, Coimbatore 641004',
      gstin: '33AABCA5511Q1Z3',
      creditTerms: 'Net 10 days',
      openingBalance: 14200,
      status: 'active',
      createdAt: relIso(-95),
      updatedAt: relIso(-1),
    },
    {
      id: 'buy_2',
      refId: 'ACC-202',
      name: 'Saravana Bhavan Kitchens TN',
      type: 'buyer',
      contactPerson: 'Venkatesh Iyer',
      phone: '+91 94440 28911',
      email: 'centralkitchen@sbktn.demo',
      city: 'Chennai',
      address: 'Guindy Industrial Estate, Chennai 600032',
      gstin: '33AABCS1129R1Z8',
      creditTerms: 'Net 15 days',
      openingBalance: 22500,
      status: 'active',
      createdAt: relIso(-92),
      updatedAt: relIso(0),
    },
    {
      id: 'buy_3',
      refId: 'ACC-203',
      name: 'Meenakshi Fresh Retail',
      type: 'buyer',
      contactPerson: 'Kavitha Sundaram',
      phone: '+91 98421 44012',
      email: 'buying@meenakshifresh.demo',
      city: 'Madurai',
      address: 'KK Nagar Main Rd, Madurai 625020',
      gstin: '33AADCM3021W1Z6',
      creditTerms: 'Net 7 days',
      openingBalance: 8400,
      status: 'active',
      createdAt: relIso(-88),
      updatedAt: relIso(-1),
    },
    {
      id: 'buy_4',
      refId: 'ACC-204',
      name: 'Kongu Grand Catering',
      type: 'buyer',
      contactPerson: 'Dinesh Kumar K.',
      phone: '+91 97901 66782',
      email: 'dinesh@kongucatering.demo',
      city: 'Salem',
      address: 'Five Roads Junction, Salem 636004',
      gstin: '33AAFCK6640E1Z4',
      creditTerms: 'Net 7 days',
      openingBalance: 0,
      status: 'active',
      createdAt: relIso(-82),
      updatedAt: relIso(-2),
    },
    {
      id: 'buy_5',
      refId: 'ACC-205',
      name: 'Velan Organic Basket',
      type: 'buyer',
      contactPerson: 'Priya Balasubramanian',
      phone: '+91 98401 33980',
      email: 'priya@velanbasket.demo',
      city: 'Coimbatore',
      address: 'RS Puram, Coimbatore 641002',
      gstin: '33AABCV8832N1Z2',
      creditTerms: 'Immediate / 3 days UPI',
      openingBalance: 0,
      status: 'active',
      createdAt: relIso(-78),
      updatedAt: relIso(-1),
    },
    {
      id: 'buy_6',
      refId: 'ACC-206',
      name: 'Kaveri Hotels & Resorts',
      type: 'buyer',
      contactPerson: 'Ramesh Babu M.',
      phone: '+91 94433 19022',
      email: 'stores@kaverihotels.demo',
      city: 'Madurai',
      address: 'Alagar Kovil Rd, Madurai 625002',
      gstin: '33AAACK9182T1Z0',
      creditTerms: 'Net 14 days',
      openingBalance: 16800,
      status: 'on_hold',
      createdAt: relIso(-70),
      updatedAt: relIso(-3),
    },
    {
      id: 'buy_7',
      refId: 'ACC-207',
      name: 'Bharath Mini Mart',
      type: 'both',
      contactPerson: 'Suresh Pandian',
      phone: '+91 98650 81234',
      email: 'suresh@bharathmart.demo',
      city: 'Salem',
      address: 'Cherry Road, Salem 636001',
      gstin: '33AABCB4419J1Z5',
      creditTerms: 'Net 7 days',
      openingBalance: 4500,
      status: 'active',
      createdAt: relIso(-65),
      updatedAt: relIso(-1),
    },
  ];

  // Receiving lots (14 interconnected lots across branches & dates)
  const rawLots: Array<
    Omit<ReceivingLot, 'netWeightKg' | 'totalCost' | 'expiryEstimate' | 'createdAt' | 'updatedAt'> & {
      arrivalDayOffset: number;
      shelfLife: number;
    }
  > = [
    { id: 'lot_1', refId: 'RCV-2026-001', lotId: 'LOT-TOM-2401', branchId: 'br_cbe', supplierId: 'sup_1', produceId: 'prd_tom_a', arrivalTime: relIso(-5, 5, 15), arrivalDayOffset: -5, shelfLife: 6, grossWeightKg: 545, tareWeightKg: 36, grade: 'A', purchaseRatePerKg: 23, cratesCount: 20, vehicleNumber: 'TN 38 BQ 4521', notes: 'Early morning harvest from Mettupalayam farm gate.', status: 'in_stock' },
    { id: 'lot_2', refId: 'RCV-2026-002', lotId: 'LOT-COR-2402', branchId: 'br_cbe', supplierId: 'sup_5', produceId: 'prd_cor_a', arrivalTime: relIso(-2, 5, 45), arrivalDayOffset: -2, shelfLife: 3, grossWeightKg: 118, tareWeightKg: 18, grade: 'A', purchaseRatePerKg: 34, cratesCount: 12, vehicleNumber: 'TN 41 AT 7710', notes: 'Dew-fresh coriander bunches; prioritize FEFO.', status: 'in_stock' },
    { id: 'lot_3', refId: 'RCV-2026-003', lotId: 'LOT-ONI-2403', branchId: 'br_mdu', supplierId: 'sup_4', produceId: 'prd_oni_a', arrivalTime: relIso(-4, 6, 10), arrivalDayOffset: -4, shelfLife: 18, grossWeightKg: 824, tareWeightKg: 24, grade: 'A+', purchaseRatePerKg: 56, cratesCount: 20, vehicleNumber: 'TN 57 CE 9012', notes: 'Dry cured sambar shallots, top grade.', status: 'in_stock' },
    { id: 'lot_4', refId: 'RCV-2026-004', lotId: 'LOT-BAN-2404', branchId: 'br_mdu', supplierId: 'sup_2', produceId: 'prd_ban_a', arrivalTime: relIso(-3, 4, 50), arrivalDayOffset: -3, shelfLife: 5, grossWeightKg: 400, tareWeightKg: 40, grade: 'A', purchaseRatePerKg: 31, cratesCount: 20, vehicleNumber: 'TN 60 K 2281', notes: 'Firm green-yellow Poovan bunches.', status: 'in_stock' },
    { id: 'lot_5', refId: 'RCV-2026-005', lotId: 'LOT-CAR-2405', branchId: 'br_cbe', supplierId: 'sup_3', produceId: 'prd_car_ap', arrivalTime: relIso(-2, 6, 30), arrivalDayOffset: -2, shelfLife: 8, grossWeightKg: 536, tareWeightKg: 36, grade: 'A+', purchaseRatePerKg: 43, cratesCount: 20, vehicleNumber: 'TN 43 D 1109', notes: 'Hydro-cooled Nilgiri carrots.', status: 'in_stock' },
    { id: 'lot_6', refId: 'RCV-2026-006', lotId: 'LOT-BEA-2406', branchId: 'br_chn', supplierId: 'sup_3', produceId: 'prd_bea_a', arrivalTime: relIso(-3, 5, 20), arrivalDayOffset: -3, shelfLife: 5, grossWeightKg: 344, tareWeightKg: 24, grade: 'A', purchaseRatePerKg: 50, cratesCount: 16, vehicleNumber: 'TN 09 CB 6632', notes: 'Clean straight pods, minimal breakage.', status: 'in_stock' },
    { id: 'lot_7', refId: 'RCV-2026-007', lotId: 'LOT-POT-2407', branchId: 'br_chn', supplierId: 'sup_1', produceId: 'prd_pot_a', arrivalTime: relIso(-6, 7, 0), arrivalDayOffset: -6, shelfLife: 21, grossWeightKg: 1030, tareWeightKg: 30, grade: 'A', purchaseRatePerKg: 27, cratesCount: 20, vehicleNumber: 'TN 38 BQ 4521', notes: 'Medium-large uniform size.', status: 'in_stock' },
    { id: 'lot_8', refId: 'RCV-2026-008', lotId: 'LOT-MIN-2408', branchId: 'br_cbe', supplierId: 'sup_5', produceId: 'prd_min_a', arrivalTime: relIso(-2, 5, 50), arrivalDayOffset: -2, shelfLife: 3, grossWeightKg: 76, tareWeightKg: 16, grade: 'A', purchaseRatePerKg: 38, cratesCount: 10, vehicleNumber: 'TN 41 AT 7710', notes: 'Aromatic pudina bunches.', status: 'in_stock' },
    { id: 'lot_9', refId: 'RCV-2026-009', lotId: 'LOT-CAP-2409', branchId: 'br_chn', supplierId: 'sup_3', produceId: 'prd_cap_ap', arrivalTime: relIso(-1, 6, 40), arrivalDayOffset: -1, shelfLife: 7, grossWeightKg: 262, tareWeightKg: 22, grade: 'A+', purchaseRatePerKg: 60, cratesCount: 16, vehicleNumber: 'TN 09 CB 6632', notes: 'Polyhouse grown export quality capsicum.', status: 'in_stock' },
    { id: 'lot_10', refId: 'RCV-2026-010', lotId: 'LOT-TOM-2410', branchId: 'br_slm', supplierId: 'sup_1', produceId: 'prd_tom_b', arrivalTime: relIso(-1, 6, 0), arrivalDayOffset: -1, shelfLife: 4, grossWeightKg: 432, tareWeightKg: 32, grade: 'B', purchaseRatePerKg: 17, cratesCount: 16, vehicleNumber: 'TN 30 AY 3319', notes: 'Catering grade ripe tomatoes.', status: 'in_stock' },
    { id: 'lot_11', refId: 'RCV-2026-011', lotId: 'LOT-DRU-2411', branchId: 'br_mdu', supplierId: 'sup_2', produceId: 'prd_dru_a', arrivalTime: relIso(0, 5, 25), arrivalDayOffset: 0, shelfLife: 6, grossWeightKg: 320, tareWeightKg: 20, grade: 'A', purchaseRatePerKg: 66, cratesCount: 10, vehicleNumber: 'TN 60 K 2281', notes: 'Arrived today morning from Theni.', status: 'in_stock' },
    { id: 'lot_12', refId: 'RCV-2026-012', lotId: 'LOT-TOM-2412', branchId: 'br_cbe', supplierId: 'sup_1', produceId: 'prd_tom_a', arrivalTime: relIso(0, 6, 15), arrivalDayOffset: 0, shelfLife: 6, grossWeightKg: 654, tareWeightKg: 44, grade: 'A', purchaseRatePerKg: 24, cratesCount: 24, vehicleNumber: 'TN 38 BQ 4521', notes: 'Fresh arrival waiting inspection.', status: 'pending_inspection' },
    { id: 'lot_13', refId: 'RCV-2026-013', lotId: 'LOT-MAN-2413', branchId: 'br_slm', supplierId: 'sup_2', produceId: 'prd_man_ap', arrivalTime: relIso(0, 7, 10), arrivalDayOffset: 0, shelfLife: 6, grossWeightKg: 204, tareWeightKg: 24, grade: 'A+', purchaseRatePerKg: 94, cratesCount: 15, vehicleNumber: 'TN 30 AY 3319', notes: 'Seasonal Malgova trial lot.', status: 'pending_inspection' },
    { id: 'lot_14', refId: 'RCV-2026-014', lotId: 'LOT-COR-2414', branchId: 'br_slm', supplierId: 'sup_5', produceId: 'prd_cor_a', arrivalTime: relIso(-4, 6, 0), arrivalDayOffset: -4, shelfLife: 3, grossWeightKg: 65, tareWeightKg: 10, grade: 'B', purchaseRatePerKg: 30, cratesCount: 6, vehicleNumber: 'TN 41 AT 7710', notes: 'Rejected due to excessive wilting on arrival.', status: 'rejected' },
  ];

  const lots: ReceivingLot[] = rawLots.map((r) => {
    const netWeightKg = computeNetWeight(r.grossWeightKg, r.tareWeightKg);
    const totalCost = computeLotTotalCost(netWeightKg, r.purchaseRatePerKg);
    return {
      id: r.id,
      refId: r.refId,
      lotId: r.lotId,
      branchId: r.branchId,
      supplierId: r.supplierId,
      produceId: r.produceId,
      arrivalTime: r.arrivalTime,
      grossWeightKg: r.grossWeightKg,
      tareWeightKg: r.tareWeightKg,
      netWeightKg,
      grade: r.grade,
      purchaseRatePerKg: r.purchaseRatePerKg,
      totalCost,
      cratesCount: r.cratesCount,
      vehicleNumber: r.vehicleNumber,
      notes: r.notes,
      expiryEstimate: relIso(r.arrivalDayOffset + r.shelfLife, 18, 0),
      status: r.status,
      createdAt: r.arrivalTime,
      updatedAt: r.arrivalTime,
    };
  });

  // Inventory records for all in_stock lots (consistent with orders & wastage below)
  const inventoryConfigs: Array<{
    lotId: string;
    soldKg: number;
    reservedKg: number;
    damagedKg: number;
    lastWastageReason?: InventoryRecord['lastWastageReason'];
  }> = [
    { lotId: 'lot_1', soldKg: 280, reservedKg: 50, damagedKg: 19, lastWastageReason: 'Bruising' },
    { lotId: 'lot_2', soldKg: 35, reservedKg: 15, damagedKg: 12, lastWastageReason: 'Wilting' },
    { lotId: 'lot_3', soldKg: 260, reservedKg: 80, damagedKg: 8, lastWastageReason: 'Weight Shrinkage' },
    { lotId: 'lot_4', soldKg: 150, reservedKg: 40, damagedKg: 15, lastWastageReason: 'Overripe' },
    { lotId: 'lot_5', soldKg: 180, reservedKg: 60, damagedKg: 6, lastWastageReason: 'Transit Damage' },
    { lotId: 'lot_6', soldKg: 120, reservedKg: 40, damagedKg: 10, lastWastageReason: 'Wilting' },
    { lotId: 'lot_7', soldKg: 320, reservedKg: 100, damagedKg: 12, lastWastageReason: 'Weight Shrinkage' },
    { lotId: 'lot_8', soldKg: 20, reservedKg: 10, damagedKg: 8, lastWastageReason: 'Wilting' },
    { lotId: 'lot_9', soldKg: 60, reservedKg: 30, damagedKg: 0 },
    { lotId: 'lot_10', soldKg: 150, reservedKg: 0, damagedKg: 18, lastWastageReason: 'Rot / Decay' },
    { lotId: 'lot_11', soldKg: 0, reservedKg: 40, damagedKg: 0 },
  ];

  const inventory: InventoryRecord[] = inventoryConfigs.map((cfg, idx) => {
    const lot = lots.find((l) => l.id === cfg.lotId)!;
    const availableKg = round2(Math.max(0, lot.netWeightKg - cfg.soldKg - cfg.reservedKg - cfg.damagedKg));
    const daysLeft = Math.floor((new Date(lot.expiryEstimate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    const status: InventoryRecord['status'] =
      availableKg <= 0 && cfg.reservedKg <= 0
        ? 'depleted'
        : daysLeft <= 1
        ? 'urgent'
        : daysLeft <= 3
        ? 'aging'
        : 'fresh';
    return {
      id: `inv_${idx + 1}`,
      refId: `INV-STK-${String(idx + 1).padStart(3, '0')}`,
      lotRefId: lot.id,
      branchId: lot.branchId,
      produceId: lot.produceId,
      availableKg,
      reservedKg: cfg.reservedKg,
      soldKg: cfg.soldKg,
      damagedKg: cfg.damagedKg,
      expiryEstimate: lot.expiryEstimate,
      lastWastageReason: cfg.lastWastageReason,
      status,
      createdAt: lot.arrivalTime,
      updatedAt: relIso(0, 8, 15),
    };
  });

  // Movements ledger (receives + wastage + representative sales)
  const movements: InventoryMovement[] = [];
  let mvCounter = 1;
  for (const inv of inventory) {
    const lot = lots.find((l) => l.id === inv.lotRefId)!;
    movements.push({
      id: `mv_${mvCounter++}`,
      timestamp: lot.arrivalTime,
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
      actorRole: 'warehouse_supervisor',
      note: `Accepted lot ${lot.lotId} (${lot.cratesCount} crates)`,
    });
    if (inv.soldKg > 0) {
      movements.push({
        id: `mv_${mvCounter++}`,
        timestamp: relIso(-1, 10, 0),
        branchId: lot.branchId,
        lotRefId: lot.id,
        lotCode: lot.lotId,
        produceId: lot.produceId,
        type: 'sell',
        quantityKg: inv.soldKg,
        beforeAvailableKg: lot.netWeightKg,
        afterAvailableKg: round2(lot.netWeightKg - inv.soldKg),
        beforeReservedKg: 0,
        afterReservedKg: 0,
        actorRole: 'sales_agent',
        note: `Wholesale sales dispatched from ${lot.lotId}`,
      });
    }
    if (inv.damagedKg > 0) {
      movements.push({
        id: `mv_${mvCounter++}`,
        timestamp: relIso(-1, 17, 10),
        branchId: lot.branchId,
        lotRefId: lot.id,
        lotCode: lot.lotId,
        produceId: lot.produceId,
        type: 'wastage',
        quantityKg: inv.damagedKg,
        beforeAvailableKg: round2(inv.availableKg + inv.damagedKg),
        afterAvailableKg: inv.availableKg,
        beforeReservedKg: inv.reservedKg,
        afterReservedKg: inv.reservedKg,
        reason: inv.lastWastageReason ?? 'Weight Shrinkage',
        actorRole: 'warehouse_supervisor',
        note: `Spoilage logged: ${inv.lastWastageReason ?? 'Weight Shrinkage'}`,
      });
    }
  }

  // Wholesale orders (10 realistic orders across statuses)
  const makeOrder = (opts: {
    id: string;
    refId: string;
    invoiceNo?: string;
    branchId: string;
    buyerId: string;
    orderDayOffset: number;
    dueDayOffset: number;
    creditTerms: string;
    status: WholesaleOrder['status'];
    paidAmount: number;
    notes: string;
    lineDefs: Array<{ lotId: string; qty: number; rate: number; discPct?: number }>;
  }): WholesaleOrder => {
    const lines = opts.lineDefs.map((ld, i) => {
      const lot = lots.find((l) => l.id === ld.lotId)!;
      const item = produce.find((p) => p.id === lot.produceId)!;
      return computeOrderLine({
        id: `${opts.id}_ln_${i + 1}`,
        lotRefId: lot.id,
        lotCode: lot.lotId,
        produceId: item.id,
        produceName: item.name,
        grade: lot.grade,
        quantityKg: ld.qty,
        sellingRatePerKg: ld.rate,
        discountPercent: ld.discPct ?? 0,
        purchaseRateSnapshot: lot.purchaseRatePerKg,
      });
    });
    const totals = computeOrderTotals(lines, 5, opts.paidAmount);
    return {
      id: opts.id,
      refId: opts.refId,
      invoiceNo: opts.invoiceNo,
      branchId: opts.branchId,
      buyerId: opts.buyerId,
      orderDate: relIso(opts.orderDayOffset, 8, 30),
      dueDate: relIso(opts.dueDayOffset, 18, 0),
      creditTerms: opts.creditTerms,
      lines,
      ...totals,
      taxPercent: 5,
      status: opts.status,
      notes: opts.notes,
      archived: false,
      createdAt: relIso(opts.orderDayOffset, 8, 30),
      updatedAt: relIso(Math.max(opts.orderDayOffset, -1), 11, 0),
    };
  };

  const orders: WholesaleOrder[] = [
    makeOrder({
      id: 'ord_1', refId: 'ORD-2026-001', invoiceNo: 'INV-2026-001', branchId: 'br_cbe', buyerId: 'buy_1',
      orderDayOffset: -5, dueDayOffset: 5, creditTerms: 'Net 10 days', status: 'paid', paidAmount: 13587,
      notes: 'Regular weekly supermarket restock.',
      lineDefs: [
        { lotId: 'lot_1', qty: 180, rate: 35, discPct: 2 },
        { lotId: 'lot_5', qty: 110, rate: 62, discPct: 0 },
      ],
    }),
    makeOrder({
      id: 'ord_2', refId: 'ORD-2026-002', invoiceNo: 'INV-2026-002', branchId: 'br_chn', buyerId: 'buy_2',
      orderDayOffset: -4, dueDayOffset: -1, creditTerms: 'Net 15 days', status: 'partial_paid', paidAmount: 10000,
      notes: 'Central kitchen order; partial UPI received.',
      lineDefs: [
        { lotId: 'lot_6', qty: 120, rate: 72, discPct: 2 },
        { lotId: 'lot_7', qty: 320, rate: 39, discPct: 1 },
      ],
    }),
    makeOrder({
      id: 'ord_3', refId: 'ORD-2026-003', invoiceNo: 'INV-2026-003', branchId: 'br_mdu', buyerId: 'buy_3',
      orderDayOffset: -3, dueDayOffset: 4, creditTerms: 'Net 7 days', status: 'invoiced', paidAmount: 0,
      notes: 'Morning store drop at KK Nagar.',
      lineDefs: [
        { lotId: 'lot_3', qty: 260, rate: 77, discPct: 1 },
        { lotId: 'lot_4', qty: 150, rate: 46, discPct: 0 },
      ],
    }),
    makeOrder({
      id: 'ord_4', refId: 'ORD-2026-004', invoiceNo: 'INV-2026-004', branchId: 'br_cbe', buyerId: 'buy_5',
      orderDayOffset: -2, dueDayOffset: 1, creditTerms: '3 days UPI', status: 'dispatched', paidAmount: 2500,
      notes: 'Priority FEFO herbs & tomatoes.',
      lineDefs: [
        { lotId: 'lot_2', qty: 35, rate: 55, discPct: 0 },
        { lotId: 'lot_8', qty: 20, rate: 62, discPct: 0 },
        { lotId: 'lot_1', qty: 100, rate: 34, discPct: 0 },
      ],
    }),
    makeOrder({
      id: 'ord_5', refId: 'ORD-2026-005', invoiceNo: 'INV-2026-005', branchId: 'br_slm', buyerId: 'buy_4',
      orderDayOffset: -1, dueDayOffset: -2, creditTerms: 'Net 7 days', status: 'partial_paid', paidAmount: 1500,
      notes: 'Wedding catering bulk tomato order (overdue balance).',
      lineDefs: [
        { lotId: 'lot_10', qty: 150, rate: 25, discPct: 0 },
      ],
    }),
    makeOrder({
      id: 'ord_6', refId: 'ORD-2026-006', branchId: 'br_cbe', buyerId: 'buy_1',
      orderDayOffset: 0, dueDayOffset: 10, creditTerms: 'Net 10 days', status: 'confirmed', paidAmount: 0,
      notes: 'Reserved under FEFO; ready for dispatch manifest.',
      lineDefs: [
        { lotId: 'lot_1', qty: 50, rate: 34, discPct: 0 },
        { lotId: 'lot_5', qty: 60, rate: 60, discPct: 0 },
      ],
    }),
    makeOrder({
      id: 'ord_7', refId: 'ORD-2026-007', branchId: 'br_mdu', buyerId: 'buy_6',
      orderDayOffset: 0, dueDayOffset: 14, creditTerms: 'Net 14 days', status: 'confirmed', paidAmount: 0,
      notes: 'Resort kitchen order — verify credit hold before dispatch.',
      lineDefs: [
        { lotId: 'lot_3', qty: 80, rate: 76, discPct: 0 },
        { lotId: 'lot_11', qty: 40, rate: 92, discPct: 0 },
      ],
    }),
    makeOrder({
      id: 'ord_8', refId: 'ORD-2026-008', branchId: 'br_chn', buyerId: 'buy_2',
      orderDayOffset: 0, dueDayOffset: 15, creditTerms: 'Net 15 days', status: 'confirmed', paidAmount: 0,
      notes: 'Evening van allocation.',
      lineDefs: [
        { lotId: 'lot_9', qty: 30, rate: 85, discPct: 0 },
        { lotId: 'lot_6', qty: 40, rate: 70, discPct: 0 },
      ],
    }),
    makeOrder({
      id: 'ord_9', refId: 'ORD-2026-009', branchId: 'br_cbe', buyerId: 'buy_5',
      orderDayOffset: 0, dueDayOffset: 3, creditTerms: '3 days UPI', status: 'draft', paidAmount: 0,
      notes: 'Draft quote pending buyer confirmation on quantity.',
      lineDefs: [
        { lotId: 'lot_2', qty: 15, rate: 54, discPct: 0 },
        { lotId: 'lot_8', qty: 10, rate: 60, discPct: 0 },
      ],
    }),
    makeOrder({
      id: 'ord_10', refId: 'ORD-2026-010', invoiceNo: 'INV-2026-010', branchId: 'br_slm', buyerId: 'buy_7',
      orderDayOffset: -2, dueDayOffset: 5, creditTerms: 'Net 7 days', status: 'paid', paidAmount: 5565,
      notes: 'Paid in full via NEFT.',
      lineDefs: [
        { lotId: 'lot_7', qty: 100, rate: 38, discPct: 0 },
        { lotId: 'lot_4', qty: 40, rate: 45, discPct: 0 },
      ],
    }),
  ];

  // Fix exact paidAmount on ord_1 and ord_10 to match grandTotal cleanly
  for (const o of orders) {
    if (o.status === 'paid') {
      o.paidAmount = o.grandTotal;
      o.balanceDue = 0;
    }
  }

  // Dispatches & Crate tracking
  const dispatches: DispatchManifest[] = [
    { id: 'dsp_1', refId: 'DSP-2026-001', orderId: 'ord_1', branchId: 'br_cbe', vehicleNumber: 'TN 38 CV 1120', routeLabel: 'CBE-Peelamedu Loop', driverName: 'Murugesan P.', driverPhone: '+91 98422 50011', cratesIssued: 14, cratesReturned: 14, dispatchTime: relIso(-5, 9, 45), deliveredTime: relIso(-5, 11, 20), receiverName: 'Prakash Rajendran', notes: 'All crates returned clean.', status: 'closed', archived: false, createdAt: relIso(-5, 9, 45), updatedAt: relIso(-4, 15, 0) },
    { id: 'dsp_2', refId: 'DSP-2026-002', orderId: 'ord_2', branchId: 'br_chn', vehicleNumber: 'TN 09 DK 4480', routeLabel: 'CHN-Guindy Express', driverName: 'Balamurugan S.', driverPhone: '+91 94441 60022', cratesIssued: 18, cratesReturned: 12, dispatchTime: relIso(-4, 10, 15), deliveredTime: relIso(-4, 12, 50), receiverName: 'Venkatesh Iyer', notes: '6 crates pending next return trip.', status: 'crates_pending', archived: false, createdAt: relIso(-4, 10, 15), updatedAt: relIso(-3, 16, 0) },
    { id: 'dsp_3', refId: 'DSP-2026-003', orderId: 'ord_3', branchId: 'br_mdu', vehicleNumber: 'TN 58 BC 7791', routeLabel: 'MDU-KK Nagar Route', driverName: 'Selvam K.', driverPhone: '+91 97891 40033', cratesIssued: 16, cratesReturned: 10, dispatchTime: relIso(-3, 9, 30), deliveredTime: relIso(-3, 11, 10), receiverName: 'Kavitha Sundaram', notes: '6 empty crates due on Thursday pickup.', status: 'crates_pending', archived: false, createdAt: relIso(-3, 9, 30), updatedAt: relIso(-2, 14, 0) },
    { id: 'dsp_4', refId: 'DSP-2026-004', orderId: 'ord_4', branchId: 'br_cbe', vehicleNumber: 'TN 38 CV 2299', routeLabel: 'CBE-RS Puram Morning', driverName: 'Ganesan M.', driverPhone: '+91 98430 70044', cratesIssued: 10, cratesReturned: 0, dispatchTime: relIso(0, 6, 45), receiverName: 'Priya Balasubramanian', notes: 'Chilled van en route.', status: 'in_transit', archived: false, createdAt: relIso(0, 6, 45), updatedAt: relIso(0, 6, 45) },
    { id: 'dsp_5', refId: 'DSP-2026-005', orderId: 'ord_5', branchId: 'br_slm', vehicleNumber: 'TN 30 BR 5510', routeLabel: 'SLM-Five Roads', driverName: 'Velu R.', driverPhone: '+91 97902 80055', cratesIssued: 6, cratesReturned: 6, dispatchTime: relIso(-1, 11, 0), deliveredTime: relIso(-1, 12, 15), receiverName: 'Dinesh Kumar K.', notes: 'Delivered & empty crates collected.', status: 'closed', archived: false, createdAt: relIso(-1, 11, 0), updatedAt: relIso(-1, 14, 0) },
    { id: 'dsp_6', refId: 'DSP-2026-006', orderId: 'ord_6', branchId: 'br_cbe', vehicleNumber: 'TN 38 CV 1120', routeLabel: 'CBE-Peelamedu Loop', driverName: 'Murugesan P.', driverPhone: '+91 98422 50011', cratesIssued: 5, cratesReturned: 0, dispatchTime: relIso(0, 14, 0), receiverName: 'Prakash Rajendran', notes: 'Scheduled afternoon loading.', status: 'scheduled', archived: false, createdAt: relIso(0, 9, 0), updatedAt: relIso(0, 9, 0) },
    { id: 'dsp_7', refId: 'DSP-2026-007', orderId: 'ord_8', branchId: 'br_chn', vehicleNumber: 'TN 09 DK 4480', routeLabel: 'CHN-Guindy Express', driverName: 'Balamurugan S.', driverPhone: '+91 94441 60022', cratesIssued: 4, cratesReturned: 0, dispatchTime: relIso(0, 15, 30), receiverName: 'Venkatesh Iyer', notes: 'Awaiting capsicum QC check.', status: 'scheduled', archived: false, createdAt: relIso(0, 9, 30), updatedAt: relIso(0, 9, 30) },
    { id: 'dsp_8', refId: 'DSP-2026-008', orderId: 'ord_10', branchId: 'br_slm', vehicleNumber: 'TN 30 BR 5510', routeLabel: 'SLM-Cherry Rd', driverName: 'Velu R.', driverPhone: '+91 97902 80055', cratesIssued: 5, cratesReturned: 3, dispatchTime: relIso(-2, 10, 0), deliveredTime: relIso(-2, 11, 30), receiverName: 'Suresh Pandian', notes: '2 crates pending return.', status: 'crates_pending', archived: false, createdAt: relIso(-2, 10, 0), updatedAt: relIso(-1, 12, 0) },
  ];

  // Account ledger entries
  const ledger: AccountLedgerEntry[] = [
    { id: 'ldg_1', refId: 'LDG-001', partyId: 'sup_1', branchId: 'br_cbe', date: relIso(-5), dueDate: relIso(2), entryType: 'purchase', direction: 'credit', amount: lots[0].totalCost, referenceDoc: lots[0].refId, notes: `Lot ${lots[0].lotId} purchase`, createdAt: relIso(-5) },
    { id: 'ldg_2', refId: 'LDG-002', partyId: 'sup_1', branchId: 'br_cbe', date: relIso(-4), entryType: 'payment_out', direction: 'debit', amount: 15000, referenceDoc: 'PAY-SIM-101', paymentMethod: 'NEFT / RTGS', simulated: true, notes: 'Simulated NEFT advance settlement', createdAt: relIso(-4) },
    { id: 'ldg_3', refId: 'LDG-003', partyId: 'sup_4', branchId: 'br_mdu', date: relIso(-4), dueDate: relIso(10), entryType: 'purchase', direction: 'credit', amount: lots[2].totalCost, referenceDoc: lots[2].refId, notes: `Lot ${lots[2].lotId} purchase`, createdAt: relIso(-4) },
    { id: 'ldg_4', refId: 'LDG-004', partyId: 'sup_2', branchId: 'br_mdu', date: relIso(-3), dueDate: relIso(7), entryType: 'purchase', direction: 'credit', amount: lots[3].totalCost, referenceDoc: lots[3].refId, notes: `Lot ${lots[3].lotId} purchase`, createdAt: relIso(-3) },
    { id: 'ldg_5', refId: 'LDG-005', partyId: 'sup_3', branchId: 'br_cbe', date: relIso(-2), dueDate: relIso(5), entryType: 'purchase', direction: 'credit', amount: lots[4].totalCost, referenceDoc: lots[4].refId, notes: `Lot ${lots[4].lotId} purchase`, createdAt: relIso(-2) },
    { id: 'ldg_6', refId: 'LDG-006', partyId: 'buy_1', branchId: 'br_cbe', date: relIso(-5), dueDate: relIso(5), entryType: 'sale', direction: 'debit', amount: orders[0].grandTotal, referenceDoc: orders[0].invoiceNo ?? orders[0].refId, notes: 'Invoice posted', createdAt: relIso(-5) },
    { id: 'ldg_7', refId: 'LDG-007', partyId: 'buy_1', branchId: 'br_cbe', date: relIso(-3), entryType: 'payment_in', direction: 'credit', amount: orders[0].grandTotal, referenceDoc: 'RCP-SIM-201', paymentMethod: 'UPI', simulated: true, notes: 'Full settlement received (demo)', createdAt: relIso(-3) },
    { id: 'ldg_8', refId: 'LDG-008', partyId: 'buy_2', branchId: 'br_chn', date: relIso(-4), dueDate: relIso(-1), entryType: 'sale', direction: 'debit', amount: orders[1].grandTotal, referenceDoc: orders[1].invoiceNo ?? orders[1].refId, notes: 'Invoice posted', createdAt: relIso(-4) },
    { id: 'ldg_9', refId: 'LDG-009', partyId: 'buy_2', branchId: 'br_chn', date: relIso(-2), entryType: 'payment_in', direction: 'credit', amount: 10000, referenceDoc: 'RCP-SIM-202', paymentMethod: 'NEFT / RTGS', simulated: true, notes: 'Part payment received (demo)', createdAt: relIso(-2) },
    { id: 'ldg_10', refId: 'LDG-010', partyId: 'buy_3', branchId: 'br_mdu', date: relIso(-3), dueDate: relIso(4), entryType: 'sale', direction: 'debit', amount: orders[2].grandTotal, referenceDoc: orders[2].invoiceNo ?? orders[2].refId, notes: 'Invoice posted', createdAt: relIso(-3) },
    { id: 'ldg_11', refId: 'LDG-011', partyId: 'buy_5', branchId: 'br_cbe', date: relIso(-2), dueDate: relIso(1), entryType: 'sale', direction: 'debit', amount: orders[3].grandTotal, referenceDoc: orders[3].invoiceNo ?? orders[3].refId, notes: 'Invoice posted', createdAt: relIso(-2) },
    { id: 'ldg_12', refId: 'LDG-012', partyId: 'buy_5', branchId: 'br_cbe', date: relIso(-1), entryType: 'payment_in', direction: 'credit', amount: 2500, referenceDoc: 'RCP-SIM-203', paymentMethod: 'UPI', simulated: true, notes: 'Advance received via UPI (demo)', createdAt: relIso(-1) },
    { id: 'ldg_13', refId: 'LDG-013', partyId: 'buy_4', branchId: 'br_slm', date: relIso(-1), dueDate: relIso(-2), entryType: 'sale', direction: 'debit', amount: orders[4].grandTotal, referenceDoc: orders[4].invoiceNo ?? orders[4].refId, notes: 'Invoice posted', createdAt: relIso(-1) },
    { id: 'ldg_14', refId: 'LDG-014', partyId: 'buy_4', branchId: 'br_slm', date: relIso(-1), entryType: 'payment_in', direction: 'credit', amount: 1500, referenceDoc: 'RCP-SIM-204', paymentMethod: 'Cash', simulated: true, notes: 'Cash part payment on delivery (demo)', createdAt: relIso(-1) },
    { id: 'ldg_15', refId: 'LDG-015', partyId: 'buy_7', branchId: 'br_slm', date: relIso(-2), dueDate: relIso(5), entryType: 'sale', direction: 'debit', amount: orders[9].grandTotal, referenceDoc: orders[9].invoiceNo ?? orders[9].refId, notes: 'Invoice posted', createdAt: relIso(-2) },
    { id: 'ldg_16', refId: 'LDG-016', partyId: 'buy_7', branchId: 'br_slm', date: relIso(-1), entryType: 'payment_in', direction: 'credit', amount: orders[9].grandTotal, referenceDoc: 'RCP-SIM-205', paymentMethod: 'NEFT / RTGS', simulated: true, notes: 'Settled in full (demo)', createdAt: relIso(-1) },
  ];

  const activity: ActivityLogEntry[] = [
    { id: 'act_1', timestamp: relIso(0, 9, 30), actorRole: 'dispatch_clerk', module: 'dispatch', action: 'scheduled', entityRef: 'DSP-2026-007', summary: 'Scheduled dispatch manifest for Saravana Bhavan Kitchens TN.' },
    { id: 'act_2', timestamp: relIso(0, 7, 10), actorRole: 'buyer', module: 'receiving', action: 'received', entityRef: 'RCV-2026-013', summary: 'Weighed Malgova Mango seasonal lot (180 kg net) at Salem.' },
    { id: 'act_3', timestamp: relIso(0, 6, 45), actorRole: 'dispatch_clerk', module: 'dispatch', action: 'dispatched', entityRef: 'DSP-2026-004', summary: 'Dispatched 10 crates to Velan Organic Basket (CBE-RS Puram).' },
    { id: 'act_4', timestamp: relIso(0, 6, 15), actorRole: 'buyer', module: 'receiving', action: 'received', entityRef: 'RCV-2026-012', summary: 'Logged morning Hybrid Tomato arrival (610 kg net) awaiting inspection.' },
    { id: 'act_5', timestamp: relIso(0, 5, 25), actorRole: 'warehouse_supervisor', module: 'receiving', action: 'accepted', entityRef: 'RCV-2026-011', summary: 'Accepted Drumstick lot LOT-DRU-2411 (300 kg net) into Madurai stock.' },
    { id: 'act_6', timestamp: relIso(-1, 17, 10), actorRole: 'warehouse_supervisor', module: 'inventory', action: 'wastage', entityRef: 'LOT-TOM-2410', summary: 'Recorded 18 kg spoilage (Rot / Decay) at Salem Agro Center.' },
    { id: 'act_7', timestamp: relIso(-1, 14, 0), actorRole: 'dispatch_clerk', module: 'dispatch', action: 'crates_returned', entityRef: 'DSP-2026-005', summary: 'Collected all 6 empty crates from Kongu Grand Catering.' },
    { id: 'act_8', timestamp: relIso(-2, 11, 0), actorRole: 'sales_agent', module: 'orders', action: 'invoiced', entityRef: 'ORD-2026-004', summary: 'Posted invoice INV-2026-004 for Velan Organic Basket.' },
  ];

  return {
    schemaVersion: SCHEMA_VERSION,
    branches,
    produce,
    parties,
    lots,
    inventory,
    movements,
    orders,
    dispatches,
    ledger,
    activity,
    settings: createDefaultSettings(),
  };
}
