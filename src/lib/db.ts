import initSqlJs, { Database } from "sql.js";
import fs from "fs";
import path from "path";

const DB_PATH = path.join(process.cwd(), "data.db");

let db: Database | null = null;
let initialization: Promise<Database> | null = null;

async function initDb(): Promise<Database> {
  if (initialization) return initialization;
  if (db) return db;
  initialization = initializeDb();
  try {
    return await initialization;
  } catch (error) {
    db = null;
    throw error;
  } finally {
    initialization = null;
  }
}

async function initializeDb(): Promise<Database> {
  try {
    // Load WASM binary manually to avoid pnpm path issues
    const wasmPath = path.join(process.cwd(), "node_modules", "sql.js", "dist", "sql-wasm.wasm");
    const wasmBinary = fs.readFileSync(wasmPath);
    const SQL = await initSqlJs({ wasmBinary });

    if (fs.existsSync(DB_PATH)) {
      const buffer = fs.readFileSync(DB_PATH);
      db = new SQL.Database(buffer);
    } else {
      db = new SQL.Database();
    }

    // Create tables
    db.run(`
      CREATE TABLE IF NOT EXISTS customers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS menus (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        image_url TEXT,
        available INTEGER DEFAULT 1
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT NOT NULL UNIQUE,
        menu_id INTEGER,
        description TEXT,
        status TEXT DEFAULT 'created',
        customer_id TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (menu_id) REFERENCES menus(id),
        FOREIGN KEY (customer_id) REFERENCES customers(uuid)
      )
    `);

    // Ensure category/type columns exist
    try {
      db.run("ALTER TABLE menus ADD COLUMN category TEXT DEFAULT 'cocktail'");
    } catch {
      // Column already exists
    }
    try {
      db.run("ALTER TABLE menus ADD COLUMN type TEXT DEFAULT 'cocktail'");
    } catch {
      // Column already exists
    }

    // ลิสต์เมนูตามที่ตั้งค่าไว้ — type แยก mocktail / cocktail / cha_chak
    type SeedMenu = { id: number; name: string; image: string; category: string; type: string };
    const defaultMenus: SeedMenu[] = [
      // Cocktails — ยังไม่เปิดจำหน่าย (หน้าเมนูจะเบลอ + เลือกสั่งไม่ได้)
      { id: 1, name: "Sea Breeze", image: "/images/Cocktail/bay-breeze.jpg", category: "cocktail", type: "cocktail" },
      { id: 2, name: "Magic Gimlet", image: "/images/Cocktail/magic-gimlet.jpg", category: "cocktail", type: "cocktail" },
      { id: 3, name: "Orange Gin Sour", image: "/images/Cocktail/pineapple-gin-sour.webp", category: "cocktail", type: "cocktail" },
      { id: 4, name: "Madras", image: "/images/Cocktail/vodka-sour.jpg", category: "cocktail", type: "cocktail" },
      { id: 5, name: "Gin & Orange", image: "/images/Cocktail/tom-collins.jpg", category: "cocktail", type: "cocktail" },
      // Mocktails — สั่งได้
      { id: 6, name: "Cinderella", image: "/images/Mocktail/cinderella.jpg", category: "cocktail", type: "mocktail" },
      { id: 7, name: "Virgin Madras", image: "/images/Mocktail/virgin-madras.webp", category: "cocktail", type: "mocktail" },
      { id: 8, name: "Orange Fizz", image: "/images/Mocktail/orange-fizz.webp", category: "cocktail", type: "mocktail" },
      { id: 9, name: "Ruby Punch", image: "/images/Mocktail/ruby-punch.jpeg", category: "cocktail", type: "mocktail" },
      { id: 10, name: "Galaxy Orange", image: "/images/Mocktail/galaxy_orange.jpeg", category: "cocktail", type: "mocktail" },
      // Cha chak
      { id: 12, name: "ชาชัก", image: "/images/ChaChak/signature-cha-chak.jpg", category: "cha_chak", type: "cha_chak" },
      { id: 13, name: "ชาชักโกโก้", image: "/images/ChaChak/cocoa-cha-chak.jpg", category: "cha_chak", type: "cha_chak" },
      { id: 14, name: "ชาเขียวชัก", image: "/images/ChaChak/green-cha-chak.jpg", category: "cha_chak", type: "cha_chak" },
      { id: 15, name: "ชาชักน้ำผึ้งมะนาว", image: "/images/ChaChak/honey-lime-tea.jpg", category: "cha_chak", type: "cha_chak" },
      { id: 16, name: "ชาชักโฮจิฉะ", image: "/images/ChaChak/houjicha-coconut.jpg", category: "cha_chak", type: "cha_chak" },
    ];

    // Sync menus with the configured list (idempotent — runs on every boot)
    const configuredNames = defaultMenus.map((m) => `'${m.name}'`).join(", ");

    // 1) ลบเมนูค็อกเทล/ม็อกเทลที่ไม่อยู่ในลิสต์ใหม่ (รวมเมนูเก่าที่ถูกแทนที่)
    db.run(`DELETE FROM menus WHERE category = 'cocktail' AND name NOT IN (${configuredNames})`);
    // 2) ลบออเดอร์ที่อ้างเมนูที่ถูกลบไปแล้ว (กัน dashboard แสดงเมนูปลอม)
    db.run("DELETE FROM orders WHERE menu_id IS NOT NULL AND menu_id NOT IN (SELECT id FROM menus)");
    // 3) เพิ่ม/อัปเดตรายการตามลิสต์
    for (const m of defaultMenus) {
      const check = db.exec(`SELECT COUNT(*) as c FROM menus WHERE name = '${m.name}'`);
      if ((check[0]?.values[0]?.[0] ?? 0) === 0) {
        db.run(
          "INSERT INTO menus (id, name, image_url, category, type, available) VALUES (?, ?, ?, ?, ?, 1)",
          [m.id, m.name, m.image, m.category, m.type],
        );
      } else {
        db.run("UPDATE menus SET image_url = ?, category = ?, type = ? WHERE name = ?", [
          m.image,
          m.category,
          m.type,
          m.name,
        ]);
      }
    }
    console.log("[db] Synced", defaultMenus.length, "configured menus");

    saveDb();
    return db;
  } catch (error) {
    console.error("[db] Init failed:", error);
    throw error;
  }
}

