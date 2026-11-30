import { RefObject, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { createLayout, VirtualKeyboard } from "@usefy/virtual-keyboard";
import "@usefy/virtual-keyboard/styles.css";
import { playSynthTap } from "@/lib/playSynthTap";

const lettersOnly = createLayout({
  name: "letters",
  rows: [
    ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
    ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
    [
      { key: "Shift", label: "⇧", action: "shift", width: 1.5 },
      "z",
      "x",
      "c",
      "v",
      "b",
      "n",
      "m",
      { key: "Backspace", label: "⌫", action: "backspace", width: 1.5 },
    ],
    [
      { key: " ", label: "Space", action: "space", width: 5 },
      { key: "Enter", label: "↵", action: "enter", width: 1.5 },
    ],
  ],
});

interface MyVirtualKeyboardProps {
  inputRef: RefObject<HTMLInputElement | null>;
  // Fired when the customer taps the Enter key — used to confirm the form.
  onEnter?: () => void;
}

export function MyVirtualKeyboard({
  inputRef,
  onEnter,
}: MyVirtualKeyboardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const highlightEnter = () => {
    const root = containerRef.current;
    if (!root) return;

    const enterBtn = Array.from(root.querySelectorAll("button")).find((btn) => {
      const aria = (btn.getAttribute("aria-label") || "").toLowerCase();
      const text = btn.textContent?.trim() || "";
      return aria === "enter" || text === "↵" || text.toLowerCase() === "enter";
    });

    if (!enterBtn) return;

    enterBtn.setAttribute("data-pressed", "true");

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      enterBtn.removeAttribute("data-pressed");
    }, 150);
  };

  return (
    <div ref={containerRef} className="vk-keyboard w-full">
      <VirtualKeyboard
        theme="light"
        inputRef={inputRef}
        layouts={[lettersOnly]}
        maxLength={20}
        style={
          {
            "--usefy-vk-key-min-size": "clamp(40px, 6.4vh, 88px)",
            "--usefy-vk-gap": "clamp(6px, 1vh, 12px)",
            "--usefy-vk-radius": "18px",
            "--usefy-vk-key-bg": "#ffffff",
            "--usefy-vk-key-border": "#e4e4e7",
            "--usefy-vk-key-active-bg": "#e4e4e7",
            "--usefy-vk-modifier-bg": "#e4e4e7",
            "--usefy-vk-accent": "#b2bb1e",
            "--usefy-vk-modifier-active-bg": "#b2bb1e",
          } as CSSProperties
        }
        classNames={{ key: "vk-key-lg" }}
        onKeyPress={(key) => {
          if (key?.action === "enter" || key?.key === "Enter") {
            highlightEnter();
            onEnter?.();
          }
          playSynthTap()
        }}
      />
    </div>
  );
}