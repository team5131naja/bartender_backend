import { dbGet } from "@/lib/db";
import { NextResponse } from "next/server";
import { staffSession } from "@/lib/auth";

export async function GET(request: Request) {
  if (!staffSession(request)) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }
  const category = new URL(request.url).searchParams.get("category");
  const result = await dbGet(
    `SELECT
      COUNT(CASE WHEN orders.status = 'created' THEN 1 END) AS created,
      COUNT(CASE WHEN orders.status = 'waiting_payment' THEN 1 END) AS waiting_payment,
      COUNT(CASE WHEN orders.status = 'pending' THEN 1 END) AS pending,
      COUNT(CASE WHEN orders.status = 'paid' THEN 1 END) AS paid,
      COUNT(CASE WHEN orders.status IN ('waiting_payment', 'pending', 'paid') THEN 1 END) AS active,
      COUNT(CASE WHEN orders.status = 'preparing' THEN 1 END) AS preparing,
      COUNT(CASE WHEN orders.status = 'cancelled' THEN 1 END) AS cancelled,
      COUNT(CASE WHEN orders.status = 'completed' THEN 1 END) AS completed
    FROM orders
    ${category ? "JOIN menus ON orders.menu_id = menus.id WHERE menus.category = ?" : ""}`,
    category ? [category] : [],
  );

  return NextResponse.json(result);
}
