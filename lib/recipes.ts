export type Recipe = {
  title: string;
  description: string;
  time_minutes: number;
  servings: number;
  uses: string[]; // bahan yang sudah dimiliki
  missing: string[]; // bahan yang perlu dibeli
  steps: string[];
};

// Jenis hidangan yang bisa dipilih pengguna
export const CATEGORIES = [
  { id: "all", label: "🍽️ Semua" },
  { id: "food", label: "🍛 Makanan" },
  { id: "drink", label: "🥤 Minuman" },
] as const;

export type Category = (typeof CATEGORIES)[number]["id"];

export function isCategory(value: unknown): value is Category {
  return CATEGORIES.some((item) => item.id === value);
}
