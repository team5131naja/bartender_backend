import { dbGet, dbRun } from "@/lib/db";
import { NextResponse } from "next/server";
import { randomUUID } from "crypto";

// Creates (or refreshes) the unpaid orders for one checkout round. A
// multi-glass order is split into one order per glass so the dashboard (and
// the robot) handle one drink at a time, but every glass shares the same
// customer so they stay grouped as one person's order.
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { orderUuids, menuId, customerName, description, count } = body as {
      orderUuids?: string[];
      menuId?: number;
      customerName?: string;
      description?: string;
      count?: number;
    };

    const glasses = count ?? 1;
    if (
      !menuId ||
      !customerName?.trim() ||
      !Number.isInteger(glasses) ||
      glasses < 1 ||
      glasses > 99
    ) {
      return NextResponse.json(
        { success: false, message: "menuId, customerName and a valid count are required" },
        { status: 400 },
      );
    }

    // Every kiosk category (cha-chak, cocktails, ...) uses the same checkout.
    // The dashboard still scopes orders by the menu's category.
    const menu = await dbGet(
      "SELECT id, type FROM menus WHERE id = ? AND available != 0",
      [menuId],
    );
    if (!menu) {
      return NextResponse.json(
        { success: false, message: "Menu item not found" },
        { status: 404 },
      );
    }
    // ค็อกเทลยังไม่เปิดจำหน่าย — หน้าเมนูเบลอไว้และสั่งไม่ได้
    if (menu.type === "cocktail") {
      return NextResponse.json(
        { success: false, message: "เมนูค็อกเทลยังไม่เปิดจำหน่าย" },
        { status: 409 },
      );
    }

    // Re-entering checkout with the same draft replaces the unpaid batch
    // instead of leaving duplicate waiting orders on the dashboard.
    for (const uuid of Array.isArray(orderUuids) ? orderUuids : []) {
      if (typeof uuid !== "string" || !uuid) continue;
      await dbRun("DELETE FROM orders WHERE uuid = ? AND status = ?", [
        uuid,
        "waiting_payment",
      ]);
    }

    // One customer per checkout round: every glass belongs to them and picks
    // up the name together.
    const customerUuid = randomUUID();
    await dbRun("INSERT INTO customers (uuid, name) VALUES (?, ?)", [
      customerUuid,
      customerName.trim(),
    ]);

    const orderUuidList: string[] = [];
    for (let glass = 1; glass <= glasses; glass++) {
      const uuid = randomUUID();
      const glassDescription =
        glasses > 1 && description
          ? `${description} • แก้วที่ ${glass}/${glasses}`
          : (description ?? null);
      await dbRun(
        `INSERT INTO orders (uuid, menu_id, customer_id, status, description)
         VALUES (?, ?, ?, ?, ?)`,
        [uuid, menuId, customerUuid, "waiting_payment", glassDescription],
      );
      orderUuidList.push(uuid);
    }

    return NextResponse.json({
      success: true,
      data: {
        orderUuids: orderUuidList,
        orderUuid: orderUuidList[0],
        status: "waiting_payment",
        count: glasses,
      },
    });
  } catch (error) {
    console.error("[api/orders/checkout] POST error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to create checkout order" },
      { status: 500 },
    );
  }
}
