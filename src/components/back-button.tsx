"use client";

import { useRouter } from "next/navigation";

// One shared look and placement (bottom-left) for every back action in the
// kiosk payment flow so the button is identical on each screen.
export function BackButton({
  onClick,
  label = "ย้อนกลับ",
}: {
  onClick?: () => void;
  label?: string;
}) {
  const router = useRouter();

  return (
    <button
      type="button"
      onClick={() => (onClick ? onClick() : router.back())}
      className="font-kanit cursor-pointer text-3xl rounded-full bg-black px-10 py-4 text-white shadow transition-all duration-150 ease-out hover:bg-taupe-600 active:scale-[0.98]"
    >
      {label}
    </button>
  );
}
