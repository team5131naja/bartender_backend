import { dbGet, dbRun } from "@/lib/db";
import { NextResponse } from "next/server";
import { staffSession } from "@/lib/auth";

// Staff confirms that the money arrived. The order becomes "paid" and is now
// ready to be sent to the robot.
export async function POST(request: Request) {
  if (!staffSession(request)) {
    return NextResponse.json(
      { success: false, message: "Unauthorized" },
      { status: 401 },
    );
  }

  try {
    const body = await request.json();
    const { orderUuid } = body as { orderUuid?: string };

    if (!orderUuid) {
      return NextResponse.json(
        { success: false, message: "orderUuid is required" },
        { status: 400 },
      );
    }

    const order = await dbGet("SELECT uuid, status FROM orders WHERE uuid = ?", [
      orderUuid,
    ]);
    if (!order) {
      return NextResponse.json(
        { success: false, message: "Order not found" },
        { status: 404 },
      );
    }

    if (order.status === "paid") {
      return NextResponse.json({
        success: true,
        data: { orderUuid, status: "paid" },
      });
    }

    if (order.status !== "waiting_payment") {
      return NextResponse.json(
        { success: false, message: "Order is not waiting for payment" },
        { status: 409 },
      );
    }

    const result = await dbRun(
      "UPDATE orders SET status = ? WHERE uuid = ? AND status = ?",
      ["paid", orderUuid, "waiting_payment"],
    );
    if (result.changes !== 1) {
      return NextResponse.json(
        { success: false, message: "Order is not waiting for payment" },
        { status: 409 },
      );
    }

    return NextResponse.json({
      success: true,
      data: { orderUuid, status: "paid" },
    });
  } catch (error) {
    console.error("[api/orders/pay] POST error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to confirm payment" },
      { status: 500 },
    );
  }
}
