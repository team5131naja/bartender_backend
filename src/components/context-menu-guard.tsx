"use client";

// Kiosk: the browser's right-click menu is disabled on every page.
export function ContextMenuGuard({ children }: { children: React.ReactNode }) {
  return (
    <div className="contents" onContextMenu={(e) => e.preventDefault()}>
      {children}
    </div>
  );
}