export function saveDb() {
  if (!db) return;
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
}

// Change listeners let the dashboard stream live updates: every mutation
// notifies subscribers (e.g. an SSE connection) so the UI refreshes instantly.
type DbChangeListener = () => void;
const listenerState = globalThis as typeof globalThis & {
  bartenderDbListeners?: Set<DbChangeListener>;
};
const changeListeners = (listenerState.bartenderDbListeners ??= new Set());

export function onDbChange(listener: DbChangeListener): () => void {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}

function notifyDbChange() {
  for (const listener of [...changeListeners]) {
    try {
      listener();
    } catch (error) {
      console.error("[db] change listener failed:", error);
    }
  }
}

export async function dbAll(sql: string, params: any[] = []): Promise<any[]> {
  const database = await initDb();
  const stmt = database.prepare(sql);
  stmt.bind(params);

  const rows: any[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

export async function dbGet(sql: string, params: any[] = []): Promise<any | null> {
  const rows = await dbAll(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

export async function dbRun(
  sql: string,
  params: any[] = [],
): Promise<{ changes: number; lastInsertRowid: number }> {
  const database = await initDb();
  database.run(sql, params);
  // Read the mutation counters before exporting; export() can reset them.
  const changes = database.getRowsModified();
  const lastInsertRowid = database.exec("SELECT last_insert_rowid()")[0]
    ?.values[0]?.[0] as number;
  saveDb();
  notifyDbChange();
  return { changes, lastInsertRowid };
}
