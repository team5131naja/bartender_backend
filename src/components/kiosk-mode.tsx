"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

// Staff screens keep normal desktop behavior: visible cursor, text selection
// and the browser's right-click menu.
const STAFF_PREFIXES = ["/dashboard", "/login"];

// Every other page is a kiosk screen: hide the cursor, disable text selection
// and block right-click.
export function KioskMode({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const isStaff = STAFF_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  useEffect(() => {
    if (isStaff) return;

    document.documentElement.classList.add("kiosk-mode");
    const preventContextMenu = (event: Event) => event.preventDefault();
    document.addEventListener("contextmenu", preventContextMenu);

    return () => {
      document.documentElement.classList.remove("kiosk-mode");
      document.removeEventListener("contextmenu", preventContextMenu);
    };
  }, [isStaff]);

  return <>{children}</>;
}
