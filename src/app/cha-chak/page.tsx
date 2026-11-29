"use client";

import { useEffect, useState } from "react";
import StatusPopup from "@/components/StatusPopup";
import LoadError from "@/components/LoadError";
import {
  SweetSelector,
  type ScaleOption as SweetScaleOption,
} from "@/components/selector/SweetSelector";
import {
  ToppingSelector,
  type ScaleOption as ToppingScaleOption,
} from "@/components/selector/ToppingSelector";
import {
  DonateSelector,
  type ScaleOption as DonateScaleOption,
} from "@/components/selector/DonateSelector";
import { useRouter } from "next/navigation";
import { playSynthTap } from "@/lib/playSynthTap";

const CHA_CHAK_MENU_ID = 12;

export type TeaOrder = {
  customerName: string;
  sweet: SweetScaleOption;
  topping: ToppingScaleOption;
  donate: DonateScaleOption;
  count: number;
};

export default function ChaChakPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const [price, setPrice] = useState<number>(49);
  const [orderCount, setOrderCount] = useState<number>(1);
  const [sweet, setSweet] = useState<SweetScaleOption>("100%");
  const [topping, setTopping] = useState<ToppingScaleOption>("ไม่ใส่");
  const [donate, setDonate] = useState<DonateScaleOption>("0฿");

  const [loadError, setLoadError] = useState(false);

  const [statusPopup, setStatusPopup] = useState<{
    status:
      | "created"
      | "waiting_payment"
      | "paid"
      | "pending"
      | "preparing"
      | "completed"
      | "cancelled";
    message: string;
  } | null>(null);

  useEffect(() => {
    let isMounted = true;
    const init = async () => {
      try {
        // The kiosk always returns to the menu after an order is placed, so it
        // never blocks the customer on an order-status screen.
        localStorage.removeItem("orderUuid");

        const menuRes = await fetch("/api/menu?category=cha_chak", {
          signal: AbortSignal.timeout(15000),
        });
        if (!menuRes.ok) throw new Error("Unable to load menus");
        const menuData = await menuRes.json();
        if (!menuData.success || !Array.isArray(menuData.data))
          throw new Error("Invalid menu response");
      } catch (error) {
        console.error(error);
        if (isMounted) setLoadError(true);
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    init();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let price = 49 * orderCount;

    if (topping == "บุก +5฿") {
      price += 5 * orderCount;
    }

    price += Number(donate.replace(/[^\d]/g, "")) || 0;
    setPrice(price);
  }, [sweet, topping, donate, orderCount]);

  async function handleNextPay() {
    if (isSubmitting) return;
    setIsSubmitting(true);

    const draft: TeaOrder = {
      customerName: "ลูกค้า",
      sweet: sweet,
      topping: topping,
      donate: donate,
      count: orderCount,
    };

    sessionStorage.setItem("tea_order", JSON.stringify(draft));

    try {
      const res = await fetch("/api/orders/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderUuid: sessionStorage.getItem("checkoutOrderUuid"),
          menuId: CHA_CHAK_MENU_ID,
          customerName: draft.customerName,
          description: `หวาน ${sweet} • ${topping} • โดเนท ${donate} • ${orderCount} แก้ว • ${price}฿`,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to create order");
      }
      sessionStorage.setItem("checkoutOrderUuid", data.data.orderUuid);
      router.push("/select-payment");
    } catch {
      setStatusPopup({
        status: "cancelled",
        message: "ไม่สามารถสร้างออเดอร์ได้ กรุณาลองใหม่อีกครั้ง",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  function renderPage() {
    if (loadError) return <LoadError />;

    // --- Loading ---
    if (loading) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-zinc-50 dark:bg-black">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-zinc-200 border-t-black dark:border-zinc-700 dark:border-t-white" />
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Loading ชาชัก menu...
          </p>
        </div>
      );
    }

    // --- Menu Selection ---
    return (
      <div className="flex flex-col min-h-screen bg-zinc-100">
        <main
          className="mx-auto flex w-full flex-1 flex-col pt-14"
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="flex px-10 justify-center mt-40">
            {/* Header */}

            <div className="w-full">
              <h1 className="text-center text-7xl font-bold text-gray-950 font-noto-sans-thai">
                แขนกลพร้อมชักแล้ว
              </h1>

              {/* Menu Grid */}
              <div className="relative flex justify-center select-none">
                {/* วงกลมสีดำขนาดเล็กอยู่ด้านหลัง */}
                <div className="pointer-events-none absolute top-1/2 left-1/2 z-0 h-90 w-90 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#db8c4d]" />

                {/* รูปภาพอยู่ด้านหน้า */}
                <div className="relative z-10 aspect-square w-full max-w-[300pt] overflow-hidden select-none">
                  <img
                    draggable={false}
                    src={"/images/ChaChak/chachak2.png"}
                    className="h-full w-full -translate-y-10 object-cover drop-shadow-xl transition"
                  />
                </div>
              </div>
            </div>

            <div className="w-full">
              <div className="flex justify-center -translate-y-1/2">
                <h1 className="font-noto-sans-thai font-semibold text-gray-950 tracking-tight text-6xl">
                  (ชา)ชักมั้ย 49฿
                </h1>
              </div>

              <div className="flex items-center justify-between bg-white drop-shadow-sm font-kanit text-gray-950 p-8 rounded-4xl select-none">
                <h2 className="text-3xl">เลือกความหวานที่ลงตัว</h2>
                <div className="flex items-start">
                  <SweetSelector
                    value={sweet}
                    onChange={(v) => {
                      setSweet(v);
                    }}
                  />
                </div>
              </div>

              <div className="flex justify-between bg-white drop-shadow-sm items-center font-kanit text-gray-950 p-8 rounded-4xl mt-5">
                <h2 className="text-3xl">เลือกท็อปปิ้ง</h2>
                <ToppingSelector
                  value={topping}
                  onChange={(v) => {
                    setTopping(v);
                  }}
                />
              </div>
              <div className="flex justify-between items-center bg-white drop-shadow-sm font-kanit text-gray-950 p-8 rounded-4xl mt-5">
                <h2 className="text-3xl">โดเนทให้ผู้พัฒนา</h2>
                <DonateSelector
                  value={donate}
                  onChange={(v) => {
                    setDonate(v);
                  }}
                />
              </div>
            </div>
          </div>

          <div className="mt-auto px-10 pb-10 flex items-center justify-end gap-3">
            <div className="flex items-center gap-6 rounded-full border border-taupe-600/50 bg-white px-2 py-2 drop-shadow-sm">
              <button
                type="button"
                onClick={() => {
                  if (orderCount > 1) {
                    setOrderCount(orderCount - 1);
                  }
                  playSynthTap();
                }}
                className="font-kanit flex h-16 w-16 cursor-pointer items-center justify-center rounded-full bg-zinc-300 transition-all duration-150 ease-out active:bg-zinc-400 active:scale-105 p-2 text-4xl leading-none text-gray-950"
              >
                <span className="mb-1">-</span>
              </button>
              <span className="flex font-kanit justify-center items-center w-20 text-2xl font-medium text-gray-950">
                {orderCount} แก้ว
              </span>
              <button
                type="button"
                onClick={() => {
                  setOrderCount(orderCount + 1);
                  playSynthTap();
                }}
                className="font-kanit flex h-16 w-16 cursor-pointer items-center justify-center rounded-full bg-zinc-300 transition-all duration-150 ease-out active:bg-zinc-400 active:scale-105 p-2 text-4xl leading-none text-gray-950"
              >
                <span className="mb-1">+</span>
              </button>
            </div>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                handleNextPay();
                playSynthTap();
              }}
              className="font-kanit cursor-pointer w-62 text-2xl rounded-full bg-black px-10 py-6 text-white shadow active:bg-taupe-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? "กำลังสร้างออเดอร์..." : (
                <>
                  ซื้อเลย <span>{price}฿</span>
                </>
              )}
            </button>
          </div>
        </main>
      </div>
    );
  }
  return (
    <>
      {renderPage()}
      <StatusPopup
        open={!!statusPopup}
        onClose={() => setStatusPopup(null)}
        status={statusPopup?.status ?? "pending"}
        message={statusPopup?.message ?? ""}
      />
    </>
  );
}
