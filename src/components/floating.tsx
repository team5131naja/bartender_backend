"use client";

import { useEffect, useRef, useState } from "react";
import { MyVirtualKeyboard } from "./virtual-keyboard";
import { BackButton } from "./back-button";

const ANIMATION_MS = 200;
const MAX_LETTERS = 20;

function sanitizeName(value: string): string {
  return value.replace(/[^a-zA-Z\s]/g, "").slice(0, MAX_LETTERS);
}

export function NamePopupWithKeyboard({
  isOpen,
  onClose,
  onConfirm,
  initialName = "",
  title = "Enter Your Name",
}: {
  isOpen: boolean;
  onClose: () => void;
  onConfirm?: (name: string) => void;
  initialName?: string;
  title?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const modalRef = useRef<HTMLFormElement>(null);
  const keyboardWrapperRef = useRef<HTMLDivElement>(null);

  const [name, setName] = useState("");
  const [isRendered, setIsRendered] = useState(false);
  const [isEntered, setIsEntered] = useState(false);

  // Mount → animate in. Unmount after ANIMATION_MS on close.
  useEffect(() => {
    if (isOpen) {
      setIsRendered(true);
      setIsEntered(false);
      // Start from the name the customer already entered, if any.
      setName(sanitizeName(initialName));

      // Two rAFs: first frame mounts the element with the "hidden" classes,
      // second frame flips to the "visible" classes so the transition runs.
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setIsEntered(true);
          inputRef.current?.focus();
        });
      });

      return () => {
        window.cancelAnimationFrame(raf1);
        window.cancelAnimationFrame(raf2);
      };
    }

    // Closing: animate out, then unmount
    setIsEntered(false);
    const timer = window.setTimeout(() => {
      setIsRendered(false);
    }, ANIMATION_MS);

    return () => window.clearTimeout(timer);
  }, [isOpen, initialName]);

  // Keep input value in sync with the virtual keyboard
  useEffect(() => {
    const inputEl = inputRef.current;
    if (!inputEl || !isRendered) return;

    const syncFromInput = () => {
      const cleaned = sanitizeName(inputEl.value);
      if (inputEl.value !== cleaned) {
        inputEl.value = cleaned;
      }
      setName(cleaned);
    };

    inputEl.addEventListener("input", syncFromInput);
    return () => inputEl.removeEventListener("input", syncFromInput);
  }, [isRendered]);

  // The virtual keyboard writes straight into the input element without
  // dispatching an input event, so mirror the value into React state to drive
  // the character counter and the confirm button.
  useEffect(() => {
    if (!isRendered) return;
    const timer = window.setInterval(() => {
      const inputEl = inputRef.current;
      if (!inputEl) return;
      const cleaned = sanitizeName(inputEl.value);
      if (inputEl.value !== cleaned) inputEl.value = cleaned;
      setName((current) => (current === cleaned ? current : cleaned));
    }, 100);
    return () => window.clearInterval(timer);
  }, [isRendered]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitName();
  };

  // Both the confirm button and the keyboard's Enter key confirm the name.
  // Read straight from the input so a tap right after typing is not stale.
  const submitName = () => {
    const trimmed = sanitizeName(inputRef.current?.value ?? name).trim();
    if (!trimmed) return;

    onConfirm?.(trimmed);
    onClose();
  };

  if (!isRendered) return null;

  return (
    <div
      style={{ transitionDuration: `${ANIMATION_MS}ms` }}
      className={`fixed inset-0 z-50 flex flex-col bg-black/50 font-noto-sans-thai transition-opacity ease-out ${
        isEntered ? "opacity-100" : "pointer-events-none opacity-0"
      }`}
      onPointerDown={(e) => {
        // Tapping the background goes back, same as the back button.
        const target = e.target as Node;
        if (
          !modalRef.current?.contains(target) &&
          !keyboardWrapperRef.current?.contains(target)
        ) {
          onClose();
        }
      }}
    >
      <div className="flex flex-1 overflow-y-auto px-4 py-3">
        {/* m-auto keeps the card + keyboard centered without clipping when
            the content is taller than the screen. */}
        <div className="m-auto flex w-full flex-col items-center gap-3">
        {/* Popup Form Card */}
        <form
          ref={modalRef}
          onSubmit={handleSubmit}
          style={{ transitionDuration: `${ANIMATION_MS}ms` }}
          className={`w-full max-w-2xl rounded-[2rem] bg-white p-5 shadow-2xl transition-all ease-out ${
            isEntered
              ? "translate-y-0 scale-100 opacity-100"
              : "translate-y-4 scale-95 opacity-0"
          }`}
        >
          <div className="mb-3">
            <h2 className="text-2xl font-semibold text-slate-900">{title}</h2>
          </div>

          <div className="mb-4">
            <div className="mb-2 flex items-center justify-between">
              <label
                htmlFor="popup-name-input"
                className="text-xl font-medium text-slate-700"
              >
                ชื่อผู้สั่ง
              </label>
              <span
                className={`text-base ${name.length >= MAX_LETTERS ? "font-medium text-amber-600" : "text-slate-400"}`}
              >
                {name.length}/{MAX_LETTERS}
              </span>
            </div>

            <input
              ref={inputRef}
              id="popup-name-input"
              type="text"
              maxLength={MAX_LETTERS}
              defaultValue={sanitizeName(initialName)}
              onChange={(e) => setName(sanitizeName(e.target.value))}
              placeholder="พิมพ์ชื่อ (อังกฤษ)"
              className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-6 py-3 text-center text-3xl font-semibold tracking-wide text-slate-900 outline-none transition placeholder:text-2xl placeholder:font-normal placeholder:text-slate-400 focus:border-[#b2bb1e] focus:bg-white focus:ring-4 focus:ring-[#b2bb1e]/20"
            />
          </div>

          <button
            type="submit"
            disabled={!name.trim()}
            className="w-full rounded-2xl bg-[#b2bb1e] px-12 py-3 text-2xl font-semibold text-white shadow-md transition hover:bg-[#9aa517] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            ยืนยัน
          </button>
        </form>

        {/* Virtual Keyboard Directly Under the Popup Card */}
        <div
          ref={keyboardWrapperRef}
          onPointerDown={(e) => e.preventDefault()}
          style={{ transitionDuration: `${ANIMATION_MS}ms` }}
          className={`w-full max-w-6xl rounded-[2rem] border border-slate-200 bg-white p-3 shadow-2xl transition-all ease-out ${
            isEntered
              ? "translate-y-0 scale-100 opacity-100"
              : "pointer-events-none translate-y-4 scale-95 opacity-0"
          }`}
        >
          <MyVirtualKeyboard inputRef={inputRef} onEnter={submitName} />
        </div>
        </div>
      </div>

      {/* Back button — bottom left, same shared button as the other screens */}
      <div
        className="flex items-center justify-start px-16 pb-10 pt-1"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <BackButton onClick={onClose} />
      </div>
    </div>
  );
}
