import { NextResponse } from "next/server";
import generatePayload from "promptpay-qr";
import { CHA_CHAK_BASE_PRICE, COCKTAIL_UNIT_PRICE } from "@/lib/pricing";

const SHOP_PROMPTPAY_ID = "0955127247"; // เบอร์พร้อมเพย์หรือเลขบัตรประชาชนร้าน

const SWEET_PRICES: Record<string, number> = {
  "75%": 0,
  "100%": 0,
  "125%": 0,
};

const DONATE_PRICES: Record<string, number> = {
  "0฿": 0,
  "10฿": 10,
  "20฿": 20,
};

const TOPPING_PRICES: Record<string, number> = {
  "ไม่ใส่": 0,
  "บุก +10฿": 10,
};

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { category, sweet, donate, topping, count } = body as {
      category?: string;
      sweet?: string;
      donate?: string;
      topping?: string;
      count?: number;
    };

    if (!count || !Number.isInteger(count) || count < 1 || count > 99) {
      return NextResponse.json(
        { error: "Invalid order options" },
        { status: 400 },
      );
    }

    // Cocktails have a flat price and no add-on options.
    const isCocktail = category === "cocktail";
    const basePrice = isCocktail ? COCKTAIL_UNIT_PRICE : CHA_CHAK_BASE_PRICE;
    let sweetPrice = 0;
    let donatePrice = 0;
    let toppingPrice = 0;

    if (!isCocktail) {
      if (
        !sweet ||
        !donate ||
        !topping ||
        !(sweet in SWEET_PRICES) ||
        !(donate in DONATE_PRICES) ||
        !(topping in TOPPING_PRICES)
      ) {
        return NextResponse.json(
          { error: "Invalid order options" },
          { status: 400 },
        );
      }

      sweetPrice = SWEET_PRICES[sweet];
      donatePrice = DONATE_PRICES[donate];
      toppingPrice = TOPPING_PRICES[topping];
    }

    const totalPrice =
      (basePrice + sweetPrice + toppingPrice) * count + donatePrice;

    const qrPayload = generatePayload(SHOP_PROMPTPAY_ID, {
      amount: totalPrice,
    });

    return NextResponse.json({
      breakdown: {
        basePrice,
        sweetPrice,
        donatePrice,
        toppingPrice,
        count,
      },
      totalPrice,
      qrPayload,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to calculate order price" },
      { status: 500 },
    );
  }
}
