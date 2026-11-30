// The kiosk carries a single draft from the menu screen to the payment screen.
// Keep the shape shared so both categories follow the same checkout flow.

export const CHECKOUT_DRAFT_KEY = "checkout_draft";
export const CHECKOUT_ORDER_KEY = "checkoutOrderUuids";
export const CHECKOUT_NAME_KEY = "checkoutCustomerName";

export type ChaChakCheckoutDraft = {
  category: "cha_chak";
  menuId: number;
  menuName: string;
  customerName: string;
  count: number;
  totalPrice: number;
  sweet: string;
  topping: string;
  donate: string;
  description: string;
};

export type CocktailCheckoutDraft = {
  category: "cocktail";
  menuId: number;
  menuName: string;
  customerName: string;
  count: number;
  totalPrice: number;
  description: string;
};

export type CheckoutDraft = ChaChakCheckoutDraft | CocktailCheckoutDraft;

export function saveCheckoutDraft(draft: CheckoutDraft): void {
  sessionStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify(draft));
}

// One order per glass: the kiosk remembers every uuid in the current batch so
// a name update or a fresh checkout can reach all of them.
export function saveCheckoutOrderUuids(orderUuids: string[]): void {
  sessionStorage.setItem(CHECKOUT_ORDER_KEY, JSON.stringify(orderUuids));
}

export function readCheckoutOrderUuids(): string[] {
  const raw = sessionStorage.getItem(CHECKOUT_ORDER_KEY);
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((uuid) => typeof uuid === "string") : [];
  } catch {
    // Older builds stored a single uuid string.
    return raw ? [raw] : [];
  }
}

export function readCheckoutDraft(): CheckoutDraft | null {
  const raw = sessionStorage.getItem(CHECKOUT_DRAFT_KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as CheckoutDraft;
    if (parsed?.category === "cha_chak" || parsed?.category === "cocktail") {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

// Call only after the order is placed: a customer who walks back to the menu
// keeps the draft so the same waiting order can be refreshed instead of
// creating a duplicate.
export function clearCheckoutSession(): void {
  sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
  sessionStorage.removeItem(CHECKOUT_ORDER_KEY);
  sessionStorage.removeItem(CHECKOUT_NAME_KEY);
}
