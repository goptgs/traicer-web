const { test } = require("node:test");
const assert = require("node:assert/strict");
const Cashier = require("../src/cashier");

test("a balance of 10 becomes 9 when one Token is collected", () => {
  const cashier = Cashier.create(10);
  assert.equal(cashier.balance(), 10);
  const seen = [];
  cashier.onChange((balance) => seen.push(balance));
  assert.equal(cashier.collect(), 9);
  assert.equal(cashier.balance(), 9);
  assert.deepEqual(seen, [9]);
});

test("collect at 0 throws and the balance stays 0", () => {
  const cashier = Cashier.create(0);
  assert.equal(cashier.balance(), 0);
  assert.throws(() => cashier.collect(), /No Token/);
  assert.equal(cashier.balance(), 0);
});
