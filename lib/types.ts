export type Category =
  | "Food"
  | "Transport"
  | "Shopping"
  | "Bills"
  | "Education"
  | "Entertainment"
  | "Health"
  | "Other";

export type PaymentMethod = "Cash" | "Bank";

export const CATEGORIES: Category[] = [
  "Food",
  "Transport",
  "Shopping",
  "Bills",
  "Education",
  "Entertainment",
  "Health",
  "Other",
];

export interface Expense {
  id: string;
  user_id: string;
  amount: number;
  category: Category;
  custom_category: string | null;
  note: string | null;
  payment_method: PaymentMethod | null;
  date: string; // YYYY-MM-DD
  created_at: string;
}

export interface MonthlyIncome {
  id: string;
  user_id: string;
  year: number;
  month: number; // 1-12
  amount: number;
  created_at: string;
}

export interface IncomeRecord {
  id: string;
  user_id: string;
  source: string;
  amount: number;
  date: string;
  note: string | null;
  payment_method: PaymentMethod | null;
  created_at: string;
}

export interface MonthSummary {
  year: number;
  month: number;
  income: number;
  totalExpenses: number;
  savings: number;
  cumulativeSavings: number;
  categoryBreakdown: Record<string, number>;
}
