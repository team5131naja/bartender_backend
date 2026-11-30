import { dbGet, dbRun } from "@/lib/db";
import { NextResponse } from "next/server";

// The customer can still attach their name while the order is unpaid. Once the
// staff has confirmed the money the name is locked.
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { orderUuid, customerName } = body as {
      orderUuid?: string;
      customerName?: string;
    };

    const name = customerName?.trim();
    if (!orderUuid || !name) {
      return NextResponse.json(
        { success: false, message: "orderUuid and customerName are required" },
        { status: 400 },
      );
    }

    const order = await dbGet(
      "SELECT uuid, status, customer_id FROM orders WHERE uuid = ?",
      [orderUuid],
    );
    if (!order) {
      return NextResponse.json(
        { success: false, message: "Order not found" },
        { status: 404 },
      );
    }

    if (order.status !== "waiting_payment") {
      return NextResponse.json(
        { success: false, message: "Order is not waiting for payment" },
        { status: 409 },
      );
    }

    await dbRun("UPDATE customers SET name = ? WHERE uuid = ?", [
      name.slice(0, 40),
      order.customer_id,
    ]);

    return NextResponse.json({ success: true, data: { customerName: name } });
  } catch (error) {
    console.error("[api/orders/name] POST error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to save customer name" },
      { status: 500 },
    );
  }
}
