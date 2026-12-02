import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, assertTransition, defaultSettings, emptyBody, parseBody, totals, validIban } from "../src/lib/gestion/billing/model";

function fixture() {
  const body = emptyBody("2026-11-20", defaultSettings);
  body.client = { name: "Client de démonstration", address: "Rue du Test 1\n1630 Bulle", email: "client@example.invalid" };
  body.items = [20, 8, 4, 2, 4].map((hours, i) => ({ description: `Prestation ${i + 1}`, quantity: hours, unit: "h", unitPriceCents: 8000 }));
  return body;
}
test("the supplied invoice's five lines total CHF 3040 at CHF 80/hour", () => {
  const result = totals(parseBody(fixture()));
  assert.deepEqual(result.lines, [160000, 64000, 32000, 16000, 32000]);
  assert.equal(result.total, 304000);
});
test("round each line to cents, then deduct discounts and previously invoiced deposits", () => {
  const body = fixture();
  body.items = [{ description: "Intervention", quantity: 1.25, unit: "h", unitPriceCents: 8011 }];
  body.discountCents = 14; body.deductions = [{ number: "F-2026-001", amountCents: 5000 }];
  assert.equal(totals(parseBody(body)).total, 5000);
  assert.throws(() => parseBody({ ...body, discountCents: 999999 }), /dépasser/);
});
test("invalid dates, excess precision, negative prices and oversized invoices are rejected", () => {
  const body = fixture();
  assert.throws(() => parseBody({ ...body, date: "2026-02-30" }));
  assert.throws(() => parseBody({ ...body, dueDate: "2025-01-01" }));
  assert.throws(() => parseBody({ ...body, items: [{ ...body.items[0], quantity: 0.001 }] }));
  assert.throws(() => parseBody({ ...body, items: [{ ...body.items[0], unitPriceCents: -1 }] }));
  assert.throws(() => parseBody({ ...body, items: [{ ...body.items[0], unitPriceCents: 100000000, quantity: 10000 }] }));
  assert.equal(addDays("2028-02-28", 2), "2028-03-01");
});
test("payment transitions apply only to invoices; finalized documents cannot become editable", () => {
  assert.doesNotThrow(() => assertTransition("invoice", "issued", "paid"));
  assert.throws(() => assertTransition("quote", "issued", "paid"));
  assert.throws(() => assertTransition("invoice", "paid", "draft"));
  assert.throws(() => assertTransition("quote", "refused", "accepted"));
  assert.equal(validIban("CH4431999123000889012"), true);
  assert.equal(validIban("CH4431999123000889013"), false);
});
