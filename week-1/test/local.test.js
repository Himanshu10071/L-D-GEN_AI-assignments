import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { citeSearchResults, createAi } from "../ai.js";
import { createApp } from "../app.js";
import { universityTool } from "../04-university-helpdesk.js";
import { expenseTools } from "../05-expense-assistant.js";
import { shoppingTools } from "../06-shopping-advisor.js";
import { scenarios } from "./cases.js";

test("all endpoint contracts validate inputs before invoking AI", async (t) => {
  let count = 0;
  async function respond() {
    count += 1;
    return count === 7 ? "   " : " Example answer ";
  }
  const server = createApp({ generate: respond, invoke: respond, buildAgent: () => respond }).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  async function post(path, body) {
    return fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  for (const [path, cases] of scenarios) {
    const [, invalid] = cases.find(([, , expected]) => expected === 400);
    const rejected = await post(path, invalid);
    assert.equal(rejected.status, 400);
  }
  assert.equal(count, 0);

  for (const [path, [[, valid]]] of scenarios) {
    const response = await post(path, valid);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { response: "Example answer" });
  }
  assert.equal((await post(scenarios[0][0], scenarios[0][1][0][1])).status, 502);
});

test("malformed JSON and missing Gemini configuration are handled over HTTP", async (t) => {
  const server = createApp(createAi({})).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const url = `http://127.0.0.1:${server.address().port}/helpdesk/chat`;
  const headers = { "Content-Type": "application/json" };
  assert.equal((await fetch(url, { method: "POST", headers, body: "{" })).status, 400);
  const missing = await fetch(url, { method: "POST", headers, body: '{"prompt":"Fees?"}' });
  assert.equal(missing.status, 502);
});

test("university tool normalizes topics and validates input", async () => {
  assert.match((await universityTool.invoke({ topic: "  LIBRARY " })).information, /10 PM/);
  assert.deepEqual(await universityTool.invoke({ topic: "Wi-Fi" }), { found: false });
  await assert.rejects(universityTool.invoke({ topic: 2 }));
});

test("expenses match the reference totals and check proposed purchases", async () => {
  const [total, category, breakdown, budget] = expenseTools;
  assert.equal((await total.invoke({})).total, 13_500);
  assert.equal((await category.invoke({ category: " FOOD " })).amount, 2_200);
  assert.equal((await category.invoke({ category: "rent" })).found, false);
  assert.equal((await category.invoke({ category: "__proto__" })).found, false);
  assert.deepEqual((await breakdown.invoke({})).categories, {
    food: 2200, travel: 1800, shopping: 5500, entertainment: 2200, utilities: 1800,
  });
  assert.equal((await breakdown.invoke({})).highestCategory, "shopping");
  const status = await budget.invoke({ proposedAmount: 8000 });
  assert.equal(status.remaining, 6500);
  assert.equal(status.overBudgetBy, 1500);
  await assert.rejects(budget.invoke({ proposedAmount: -1 }));
});

test("catalogue filters are inclusive and preserve stock, and bundles account for quantity", async () => {
  const [lookup, filter, stock, bundle] = shoppingTools;
  assert.equal((await lookup.invoke({ productName: "  macbook  AIR  " })).product.price, 90_000);
  assert.equal((await lookup.invoke({ productName: "unknown laptop" })).found, false);
  const { products } = await filter.invoke({ category: "laptop", maxPrice: 60_000, minRamGB: 16 });
  assert.deepEqual(products.map(({ name, stock }) => [name, stock]), [["ASUS Vivobook", 5], ["Dell Inspiron", 0]]);
  assert.deepEqual((await filter.invoke({ category: "accessories", minRamGB: 16 })).products, []);
  assert.equal((await stock.invoke({ productName: "Dell Inspiron" })).available, false);
  const items = [{ productName: "ASUS Vivobook", quantity: 1 }, { productName: "Logitech Mouse", quantity: 2 }];
  assert.equal((await bundle.invoke({ items, budget: 60_000 })).total, 58_000);
  const repeated = [{ productName: "MacBook Air", quantity: 2 }, { productName: "MacBook Air", quantity: 2 }];
  assert.deepEqual((await bundle.invoke({ items: repeated, budget: 500_000 })).unavailable, ["MacBook Air"]);
  await assert.rejects(filter.invoke({ category: "laptop", maxPrice: -1 }));
});

test("only retrieved source URLs survive the citation check", () => {
  const urls = new Set(["https://example.org/source"]);
  assert.equal(citeSearchResults("See https://example.org/source.", urls), "See https://example.org/source.");
  assert.match(citeSearchResults("See https://elsewhere.org/made-up", urls), /omitted\][\s\S]*https:\/\/example\.org\/source/);
  assert.doesNotMatch(citeSearchResults("See https://elsewhere.org/made-up", urls), /elsewhere/);
});
