/* eslint-disable @typescript-eslint/no-require-imports -- Load isolated CommonJS handler modules with mocked I/O. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

// Execute the real handlers with isolated storage/socket dependencies.
function loadSource(file, mocks = {}) {
  const filename = path.resolve(__dirname, "..", file);
  const instance = new Module(filename, module);
  instance.filename = filename;
  instance.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalRequire = instance.require.bind(instance);
  instance.require = (id) => Object.hasOwn(mocks, id) ? mocks[id] : originalRequire(id);
  instance._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText, filename);
  return instance.exports;
}

const auth = loadSource("src/lib/auth.ts");
function request(method, body, authenticated = true, query = "") {
  return new Request(`http://localhost:3000/api/orders${query}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(authenticated ? { cookie: `${auth.SESSION_COOKIE}=${auth.createStaffSession("test")}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function ordersHarness(initial, sendOrder = async () => true) {
  const orders = new Map(initial.map((order) => [order.uuid, { ...order }]));
  const sent = [];
  let reads = 0;
  const db = {
    dbGet: async (_sql, params) => { reads++; return orders.get(params[0]) ?? null; },
    dbAll: async () => { reads++; return [...orders.values()]; },
    dbRun: async (_sql, [status, uuid, expectedStatus]) => {
      const order = orders.get(uuid);
      if (!order || order.status !== expectedStatus) return { changes: 0 };
      order.status = status;
      return { changes: 1 };
    },
  };
  const handlers = loadSource("src/app/api/orders/route.ts", {
    "@/lib/auth": auth, "@/lib/db": db,
    "@/lib/socket": { sendOrder: async (name) => { sent.push(name); return sendOrder(name); } },
  });
  return { handlers, db, orders, sent, reads: () => reads };
}

test("staff APIs reject unauthenticated requests before accessing storage or the robot", async () => {
  const h = ordersHarness([]);
  assert.equal((await h.handlers.GET(request("GET", undefined, false))).status, 401);
  assert.equal((await h.handlers.DELETE(request("DELETE", { uuid: "a" }, false))).status, 401);
  assert.equal((await h.handlers.POST(request("POST", { menus: [{ uuid: "a" }] }, false))).status, 401);
  const counts = loadSource("src/app/api/orders/count/route.ts", { "@/lib/auth": auth, "@/lib/db": h.db });
  assert.equal((await counts.GET(request("GET", undefined, false))).status, 401);
  assert.equal(h.reads(), 0);
  assert.equal(h.sent.length, 0);
});

test("session cookie is issued on login, checked server-side and revoked on logout", async () => {
  const handlers = loadSource("src/app/api/auth/route.ts", { "@/lib/auth": auth });
  assert.equal((await handlers.GET(request("GET", undefined, false))).status, 401);
  const response = await handlers.POST(request("POST", {
    username: process.env.ADMIN_USER ?? "admin", password: process.env.ADMIN_PASS ?? "admin",
  }, false));
  assert.equal(response.status, 200);
  const cookie = response.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=strict/i);
  const authenticated = new Request("http://localhost/api/auth", { headers: { cookie: cookie.split(";")[0] } });
  assert.equal((await handlers.GET(authenticated)).status, 200);
  await handlers.DELETE(authenticated);
  assert.equal((await handlers.GET(authenticated)).status, 401);
});

test("session cookies support local HTTP kiosks and require secure transport on HTTPS", () => {
  assert.equal(auth.sessionCookieOptions(new Request("http://192.168.1.2:3000")).secure, false);
  assert.equal(auth.sessionCookieOptions(new Request("https://bar.example")).secure, true);
});

test("concurrent acceptance and retries dispatch an order once using the database menu", async () => {
  let release;
  const h = ordersHarness([{ uuid: "a", status: "pending", menu_name: "Trusted menu" }],
    () => new Promise((resolve) => { release = resolve; }));
  const first = h.handlers.POST(request("POST", { menus: [{ uuid: "a", menu_id: "Forged menu" }] }));
  await new Promise(setImmediate);
  const second = await h.handlers.POST(request("POST", { menus: [{ uuid: "a" }] }));
  assert.equal(second.status, 200);
  release(true);
  assert.equal((await first).status, 200);
  assert.equal((await h.handlers.POST(request("POST", { menus: [{ uuid: "a" }] }))).status, 200);
  assert.deepEqual(h.sent, ["Trusted menu"]);
});

test("unknown and cancelled orders never reach the robot", async () => {
  const h = ordersHarness([{ uuid: "cancelled", status: "cancelled", menu_name: "Tea" }]);
  assert.equal((await h.handlers.POST(request("POST", { menus: [{ uuid: "missing" }] }))).status, 404);
  assert.equal((await h.handlers.POST(request("POST", { menus: [{ uuid: "cancelled" }] }))).status, 409);
  assert.equal(h.sent.length, 0);
});

test("a category-scoped dashboard cannot dispatch orders from another menu category", async () => {
  const h = ordersHarness([
    { uuid: "tea", status: "pending", menu_name: "ชาชัก", menu_category: "cha_chak" },
    { uuid: "cocktail", status: "pending", menu_name: "Cosmopolitan", menu_category: "cocktail" },
  ]);
  assert.equal((await h.handlers.POST(request("POST", {
    menus: [{ uuid: "cocktail" }], category: "cha_chak",
  }))).status, 409);
  assert.equal((await h.handlers.POST(request("POST", {
    menus: [{ uuid: "tea" }], category: "cha_chak",
  }))).status, 200);
  assert.deepEqual(h.sent, ["ชาชัก"]);
});

test("paid orders are dispatched while unpaid orders stay off the robot", async () => {
  const h = ordersHarness([
    { uuid: "unpaid", status: "waiting_payment", menu_name: "ชาชัก", menu_category: "cha_chak" },
    { uuid: "paid", status: "paid", menu_name: "ชาชัก", menu_category: "cha_chak" },
  ]);
  assert.equal((await h.handlers.POST(request("POST", {
    menus: [{ uuid: "unpaid" }],
  }))).status, 409);
  assert.equal((await h.handlers.POST(request("POST", {
    menus: [{ uuid: "paid" }],
  }))).status, 200);
  assert.deepEqual(h.sent, ["ชาชัก"]);
});

test("checkout creates an order in the waiting-payment state", async () => {
  let orderInsert = null;
  const db = {
    dbGet: async () => ({ id: 12 }),
    dbRun: async (sql, params) => {
      if (sql.startsWith("INSERT INTO orders")) orderInsert = params;
      return { changes: 1, lastInsertRowid: 1 };
    },
  };
  const checkout = loadSource("src/app/api/orders/checkout/route.ts", {
    "@/lib/db": db,
  });
  const response = await checkout.POST(request("POST", {
    menuId: 12, customerName: "Test", description: "ชาชัก",
  }));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.data.status, "waiting_payment");
  assert.equal(orderInsert[3], "waiting_payment");
});

test("a multi-glass checkout splits into one order per glass with one customer", async () => {
  const customerInserts = [];
  const orderInserts = [];
  const db = {
    dbGet: async () => ({ id: 12 }),
    dbRun: async (sql, params) => {
      if (sql.startsWith("INSERT INTO customers")) customerInserts.push(params);
      if (sql.startsWith("INSERT INTO orders")) orderInserts.push(params);
      return { changes: 1, lastInsertRowid: 1 };
    },
  };
  const checkout = loadSource("src/app/api/orders/checkout/route.ts", {
    "@/lib/db": db,
  });
  const response = await checkout.POST(request("POST", {
    menuId: 12, customerName: "Test", description: "ชาชัก • 49฿", count: 3,
  }));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.data.status, "waiting_payment");
  assert.equal(body.data.orderUuids.length, 3);
  // Every glass shares the same customer so the name applies to all of them.
  assert.equal(customerInserts.length, 1);
  assert.equal(orderInserts.length, 3);
  for (const insert of orderInserts) {
    assert.equal(insert[2], customerInserts[0][0]);
    assert.equal(insert[3], "waiting_payment");
  }
  assert.deepEqual(orderInserts.map((insert) => insert[4]), [
    "ชาชัก • 49฿ • แก้วที่ 1/3",
    "ชาชัก • 49฿ • แก้วที่ 2/3",
    "ชาชัก • 49฿ • แก้วที่ 3/3",
  ]);
});

test("payment confirmation moves an unpaid order to paid once", async () => {
  const orders = new Map([["a", { uuid: "a", status: "waiting_payment" }]]);
  const db = {
    dbGet: async (_sql, params) => orders.get(params[0]) ?? null,
    dbRun: async (_sql, [status, uuid, expected]) => {
      const order = orders.get(uuid);
      if (!order || order.status !== expected) return { changes: 0 };
      order.status = status;
      return { changes: 1 };
    },
  };
  const pay = loadSource("src/app/api/orders/pay/route.ts", {
    "@/lib/db": db,
    "@/lib/auth": auth,
  });
  const body = { orderUuid: "a" };
  assert.equal((await pay.POST(request("POST", body, false))).status, 401);
  assert.equal((await pay.POST(request("POST", body))).status, 200);
  assert.equal(orders.get("a").status, "paid");
  assert.equal((await pay.POST(request("POST", body))).status, 200);
});

test("the customer can attach a name only while the order is unpaid", async () => {
  const customers = new Map([["cust", "ลูกค้า"]]);
  const orders = new Map([
    ["a", { uuid: "a", status: "waiting_payment", customer_id: "cust" }],
  ]);
  const db = {
    dbGet: async (_sql, params) => orders.get(params[0]) ?? null,
    dbRun: async (sql, [name, uuid]) => {
      if (sql.startsWith("UPDATE customers")) customers.set(uuid, name);
      return { changes: 1 };
    },
  };
  const route = loadSource("src/app/api/orders/name/route.ts", {
    "@/lib/db": db,
  });

  assert.equal((await route.POST(request("POST", {
    orderUuid: "a", customerName: "Ann",
  }))).status, 200);
  assert.equal(customers.get("cust"), "Ann");

  orders.get("a").status = "paid";
  assert.equal((await route.POST(request("POST", {
    orderUuid: "a", customerName: "Bob",
  }))).status, 409);
  assert.equal(customers.get("cust"), "Ann");
});

test("retrying a partially failed batch does not resend its successful orders", async () => {
  let failed = false;
  const h = ordersHarness([
    { uuid: "a", status: "pending", menu_name: "A" },
    { uuid: "b", status: "pending", menu_name: "B" },
  ], async (name) => { if (name === "B" && !failed) { failed = true; return false; } return true; });
  const body = { menus: [{ uuid: "a" }, { uuid: "b" }] };
  assert.equal((await h.handlers.POST(request("POST", body))).status, 503);
  assert.equal((await h.handlers.POST(request("POST", body))).status, 200);
  assert.deepEqual(h.sent, ["A", "B", "B"]);
});

test("database writes report their mutation counts before export", async () => {
  const memoryFs = {
    existsSync: () => false,
    readFileSync: (filename) => {
      assert.match(filename, /sql-wasm\.wasm$/);
      return fs.readFileSync(filename);
    },
    writeFileSync: () => {},
  };
  const db = loadSource("src/lib/db.ts", { fs: memoryFs });
  const inserted = await db.dbRun(
    "INSERT INTO customers (uuid, name) VALUES (?, ?)",
    ["counted", "Counted"],
  );
  assert.equal(inserted.changes, 1);
  const updated = await db.dbRun(
    "UPDATE customers SET name = ? WHERE uuid = ?",
    ["Updated", "counted"],
  );
  assert.equal(updated.changes, 1);
  const missing = await db.dbRun(
    "UPDATE customers SET name = ? WHERE uuid = ?",
    ["Updated", "missing"],
  );
  assert.equal(missing.changes, 0);
});

test("concurrent first database writes survive initialization and persistence", async () => {
  let persisted;
  const memoryFs = {
    existsSync: () => false,
    readFileSync: (filename) => {
      assert.match(filename, /sql-wasm\.wasm$/);
      return fs.readFileSync(filename);
    },
    writeFileSync: (_filename, buffer) => { persisted = Buffer.from(buffer); },
  };
  const db = loadSource("src/lib/db.ts", { fs: memoryFs });
  await Promise.all(["parallel-a", "parallel-b"].map((name) => db.dbRun(
    "INSERT INTO customers (uuid, name) VALUES (?, ?)", [name, name],
  )));
  assert.deepEqual((await db.dbAll("SELECT name FROM customers ORDER BY name")).map((row) => row.name), ["parallel-a", "parallel-b"]);
  const SQL = await require("sql.js")();
  const reopened = new SQL.Database(persisted);
  assert.equal(reopened.exec("SELECT COUNT(*) FROM customers")[0].values[0][0], 2);
  reopened.close();
});
