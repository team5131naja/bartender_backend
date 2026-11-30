"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import StatusPopup from "@/components/StatusPopup";
import LoadError from "@/components/LoadError";
import { COCKTAIL_UNIT_PRICE } from "@/lib/pricing";
import {
  CHECKOUT_NAME_KEY,
  saveCheckoutDraft,
  type CocktailCheckoutDraft,
} from "@/lib/checkout";
import { playSynthTap } from "@/lib/playSynthTap";

interface MenuItem {
  id: number;
  name: string;
  image_url: string;
  category?: string;
  type?: string;
}

export default function CocktailsPage() {
  const router = useRouter();

  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const [selected, setSelected] = useState<MenuItem | null>(null);
  const [count, setCount] = useState(1);

  const [statusPopup, setStatusPopup] = useState<{
    status: "created" | "pending" | "preparing" | "completed" | "cancelled";
    message: string;
  } | null>(null);

  useEffect(() => {
    let isMounted = true;
    const init = async () => {
      try {
        // The kiosk always returns to the menu after an order is placed, so it
        // never blocks the customer on an order-status screen.
        localStorage.removeItem("orderUuid");
        sessionStorage.removeItem(CHECKOUT_NAME_KEY);

        const menuRes = await fetch("/api/menu?category=cocktail", {
          signal: AbortSignal.timeout(15000),
        });
        if (!menuRes.ok) throw new Error("Unable to load menus");
        const menuData = await menuRes.json();
        if (!menuData.success || !Array.isArray(menuData.data)) {
          throw new Error("Invalid menu response");
        }
        if (isMounted) setMenu(menuData.data);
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

  const totalPrice = COCKTAIL_UNIT_PRICE * count;

  // The order is NOT created in the database yet — the customer must enter
  // their name first. This only saves a draft for the payment screens.
  function handleCheckout() {
    if (!selected) return;

    // One order per glass: the dashboard (and DOBOT) handles one drink at a
    // time, but every glass stays attached to the same customer.
    const draft: CocktailCheckoutDraft = {
      category: "cocktail",
      menuId: selected.id,
      menuName: selected.name,
      customerName: "ลูกค้า",
      count,
      totalPrice,
      description: `${selected.name} • ${COCKTAIL_UNIT_PRICE}฿`,
    };

    saveCheckoutDraft(draft);
    router.push("/select-payment");
  }

  function renderPage() {
    if (loadError) return <LoadError />;

    if (loading) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-zinc-100">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-zinc-200 border-t-black" />
          <p className="font-noto-sans-thai text-sm text-zinc-500">
            กำลังโหลดเมนู...
          </p>
        </div>
      );
    }

    return (
      <div className="flex min-h-screen flex-col bg-zinc-100 font-noto-sans-thai text-gray-950">
        <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8 pb-52 sm:px-10">

          <div className="mt-6 text-center">
            <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
              ค็อกเทล &amp; ม็อกเทล
            </h1>
            <p className="mt-3 text-lg text-zinc-500 sm:text-xl">
              แตะเมนูที่ต้องการ แล้วกด “ซื้อเลย”
            </p>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 landscape:md:grid-cols-4 landscape:lg:grid-cols-5">
            {menu?.map((item) => {
              // ค็อกเทลยังไม่เปิดจำหน่าย — เบลอและเลือกสั่งไม่ได้
              const isLocked = item.type === "cocktail";
              const isSelected = !isLocked && selected?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={isLocked}
                  onClick={() => {
                    if (isLocked) return;
                    setSelected(item);
                    setCount(1);
                    playSynthTap();
                  }}
                  className={`group overflow-hidden rounded-3xl bg-white text-left shadow-sm transition-all duration-150 ease-out ${
                    isLocked
                      ? "cursor-not-allowed opacity-45 grayscale blur-[2px] saturate-50"
                      : "active:scale-[0.97]"
                  } ${
                    isSelected
                      ? "shadow-lg ring-4 ring-[#b2bb1e]"
                      : isLocked
                        ? ""
                        : "hover:-translate-y-1 hover:shadow-md"
                  }`}
                >
                  <div className="aspect-square w-full overflow-hidden bg-zinc-100">
                    <img
                      src={item.image_url}
                      alt={item.name}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-4">
                    <h2 className="text-lg font-semibold leading-snug">
                      {item.name}
                    </h2>
                    <p className="mt-1 text-sm font-medium text-zinc-500">
                      {isLocked ? "ยังไม่เปิดจำหน่าย" : `${COCKTAIL_UNIT_PRICE}฿`}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </main>

        {selected && (
          <div className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 px-4 py-4 shadow-[0_-8px_30px_rgba(0,0,0,0.08)] backdrop-blur sm:px-10">
            <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-2xl font-semibold">
                  {selected.name}
                </p>
                <p className="text-lg text-zinc-500">
                  แก้วละ {COCKTAIL_UNIT_PRICE}฿
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                <div className="flex items-center justify-center gap-4 rounded-full border border-taupe-600/50 bg-white px-2 py-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (count > 1) setCount(count - 1);
                      playSynthTap();
                    }}
                    className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-zinc-300 p-2 text-3xl leading-none text-gray-950 transition-all duration-150 ease-out active:scale-105 active:bg-zinc-400"
                  >
                    <span className="mb-1">−</span>
                  </button>
                  <span className="flex w-20 items-center justify-center text-2xl font-medium">
                    {count} แก้ว
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCount(count + 1);
                      playSynthTap();
                    }}
                    className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-zinc-300 p-2 text-3xl leading-none text-gray-950 transition-all duration-150 ease-out active:scale-105 active:bg-zinc-400"
                  >
                    <span className="mb-1">+</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    handleCheckout();
                    playSynthTap();
                  }}
                  className="cursor-pointer rounded-full bg-black px-10 py-5 text-2xl font-semibold text-white shadow transition active:scale-[0.98] active:bg-taupe-600"
                >
                  ซื้อเลย {totalPrice}฿
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="kiosk-page">
      {renderPage()}
      <StatusPopup
        open={!!statusPopup}
        onClose={() => setStatusPopup(null)}
        status={statusPopup?.status ?? "pending"}
        message={statusPopup?.message ?? ""}
      />
    </div>
  );
}
