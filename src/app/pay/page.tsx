"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "next/navigation";
import {
  clearCheckoutSession,
  readCheckoutDraft,
  type CheckoutDraft,
} from "@/lib/checkout";
import { BackButton } from "@/components/back-button";

interface PriceResponse {
  breakdown: {
    basePrice: number;
    sweetPrice: number;
    donatePrice: number;
    toppingPrice: number;
  };
  totalPrice: number;
  qrPayload: string;
}

export default function PaymentPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center p-6">
          <p className="text-zinc-500">Loading order...</p>
        </main>
      }
    >
      <PaymentPageContent />
    </Suspense>
  );
}

function PaymentPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [draft, setDraft] = useState<CheckoutDraft | null>(null);
  const [priceData, setPriceData] = useState<PriceResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  const type = searchParams.get("type");

  useEffect(() => {
    const parsed = readCheckoutDraft();
    if (!parsed) {
      setError("ไม่พบข้อมูลรายการสั่งซื้อ");
      return;
    }

    setDraft(parsed);

    const fetchPrice = async () => {
      try {
        // Cocktails have a flat price with no add-on options.
        const priceBody =
          parsed.category === "cocktail"
            ? { category: "cocktail", count: parsed.count }
            : {
                category: "cha_chak",
                sweet: parsed.sweet,
                donate: parsed.donate,
                topping: parsed.topping,
                count: parsed.count,
              };

        const res = await fetch("/api/orders/price", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(priceBody),
        });

        if (!res.ok) {
          throw new Error("ไม่สามารถคำนวณราคาได้");
        }

        const data: PriceResponse = await res.json();
        setPriceData(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
      }
    };

    fetchPrice();
  }, []);

  // Show the "order placed" confirmation briefly, then return to the menu so
  // the next customer can order right away.
  useEffect(() => {
    if (!showSuccess) return;
    const destination = draft?.category === "cocktail" ? "/cocktails" : "/cha-chak";
    const timer = window.setTimeout(() => router.push(destination), 2000);
    return () => window.clearTimeout(timer);
  }, [showSuccess, router, draft?.category]);

  function handleConfirmPayment() {
    if (isSubmitting) return;

    setIsSubmitting(true);

    // The order stays in "waiting_payment". Staff confirms the money on the
    // dashboard; the customer sees a short confirmation and then returns to
    // the menu to order again.
    localStorage.removeItem("orderUuid");
    clearCheckoutSession();
    setShowSuccess(true);
  }

  if (error) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <p className="text-rose-600">{error}</p>
      </main>
    );
  }

  if (showSuccess) {
    return (
      <main className="flex font-noto-sans-thai min-h-screen flex-col items-center justify-center gap-6 bg-zinc-100 px-6">
        <div className="flex h-28 w-28 items-center justify-center rounded-full bg-green-100">
          <span className="text-6xl font-bold text-green-600">✓</span>
        </div>
        <h1 className="text-6xl font-bold text-black">สั่งแล้ว</h1>
        <p className="text-2xl text-zinc-500">กำลังกลับไปหน้าสั่ง...</p>
      </main>
    );
  }

  if (!draft || !priceData) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <p className="text-zinc-500">Loading order...</p>
      </main>
    );
  }

  if (!type) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <p className="text-zinc-500">Not Found Type</p>
      </main>
    );
  } else if (type == "qr") {
    return (
      <main className="flex font-noto-sans-thai min-h-screen flex-col items-center bg-zinc-100 px-6">
        <div className="mt-60 w-full flex items-center justify-between max-w-6xl">
          <div>
            <h1 className="text-center text-7xl font-bold text-black font-noto-sans-thai mb-20">
              สแกนจ่ายด้วย PromptPay
            </h1>

            <p className="text-center text-9xl font-bold text-black font-noto-sans-thai mb-20">
              {priceData.totalPrice}฿
            </p>
          </div>

          <div className="flex flex-col max-w-lg items-center rounded-2xl border border-zinc-200 bg-white shadow-sm pb-10">
            <img
              className="rounded-t-2xl"
              src="/images/thai-qr-payment.png"
              alt=""
            />
            <QRCodeSVG value={priceData.qrPayload} size={300} level="M" />
          </div>
        </div>

        <div className="mt-auto p-10 w-full flex items-center justify-between">
          <BackButton onClick={() => router.back()} />

          <button
            className="bg-[#b2bb1e] text-white drop-shadow-sm rounded-full font-medium px-10 py-4 text-3xl max-w-md transition-all duration-150 ease-out hover:-translate-y-1 hover:drop-shadow-md active:translate-y-0 active:scale-[0.97] active:bg-black/70 active:drop-shadow-xs disabled:cursor-not-allowed disabled:opacity-50"
            onClick={handleConfirmPayment}
            disabled={isSubmitting}
          >
            {isSubmitting ? "กำลังยืนยัน..." : "ยืนยันการชำระเงิน"}
          </button>
        </div>
      </main>
    );
  } else if (type == "cash") {
    return (
      <main className="flex font-noto-sans-thai min-h-screen flex-col items-center bg-zinc-100 px-6">
        <div className="mt-60 w-full flex items-center justify-center max-w-6xl">
          <div>
            <h1 className="text-center text-7xl font-bold text-black font-noto-sans-thai mb-20">
              จ่ายด้วยเงินสด
            </h1>

            <p className="text-center text-9xl font-bold text-black font-noto-sans-thai mb-20">
              {priceData.totalPrice}฿
            </p>
          </div>
        </div>

        <div className="mt-auto p-10 w-full flex items-center justify-between">
          <BackButton onClick={() => router.back()} />

          <button
            className="bg-[#b2bb1e] text-white drop-shadow-sm rounded-full font-medium px-10 py-4 text-3xl max-w-md transition-all duration-150 ease-out hover:-translate-y-1 hover:drop-shadow-md active:translate-y-0 active:scale-[0.97] active:bg-black/70 active:drop-shadow-xs disabled:cursor-not-allowed disabled:opacity-50"
            onClick={handleConfirmPayment}
            disabled={isSubmitting}
          >
            {isSubmitting ? "กำลังยืนยัน..." : "ยืนยันการชำระเงิน"}
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 px-6 pt-20 bg-zinc-100">
      <div className="flex flex-col max-w-lg items-center rounded-2xl border border-zinc-200 bg-white shadow-sm pb-10">
        <h2>เลือกวิธีชำระเงิน</h2>
      </div>

      <div className="relative flex justify-center">
        {/* วงกลมสีดำขนาดเล็กอยู่ด้านหลัง */}
        <div className="pointer-events-none absolute top-1/2 left-1/2 z-0 h-90 w-90 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#db8c4d]" />

        {/* รูปภาพอยู่ด้านหน้า */}
        <div className="relative z-10 aspect-square w-full max-w-[360pt] overflow-hidden">
          <img
            src={"/images/ChaChak/chachak2.png"}
            className="h-full w-full -translate-y-10 object-cover drop-shadow-xl transition"
          />
        </div>
      </div>

      {/* Order Summary */}
      <div className="w-full font-kanit max-w-lg rounded-2xl">
        <div className="flex flex-col justify-center items-center text-base font-bold text-black">
          <p className="text-4xl text-taupe-600">{draft.menuName}</p>
          <span className="text-6xl text-[#b2bb1e]">
            ฿{priceData.totalPrice.toFixed(2)}
          </span>
        </div>
      </div>

      {/* <div className="flex flex-col gap-3 mt-6 w-full px-15 font-kanit mb-5 text-taupe-600">
          <div className="flex justify-between">
            <p className="text-2xl font-medium">ชื่อบัญชี</p>
            <p className="text-2xl font-medium">คมณฤทธิ์ สินคง</p>
          </div>
          <div className="flex justify-between">
            <p className="text-2xl font-medium">จำนวน</p>
            <p className="text-2xl font-medium">
              ฿{priceData.totalPrice.toFixed(2)}
            </p>
          </div>
        </div> */}

      {/* PromptPay QR */}
      {/* <div className="flex flex-col max-w-lg items-center rounded-2xl border border-zinc-200 bg-white shadow-sm pb-10">
        <img
          className="rounded-t-2xl"
          src="/images/thai-qr-payment.png"
          alt=""
        />
        <QRCodeSVG value={priceData.qrPayload} size={300} level="M" />
        
      </div> */}

      <div className="mt-auto p-4 flex items-center justify-end">
        <button
          type="button"
          //   onClick={handleNextPay}
          className="font-kanit cursor-pointer text-3xl rounded-full bg-taupe-900 px-10 py-4 text-white shadow hover:bg-taupe-600"
        >
          ยกเลิก
        </button>
      </div>
    </main>
  );
}
