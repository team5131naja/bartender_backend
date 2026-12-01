"use client";

import { useEffect, useState } from "react";
import { QrCode } from "lucide-react";
import { useRouter } from "next/navigation";
import { NamePopupWithKeyboard } from "@/components/floating";
import { BackButton } from "@/components/back-button";
import StatusPopup from "@/components/StatusPopup";
import {
  CHECKOUT_NAME_KEY,
  readCheckoutOrderUuids,
  saveCheckoutOrderUuids,
  readCheckoutDraft,
  type CheckoutDraft,
} from "@/lib/checkout";

type PaymentType = "qr" | "cash";

export default function SelectPaymentPage() {
  const router = useRouter();
  const [draft, setDraft] = useState<CheckoutDraft | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [pendingType, setPendingType] = useState<PaymentType | null>(null);
  const [isNamePopupOpen, setIsNamePopupOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [statusPopup, setStatusPopup] = useState<{
    status: "created" | "pending" | "preparing" | "completed" | "cancelled";
    message: string;
  } | null>(null);

  useEffect(() => {
    const parsed = readCheckoutDraft();
    if (!parsed) {
      setError("ไม่พบข้อมูลรายการสั่งซื้อ");
      return;
    }

    setDraft(parsed);
    setCustomerName(sessionStorage.getItem(CHECKOUT_NAME_KEY) ?? "");
  }, []);

  function choosePayment(type: PaymentType) {
    // The name is required before the customer reaches the QR / cash screen.
    setPendingType(type);
    setIsNamePopupOpen(true);
  }

  async function handleConfirmName(name: string) {
    setCustomerName(name);
    sessionStorage.setItem(CHECKOUT_NAME_KEY, name);

    if (!draft) return;

    try {
      // The customer has entered their name — only now is the order created
      // in the database (one order per glass, all under this customer).
      const res = await fetch("/api/orders/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderUuids: readCheckoutOrderUuids(),
          menuId: draft.menuId,
          customerName: name,
          description: draft.description,
          count: draft.count,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to create order");
      }
      saveCheckoutOrderUuids(data.data.orderUuids ?? [data.data.orderUuid]);

      if (pendingType) {
        router.push(`/pay?type=${pendingType}`);
      }
    } catch {
      // The draft stays in place so the customer can retry from here.
      setStatusPopup({
        status: "cancelled",
        message: "ไม่สามารถสร้างออเดอร์ได้ กรุณาลองใหม่อีกครั้ง",
      });
    }
  }

  if (error) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <p className="text-rose-600">{error}</p>
      </main>
    );
  }

  if (!draft) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <p className="text-zinc-500">Loading order...</p>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col items-center bg-zinc-100 px-6 pt-40 **:cursor-none **:select-none" onContextMenu={(e) => e.preventDefault()}>
      <div className="my-20 max-w-3xl w-full">
        <h2 className="text-center text-7xl font-bold text-black font-noto-sans-thai mb-6">
          เลือกวิธีการชำระเงิน
        </h2>

        <p className="text-center text-2xl text-zinc-500 font-noto-sans-thai mb-24">
          {draft.menuName} × {draft.count} แก้ว • {draft.totalPrice}฿
        </p>

        <div className="flex gap-12">
          <button
            type="button"
            onClick={() => choosePayment("qr")}
            className="flex w-full cursor-pointer flex-col items-center justify-between gap-6 rounded-2xl border border-transparent bg-white p-6 text-black drop-shadow-sm transition-all duration-150 ease-out hover:-translate-y-1 hover:drop-shadow-md active:translate-y-0 active:scale-[0.97] active:bg-zinc-50 active:drop-shadow-xs"
          >
            <span className="flex items-center gap-3 font-noto-sans-thai text-2xl font-medium">
              <QrCode /> Thai QR | PromptPay
            </span>
            <img
              className="h-36 object-contain"
              src="/images/promptpay.png"
              alt="qrpayment"
            />
          </button>

          <button
            type="button"
            onClick={() => choosePayment("cash")}
            className="flex w-full **:cursor-none **:select-none flex-col items-center justify-start gap-6 rounded-2xl bg-white p-6 text-black drop-shadow-sm transition-all duration-150 ease-out hover:-translate-y-1 hover:drop-shadow-md active:translate-y-0 active:scale-[0.97] active:bg-zinc-50 active:drop-shadow-xs"
          >
            <span className="flex items-center gap-3 font-noto-sans-thai text-2xl font-medium">
              <img
                className="h-8 w-8 object-contain"
                src="/images/thai-baht.png"
                alt=""
              />
              จ่ายด้วยเงินสด
            </span>

            <img className="w-52" src="/images/cash.png" alt="" />
          </button>
        </div>
      </div>

      <div className="mt-auto w-full p-10 flex items-center justify-start">
        <BackButton onClick={() => router.back()} />
      </div>

      <NamePopupWithKeyboard
        isOpen={isNamePopupOpen}
        onClose={() => setIsNamePopupOpen(false)}
        onConfirm={handleConfirmName}
        initialName={customerName}
        title="ใส่ชื่อผู้สั่ง"
      />

      <StatusPopup
        open={!!statusPopup}
        onClose={() => setStatusPopup(null)}
        status={statusPopup?.status ?? "pending"}
        message={statusPopup?.message ?? ""}
      />
    </main>
  );
}
