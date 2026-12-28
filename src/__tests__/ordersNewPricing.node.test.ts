import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateLineCost,
  calculateLinesTotal,
  createDefaultRates,
  quoteLoad,
  updateOrderInList,
  weighLoad,
} from '../features/orders-new/utils/pricingCalculator.ts';
import type {
  PieceRateMap,
  PosOrder,
  WeightRateTuple,
} from '../features/orders-new/types/orderTypes.ts';
import {
  areAllGarmentsComplete,
  buildInitialGarments,
  canTransitionToStatus,
  resolveAutoStatusOnGarmentSave,
} from '../features/orders-new/utils/laundryWorkflow.ts';

test('FoldPOS weight-based and piece-based pricing calculations', () => {
  const defaults = createDefaultRates();
  const steamIronRates = defaults[0] as PieceRateMap;

  for (const serviceIdx of [1, 2, 3]) {
    const rates = defaults[serviceIdx] as WeightRateTuple;
    for (const [kg, expected] of [
      [0, 0],
      [1, 120],
      [3, 360],
      [3.5, 400],
      [4, 440],
      [5, 520],
    ] as const) {
      assert.equal(weighLoad(kg, rates, true), expected);
    }
    assert.equal(weighLoad(4, rates, false), 480);
  }

  assert.equal(
    calculateLinesTotal([
      { price: weighLoad(4, defaults[3] as WeightRateTuple, true), qty: 1 },
      { price: 20, qty: 2 },
      { price: 25, qty: 1 },
    ]),
    505
  );

  assert.equal(calculateLineCost({ price: 20, qty: 2, fast: true }), 60);

  assert.equal(
    quoteLoad(4, defaults[3] as WeightRateTuple, true, { 0: 2, 1: 1 }, true, steamIronRates).price,
    505
  );
  assert.equal(
    quoteLoad(4, defaults[1] as WeightRateTuple, true, { 0: 2, 1: 1 }, false, steamIronRates).price,
    440
  );
  assert.equal(
    quoteLoad(4, defaults[2] as WeightRateTuple, false, { 0: 2 }, false, steamIronRates).price,
    480
  );

  assert.equal(weighLoad(4, [150, 3, 80, 120], false), 600);
  assert.equal(weighLoad(4, [150, 3, 80, 120], true), 440);
});

test('FoldPOS order status update appends history', () => {
  let orders: PosOrder[] = [
    {
      id: 'ORD00001',
      person: { name: 'Walk-in customer', phone: '' },
      cart: [],
      subtotal: 0,
      off: 0,
      due: 0,
      payment: 'Unpaid',
      method: 'Cash',
      status: 'Orders Received',
      time: '24/12/2026',
      day: '2026-12-24',
      history: [],
    },
  ];

  for (const status of ['Orders Processing', 'Ready for Collection', 'Collected / Delivered'] as const) {
    orders = updateOrderInList(orders, 'ORD00001', { status });
    assert.equal(orders[0].status, status);
  }
  assert.equal(orders[0].history.length, 3);
});

test('Laundry garment auto-generation and status automation rules', () => {
  const garments = buildInitialGarments('ORD00001', [
    { s: 0, i: 0, name: 'Shirt', price: 20, qty: 2 },
  ]);
  assert.equal(garments.length, 2);
  assert.equal(garments[0].tagCode, 'ORD00001-G001');
  assert.equal(garments[1].tagCode, 'ORD00001-G002');
  assert.equal(areAllGarmentsComplete(garments), false);

  assert.equal(resolveAutoStatusOnGarmentSave('Orders Received', garments, true), 'Yet to Update');
  assert.equal(canTransitionToStatus('Orders Processing', garments).allowed, false);

  const completed = garments.map((g) => ({ ...g, color: 'White' }));
  assert.equal(areAllGarmentsComplete(completed), true);
  assert.equal(canTransitionToStatus('Orders Processing', completed).allowed, true);
  assert.equal(
    resolveAutoStatusOnGarmentSave('Yet to Update', completed, true),
    'Orders Processing'
  );
});
