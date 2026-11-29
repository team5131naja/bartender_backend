import { dbRun } from "@/lib/db";
import { NextResponse } from "next/server";
import { staffSession } from "@/lib/auth";

// Staff marks a drink that the robot has finished as done.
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

    const result = await dbRun(
      "UPDATE orders SET status = ? WHERE uuid = ? AND status = ?",
      ["completed", orderUuid, "preparing"],
    );
    if (result.changes !== 1) {
      return NextResponse.json(
        { success: false, message: "Order is not being prepared" },
        { status: 409 },
      );
    }

    return NextResponse.json({
      success: true,
      data: { orderUuid, status: "completed" },
    });
  } catch (error) {
    console.error("[api/orders/complete] POST error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to complete order" },
      { status: 500 },
    );
  }
}
