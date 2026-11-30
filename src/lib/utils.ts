import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const menuMap: Record<number, string> = {
  1: "Sea Breeze",
  2: "Magic Gimlet",
  3: "Orange Gin Sour",
  4: "Madras",
  5: "Gin & Orange",
  6: "Cinderella",
  7: "Virgin Madras",
  8: "Orange Fizz",
  9: "Ruby Punch",
  10: "Galaxy Orange",
  12: "ชาชัก",
  13: "ชาชักโกโก้",
  14: "ชาเขียวชัก",
  15: "ชาชักน้ำผึ้งมะนาว",
  16: "ชาชักโฮจิฉะ",
};

export function getMenuNameById(id: number) {
  return menuMap[id] ?? "Unknown Menu Item";
}

export function getMenuIdByName(name: string): number | undefined {
  const entry = Object.entries(menuMap).find(
    ([, menuName]) => menuName === name
  );

  return entry ? Number(entry[0]) : undefined;
}

export function toMenuKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, "_");
}