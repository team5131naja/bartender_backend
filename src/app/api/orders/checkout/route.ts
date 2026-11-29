import { dbGet, dbRun } from "@/lib/db";
import { NextResponse } from "next/server";
import { randomUUID } from "crypto";

// Creates (or refreshes) an unpaid order. The order is visible on the staff
// dashboard as "waiting_payment" until the customer confirms payment.
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { orderUuid, menuId, customerName, description } = body as {
      orderUuid?: string;
      menuId?: number;
      customerName?: string;
      description?: string;
    };

    if (!menuId || !customerName?.trim()) {
      return NextResponse.json(
        { success: false, message: "menuId and customerName are required" },
        { status: 400 },
      );
    }

    const menu = await dbGet(
      "SELECT id FROM menus WHERE id = ? AND available != 0 AND category = ?",
      [menuId, "cha_chak"],
    );
    if (!menu) {
      return NextResponse.json(
        { success: false, message: "Menu item not found" },
        { status: 404 },
      );
    }

    // Re-entering checkout with the same draft updates the unpaid order instead
    // of leaving duplicate waiting orders on the dashboard.
    if (orderUuid) {
      const existing = await dbGet(
        "SELECT uuid, status, customer_id FROM orders WHERE uuid = ?",
        [orderUuid],
      );
      if (existing?.status === "waiting_payment") {
        await dbRun(
          "UPDATE orders SET menu_id = ?, description = ? WHERE uuid = ? AND status = ?",
          [menuId, description ?? null, orderUuid, "waiting_payment"],
        );
        await dbRun("UPDATE customers SET name = ? WHERE uuid = ?", [
          customerName.trim(),
          existing.customer_id,
        ]);
        return NextResponse.json({
          success: true,
          data: { orderUuid, status: "waiting_payment" },
        });
      }
    }

    const customerUuid = randomUUID();
    await dbRun("INSERT INTO customers (uuid, name) VALUES (?, ?)", [
      customerUuid,
      customerName.trim(),
    ]);

    const uuid = randomUUID();
    await dbRun(
      `INSERT INTO orders (uuid, menu_id, customer_id, status, description)
       VALUES (?, ?, ?, ?, ?)`,
      [uuid, menuId, customerUuid, "waiting_payment", description ?? null],
    );

    return NextResponse.json({
      success: true,
      data: { orderUuid: uuid, status: "waiting_payment" },
    });
  } catch (error) {
    console.error("[api/orders/checkout] POST error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to create checkout order" },
      { status: 500 },
    );
  }
}
