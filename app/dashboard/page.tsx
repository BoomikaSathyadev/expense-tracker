"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { fetchAllPages } from "@/lib/lending";
import { calculateAccountBalances } from "@/lib/account-balances";
import {
  FINANCIAL_RECORDS_CHANGED_EVENT,
  notifyFinancialRecordsChanged,
} from "@/lib/financial-events";
import BottomNav from "@/components/BottomNav";
import { Expense, IncomeRecord, PaymentMethod } from "@/lib/types";
import {
  formatCurrency,
  formatMonthYear,
  getCurrentYearMonth,
  formatDate,
} from "@/lib/utils";

function CategoryBreakdown({
  sortedCategories,
  expenses,
}: {
  sortedCategories: [string, number][];
  expenses: Expense[];
}) {
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4">
      <p className="text-xs text-gray-500 uppercase tracking-wide mb-3">
        By Category
      </p>
      <div className="space-y-1">
        {sortedCategories.map(([cat, amount]) => {
          const isOpen = expanded === cat;
          const catExpenses = expenses
            .filter((e) =>
              e.category === "Other" && e.custom_category
                ? e.custom_category === cat
                : e.category === cat
            )
            .sort(
              (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
            );

          return (
            <div key={cat}>
              <button
                onClick={() => setExpanded(isOpen ? null : cat)}
                className="w-full flex items-center justify-between py-2"
              >
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <span className="text-sm text-gray-700 truncate">{cat}</span>
                  <span className="text-xs text-gray-400">
                    {catExpenses.length}x
                  </span>
                </div>
                <div className="flex items-center gap-3 ml-2">
                  <span className="text-sm font-medium text-gray-900 w-20 text-right">
                    {formatCurrency(amount)}
                  </span>
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className={`text-gray-400 transition-transform flex-shrink-0 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </div>
              </button>

              {isOpen && (
                <div className="ml-2 mb-2 space-y-1 border-l-2 border-gray-100 pl-3">
                  {catExpenses.map((e) => (
                    <div key={e.id}>
                      <div className="w-full flex items-center justify-between py-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs text-gray-500 flex-shrink-0">
                            {formatDate(e.date)}
                            {e.payment_method ? ` · ${e.payment_method}` : ""}
                          </span>
                          {e.note && (
                            <span className="text-xs text-gray-400 italic truncate">
                              {e.note}
                            </span>
                          )}
                        </div>
                        <span className="text-sm font-medium text-gray-800 ml-2 flex-shrink-0">
                          {formatCurrency(e.amount)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function todayAsInputDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export default function DashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [selectedYear, setSelectedYear] = useState(0);
  const [selectedMonth, setSelectedMonth] = useState(0);
  const [incomeRecords, setIncomeRecords] = useState<IncomeRecord[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [incomeDetailsOpen, setIncomeDetailsOpen] = useState(false);
  const [incomeFormOpen, setIncomeFormOpen] = useState(false);
  const [editingIncomeId, setEditingIncomeId] = useState<string | null>(null);
  const [incomeForm, setIncomeForm] = useState({
    source: "",
    amount: "",
    date: todayAsInputDate(),
    note: "",
    paymentMethod: "" as PaymentMethod | "",
  });
  const [incomeError, setIncomeError] = useState("");
  const [savingIncome, setSavingIncome] = useState(false);
  const [cumulativeSavings, setCumulativeSavings] = useState(0);
  const [totalLentOutstanding, setTotalLentOutstanding] = useState(0);
  const [totalBorrowedOutstanding, setTotalBorrowedOutstanding] = useState(0);
  const [lendingSummaryError, setLendingSummaryError] = useState("");
  const [accountBalanceError, setAccountBalanceError] = useState("");
  const [accountBalances, setAccountBalances] = useState({ cash: 0, bank: 0 });
  const [availableMonths, setAvailableMonths] = useState<
    { year: number; month: number }[]
  >([]);

  const fetchData = useCallback(
    async (year: number, month: number) => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/auth");
        return;
      }

      const [
        incomeRes,
        expensesRes,
        allIncomeRes,
        allExpensesRes,
        lendingRes,
        repaymentsRes,
        startingBalancesRes,
      ] =
        await Promise.all([
          supabase
            .from("income_records")
            .select("*")
            .eq("user_id", user.id)
            .gte("date", `${year}-${String(month).padStart(2, "0")}-01`)
            .lte("date", `${year}-${String(month).padStart(2, "0")}-${new Date(year, month, 0).getDate()}`)
            .order("date", { ascending: false })
            .order("created_at", { ascending: false }),
          supabase
            .from("expenses")
            .select("*")
            .eq("user_id", user.id)
            .gte("date", `${year}-${String(month).padStart(2, "0")}-01`)
            .lte(
              "date",
              `${year}-${String(month).padStart(2, "0")}-${new Date(year, month, 0).getDate()}`
            )
            .order("date", { ascending: false }),
          fetchAllPages((from, to) =>
            supabase
              .from("income_records")
              .select("id, date, amount, payment_method")
              .eq("user_id", user.id)
              .order("id", { ascending: true })
              .range(from, to)
          ),
          fetchAllPages((from, to) =>
            supabase
              .from("expenses")
              .select("id, date, amount, payment_method")
              .eq("user_id", user.id)
              .order("id", { ascending: true })
              .range(from, to)
          ),
          fetchAllPages((from, to) =>
            supabase
              .from("lending_transactions")
              .select("id, type, amount, payment_method")
              .eq("user_id", user.id)
              .order("id", { ascending: true })
              .range(from, to)
          ),
          fetchAllPages((from, to) =>
            supabase
              .from("lending_repayments")
              .select("id, transaction_id, amount, payment_method")
              .eq("user_id", user.id)
              .order("id", { ascending: true })
              .range(from, to)
          ),
          supabase
            .from("account_starting_balances")
            .select("cash_balance, bank_balance")
            .eq("user_id", user.id)
            .maybeSingle(),
        ]);

      setIncomeRecords(incomeRes.data || []);
      setExpenses(expensesRes.data || []);
      if (lendingRes.error || repaymentsRes.error) {
        setLendingSummaryError(
          lendingRes.error?.message ||
            repaymentsRes.error?.message ||
            "Unable to load lending totals."
        );
      } else {
        setLendingSummaryError("");
        const repaidByTransaction = new Map<string, number>();
        (repaymentsRes.data || []).forEach(
          (repayment: { transaction_id: string; amount: number }) => {
            repaidByTransaction.set(
              repayment.transaction_id,
              (repaidByTransaction.get(repayment.transaction_id) || 0) +
                Math.round(Number(repayment.amount) * 100)
            );
          }
        );
        let lentCents = 0;
        let borrowedCents = 0;
        (lendingRes.data || []).forEach(
          (transaction: { id: string; type: string; amount: number }) => {
            const outstanding = Math.max(
              0,
              Math.round(Number(transaction.amount) * 100) -
                (repaidByTransaction.get(transaction.id) || 0)
            );
            if (transaction.type === "lent") lentCents += outstanding;
            if (transaction.type === "borrowed") borrowedCents += outstanding;
          }
        );
        setTotalLentOutstanding(lentCents / 100);
        setTotalBorrowedOutstanding(borrowedCents / 100);
      }

      const accountQueryError =
        allIncomeRes.error ||
        allExpensesRes.error ||
        lendingRes.error ||
        repaymentsRes.error ||
        startingBalancesRes.error;
      if (accountQueryError) {
        setAccountBalanceError(accountQueryError.message);
      } else {
        setAccountBalanceError("");
        const starting = startingBalancesRes.data;
        setAccountBalances(
          calculateAccountBalances(
            {
              cash: Number(starting?.cash_balance || 0),
              bank: Number(starting?.bank_balance || 0),
            },
            allIncomeRes.data || [],
            allExpensesRes.data || [],
            lendingRes.data || [],
            repaymentsRes.data || []
          )
        );
      }

      // Build available months from income + expenses
      const monthSet = new Set<string>();
      (allIncomeRes.data || []).forEach((r: { date: string }) => {
        const [y, m] = r.date.split("-").map(Number);
        monthSet.add(`${y}-${m}`);
      });
      (allExpensesRes.data || []).forEach((r: { date: string }) => {
        const d = new Date(r.date);
        monthSet.add(`${d.getFullYear()}-${d.getMonth() + 1}`);
      });
      // Always include current month
      const { year: cy, month: cm } = getCurrentYearMonth();
      monthSet.add(`${cy}-${cm}`);

      const months = Array.from(monthSet)
        .map((s) => {
          const [y, m] = s.split("-").map(Number);
          return { year: y, month: m };
        })
        .sort((a, b) => a.year - b.year || a.month - b.month);
      setAvailableMonths(months);

      // Cumulative savings: sum all months up to and including selected
      let cumulative = 0;
      for (const m of months) {
        if (m.year > year || (m.year === year && m.month > month)) break;
        const inc = (allIncomeRes.data || [])
          .filter((r: { date: string; amount: number }) => {
            const [y, mo] = r.date.split("-").map(Number);
            return y === m.year && mo === m.month;
          })
          .reduce((sum: number, r: { amount: number }) => sum + Number(r.amount), 0);
        const exp = (allExpensesRes.data || [])
          .filter((r: { date: string; amount: number }) => {
            return (
              Number(r.date.slice(0, 4)) === m.year && Number(r.date.slice(5, 7)) === m.month
            );
          })
          .reduce(
            (sum: number, r: { date: string; amount: number }) =>
              sum + r.amount,
            0
          );
        cumulative += inc - exp;
      }
      setCumulativeSavings(cumulative);
      setLoading(false);
    },
    [router]
  );

  useEffect(() => {
    const { year, month } = getCurrentYearMonth();
    setSelectedYear(year);
    setSelectedMonth(month);
    fetchData(year, month);
  }, [fetchData]);

  useEffect(() => {
    const handleFinancialRecordsChanged = () => {
      void fetchData(selectedYear, selectedMonth);
    };
    window.addEventListener(
      FINANCIAL_RECORDS_CHANGED_EVENT,
      handleFinancialRecordsChanged
    );
    return () =>
      window.removeEventListener(
        FINANCIAL_RECORDS_CHANGED_EVENT,
        handleFinancialRecordsChanged
      );
  }, [fetchData, selectedMonth, selectedYear]);

  function handleMonthChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const [y, m] = e.target.value.split("-").map(Number);
    setSelectedYear(y);
    setSelectedMonth(m);
    setLoading(true);
    fetchData(y, m);
  }

  function openAddIncome() {
    setEditingIncomeId(null);
    setIncomeForm({
      source: "",
      amount: "",
      date: todayAsInputDate(),
      note: "",
      paymentMethod: "",
    });
    setIncomeError("");
    setIncomeFormOpen(true);
  }

  function openEditIncome(record: IncomeRecord) {
    setEditingIncomeId(record.id);
    setIncomeForm({
      source: record.source,
      amount: String(record.amount),
      date: record.date,
      note: record.note || "",
      paymentMethod: record.payment_method || "",
    });
    setIncomeError("");
    setIncomeFormOpen(true);
  }

  async function saveIncome() {
    const val = Number(incomeForm.amount);
    if (!incomeForm.source.trim()) {
      setIncomeError("Enter an income source");
      return;
    }
    if (!Number.isFinite(val) || val <= 0) {
      setIncomeError("Enter a valid positive amount");
      return;
    }
    if (!incomeForm.date) {
      setIncomeError("Choose the date received");
      return;
    }
    if (!incomeForm.paymentMethod) {
      setIncomeError("Select where the income was received");
      return;
    }
    setSavingIncome(true);
    setIncomeError("");
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setSavingIncome(false);
      return;
    }

    const values = {
      source: incomeForm.source.trim(),
      amount: val,
      date: incomeForm.date,
      note: incomeForm.note.trim() || null,
      payment_method: incomeForm.paymentMethod,
    };
    const { error } = editingIncomeId
      ? await supabase.from("income_records").update(values).eq("id", editingIncomeId).eq("user_id", user.id)
      : await supabase.from("income_records").insert({ ...values, user_id: user.id });
    if (error) {
      setIncomeError(error.message);
      setSavingIncome(false);
      return;
    }
    setIncomeFormOpen(false);
    setSavingIncome(false);
    notifyFinancialRecordsChanged();
    fetchData(selectedYear, selectedMonth);
  }

  async function deleteIncome(record: IncomeRecord) {
    if (!confirm(`Delete ${record.source} income of ${formatCurrency(record.amount)}?`)) return;
    const supabase = createClient();
    const { error } = await supabase.from("income_records").delete().eq("id", record.id);
    if (error) {
      setIncomeError(error.message);
      return;
    }
    notifyFinancialRecordsChanged();
    fetchData(selectedYear, selectedMonth);
  }

  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
  const incomeAmount = incomeRecords.reduce((sum, record) => sum + Number(record.amount), 0);
  const savings = incomeAmount - totalExpenses;
  const availableBalance =
    savings - totalLentOutstanding + totalBorrowedOutstanding;

  const categoryBreakdown: Record<string, number> = {};
  expenses.forEach((e) => {
    const key =
      e.category === "Other" && e.custom_category
        ? e.custom_category
        : e.category;
    categoryBreakdown[key] = (categoryBreakdown[key] || 0) + e.amount;
  });
  const sortedCategories = Object.entries(categoryBreakdown).sort(
    (a, b) => b[1] - a[1]
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-gray-300 border-t-gray-700 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-20 max-w-lg mx-auto">
      {/* Header */}
      <div className="px-4 pt-8 pb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">
            {formatMonthYear(selectedYear, selectedMonth)}
          </h1>
        </div>
        <select
          value={`${selectedYear}-${selectedMonth}`}
          onChange={handleMonthChange}
          className="text-sm border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-gray-700 focus:outline-none"
        >
          {availableMonths.map(({ year, month }) => (
            <option key={`${year}-${month}`} value={`${year}-${month}`}>
              {formatMonthYear(year, month)}
            </option>
          ))}
        </select>
      </div>

      {/* Summary Cards */}
      <div className="px-4 space-y-3">
        {lendingSummaryError && (
          <p role="alert" className="text-sm text-red-600 bg-red-50 rounded-lg p-3">
            Unable to load Lend & Borrow totals: {lendingSummaryError}
          </p>
        )}
        {/* Income */}
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <div className="flex items-start justify-between gap-3">
            <button
              type="button"
              onClick={() => setIncomeDetailsOpen((open) => !open)}
              className="text-left"
              aria-expanded={incomeDetailsOpen}
            >
              <p className="text-xs text-gray-500 uppercase tracking-wide">Total Income</p>
              <span className="flex items-center gap-2 mt-1">
                <span className="text-2xl font-semibold text-gray-900">{incomeAmount > 0 ? formatCurrency(incomeAmount) : "—"}</span>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className={`text-gray-400 transition-transform ${incomeDetailsOpen ? "rotate-180" : ""}`}
                  aria-hidden="true"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </span>
            </button>
            <button onClick={openAddIncome} className="text-sm text-gray-900 font-medium border border-gray-300 rounded-lg px-3 py-1.5">Add Income</button>
          </div>
          {incomeError && !incomeFormOpen && <p className="text-red-500 text-xs mt-2">{incomeError}</p>}
          {incomeDetailsOpen && (
            <div className="mt-3 divide-y divide-gray-100">
              {incomeRecords.map((record) => (
                <div key={record.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate">{record.source}</p>
                    <p className="text-xs text-gray-400">{formatDate(record.date)}{record.payment_method ? ` · ${record.payment_method}` : ""}{record.note ? ` · ${record.note}` : ""}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-medium text-gray-900">{formatCurrency(record.amount)}</span>
                    <button onClick={() => openEditIncome(record)} className="text-xs text-gray-500 underline">Edit</button>
                    <button onClick={() => deleteIncome(record)} className="text-xs text-gray-400 hover:text-red-500">Delete</button>
                  </div>
                </div>
              ))}
              {incomeRecords.length === 0 && <p className="text-sm text-gray-400 py-2">No income records this month.</p>}
            </div>
          )}
        </div>

        {incomeFormOpen && (
          <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
            <p className="text-sm font-medium text-gray-900">{editingIncomeId ? "Edit Income" : "Add Income"}</p>
            <input type="text" required value={incomeForm.source} onChange={(e) => setIncomeForm({ ...incomeForm, source: e.target.value })} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" placeholder="Income source / name" />
            <input type="number" required min="0.01" step="0.01" value={incomeForm.amount} onChange={(e) => setIncomeForm({ ...incomeForm, amount: e.target.value })} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" placeholder="Amount" />
            <label className="block text-xs text-gray-600">
              Received To <span className="text-red-500">*</span>
              <select
                required
                value={incomeForm.paymentMethod}
                onChange={(e) =>
                  setIncomeForm({
                    ...incomeForm,
                    paymentMethod: e.target.value as PaymentMethod | "",
                  })
                }
                className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
              >
                <option value="" disabled>Select payment method</option>
                <option value="Cash">Cash</option>
                <option value="Bank">Bank</option>
              </select>
            </label>
            <input type="date" required value={incomeForm.date} onChange={(e) => setIncomeForm({ ...incomeForm, date: e.target.value })} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
            <textarea value={incomeForm.note} onChange={(e) => setIncomeForm({ ...incomeForm, note: e.target.value })} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" placeholder="Notes (optional)" rows={2} />
            {incomeError && <p className="text-red-500 text-xs">{incomeError}</p>}
            <div className="flex gap-2">
              <button onClick={saveIncome} disabled={savingIncome} className="flex-1 bg-gray-900 text-white py-2 rounded-lg text-sm font-medium disabled:opacity-50">{savingIncome ? "Saving…" : "Save Income"}</button>
              <button onClick={() => { setIncomeFormOpen(false); setIncomeError(""); }} className="flex-1 border border-gray-200 text-gray-600 py-2 rounded-lg text-sm">Cancel</button>
            </div>
          </div>
        )}

        {/* Expenses + Savings row */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <p className="text-xs text-gray-500 uppercase tracking-wide">
              Expenses
            </p>
            <p className="text-xl font-semibold text-gray-900 mt-1">
              {formatCurrency(totalExpenses)}
            </p>
          </div>
          <div
            className={`border rounded-xl p-4 ${
              savings >= 0
                ? "bg-white border-gray-200"
                : "bg-red-50 border-red-200"
            }`}
          >
            <p className="text-xs text-gray-500 uppercase tracking-wide">
              Savings
            </p>
            <p
              className={`text-xl font-semibold mt-1 ${
                savings >= 0 ? "text-gray-900" : "text-red-600"
              }`}
            >
              {formatCurrency(savings)}
            </p>
          </div>
        </div>

        <section aria-labelledby="money-by-account-heading">
          <h2
            id="money-by-account-heading"
            className="text-xs text-gray-500 uppercase tracking-wide mb-2 px-1"
          >
            Money by Account
          </h2>
          {accountBalanceError && (
            <p role="alert" className="text-xs text-red-600 bg-red-50 rounded-lg p-3 mb-2">
              Unable to load account balances: {accountBalanceError}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <p className="text-xs text-gray-500 uppercase tracking-wide">
                Cash Balance
              </p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {accountBalanceError ? "—" : formatCurrency(accountBalances.cash)}
              </p>
            </div>
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <p className="text-xs text-gray-500 uppercase tracking-wide">
                Bank Balance
              </p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {accountBalanceError ? "—" : formatCurrency(accountBalances.bank)}
              </p>
            </div>
          </div>
        </section>

        {/* Outstanding lending and borrowing are separate from income and expenses. */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <p className="text-xs text-gray-500 uppercase tracking-wide">
              Total Lent
            </p>
            <p className="text-xl font-semibold text-gray-900 mt-1">
              {lendingSummaryError ? "—" : formatCurrency(totalLentOutstanding)}
            </p>
          </div>
          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <p className="text-xs text-gray-500 uppercase tracking-wide">
              Total Borrowed
            </p>
            <p className="text-xl font-semibold text-gray-900 mt-1">
              {lendingSummaryError ? "—" : formatCurrency(totalBorrowedOutstanding)}
            </p>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide">
            Available Balance
          </p>
          <p
            className={`text-2xl font-semibold mt-1 ${
              availableBalance >= 0 ? "text-gray-900" : "text-red-600"
            }`}
          >
            {lendingSummaryError ? "—" : formatCurrency(availableBalance)}
          </p>
        </div>

        {/* Cumulative savings */}
        <div className="bg-gray-900 text-white rounded-xl p-4">
          <p className="text-xs text-gray-400 uppercase tracking-wide">
            Total Accumulated Savings
          </p>
          <p
            className={`text-2xl font-semibold mt-1 ${
              cumulativeSavings >= 0 ? "text-white" : "text-red-400"
            }`}
          >
            {formatCurrency(cumulativeSavings)}
          </p>
        </div>

        {/* Category Breakdown */}
        {sortedCategories.length > 0 && (
          <CategoryBreakdown
            sortedCategories={sortedCategories}
            expenses={expenses}
          />
        )}

        {/* Empty state */}
        {expenses.length === 0 && (
          <div className="text-center py-8 text-gray-400 text-sm">
            No expenses this month.
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
