"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { notifyFinancialRecordsChanged } from "@/lib/financial-events";
import BottomNav from "@/components/BottomNav";
import type { User } from "@supabase/supabase-js";

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [clearing, setClearing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [startingBalances, setStartingBalances] = useState({
    cash: "0",
    bank: "0",
  });
  const [startingBalanceError, setStartingBalanceError] = useState("");
  const [startingBalanceSaved, setStartingBalanceSaved] = useState(false);
  const [savingStartingBalances, setSavingStartingBalances] = useState(false);

  useEffect(() => {
    async function loadSettings() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/auth");
        return;
      }
      setUser(user);
      const { data, error } = await supabase
        .from("account_starting_balances")
        .select("cash_balance, bank_balance")
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) {
        setStartingBalanceError(error.message);
        return;
      }
      if (data) {
        setStartingBalances({
          cash: String(data.cash_balance),
          bank: String(data.bank_balance),
        });
      }
    }

    void loadSettings();
  }, [router]);

  async function saveStartingBalances(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cashBalance = Number(startingBalances.cash);
    const bankBalance = Number(startingBalances.bank);
    if (
      !Number.isFinite(cashBalance) ||
      !Number.isFinite(bankBalance)
    ) {
      setStartingBalanceError("Enter valid starting balances.");
      return;
    }

    setSavingStartingBalances(true);
    setStartingBalanceError("");
    setStartingBalanceSaved(false);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setSavingStartingBalances(false);
      router.replace("/auth");
      return;
    }
    const { error } = await supabase.from("account_starting_balances").upsert(
      {
        user_id: user.id,
        cash_balance: cashBalance,
        bank_balance: bankBalance,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );
    setSavingStartingBalances(false);
    if (error) {
      setStartingBalanceError(error.message);
      return;
    }
    setStartingBalanceSaved(true);
    notifyFinancialRecordsChanged();
  }

  async function handleLogout() {
    setLoggingOut(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/auth");
  }

  async function handleClearData() {
    if (
      !confirm(
        "This will permanently delete ALL your expenses, income, lending transactions, repayment records and starting balances. This cannot be undone. Continue?"
      )
    )
      return;

    setClearing(true);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setClearing(false);
      router.replace("/auth");
      return;
    }

    const results = await Promise.all([
      supabase.from("expenses").delete().eq("user_id", user.id),
      supabase.from("income_records").delete().eq("user_id", user.id),
      supabase.from("monthly_income").delete().eq("user_id", user.id),
      supabase.from("lending_transactions").delete().eq("user_id", user.id),
      supabase.from("lending_repayments").delete().eq("user_id", user.id),
      supabase.from("account_starting_balances").delete().eq("user_id", user.id),
    ]);

    const failure = results.find((result) => result.error)?.error;
    if (failure) {
      setClearing(false);
      alert(`Could not clear all data: ${failure.message}`);
      return;
    }

    setClearing(false);
    notifyFinancialRecordsChanged();
    alert("All data cleared.");
    router.replace("/dashboard");
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-gray-300 border-t-gray-700 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-20 max-w-lg mx-auto">
      <div className="px-4 pt-8 pb-4">
        <h1 className="text-xl font-semibold text-gray-900">Settings</h1>
      </div>

      <div className="px-4 space-y-3">
        <form
          onSubmit={saveStartingBalances}
          className="bg-white border border-gray-200 rounded-xl p-4 space-y-3"
        >
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wide">
              Starting Balances
            </p>
            <p className="text-xs text-gray-400 mt-1">
              Set the Cash and Bank amounts you had before tracking transactions.
            </p>
          </div>
          <label className="block text-sm text-gray-700">
            Starting Cash Balance
            <span className="relative block mt-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">
                ₹
              </span>
              <input
                type="number"
                required
                step="0.01"
                value={startingBalances.cash}
                onChange={(event) =>
                  setStartingBalances({
                    ...startingBalances,
                    cash: event.target.value,
                  })
                }
                className="w-full border border-gray-300 rounded-lg pl-7 pr-3 py-2.5 text-gray-900"
              />
            </span>
          </label>
          <label className="block text-sm text-gray-700">
            Starting Bank Balance
            <span className="relative block mt-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">
                ₹
              </span>
              <input
                type="number"
                required
                step="0.01"
                value={startingBalances.bank}
                onChange={(event) =>
                  setStartingBalances({
                    ...startingBalances,
                    bank: event.target.value,
                  })
                }
                className="w-full border border-gray-300 rounded-lg pl-7 pr-3 py-2.5 text-gray-900"
              />
            </span>
          </label>
          {startingBalanceError && (
            <p role="alert" className="text-xs text-red-600">
              {startingBalanceError}
            </p>
          )}
          {startingBalanceSaved && (
            <p role="status" className="text-xs text-gray-500">
              Starting balances saved.
            </p>
          )}
          <button
            type="submit"
            disabled={savingStartingBalances}
            className="w-full bg-gray-900 text-white py-2.5 rounded-lg text-sm font-medium disabled:opacity-50"
          >
            {savingStartingBalances ? "Saving…" : "Save Starting Balances"}
          </button>
        </form>

        {/* Account */}
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-2">
            Account
          </p>
          <p className="text-sm text-gray-900">{user.email}</p>
          <p className="text-xs text-gray-400 mt-1">
            Member since{" "}
            {new Date(user.created_at).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>

        {/* Logout */}
        <button
          onClick={handleLogout}
          disabled={loggingOut}
          className="w-full bg-white border border-gray-200 rounded-xl p-4 text-left text-sm font-medium text-gray-900 disabled:opacity-50"
        >
          {loggingOut ? "Signing out…" : "Sign out"}
        </button>

        {/* Clear Data */}
        <div className="bg-white border border-red-200 rounded-xl p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-2">
            Danger Zone
          </p>
          <p className="text-sm text-gray-600 mb-3">
            Permanently delete all your expenses, income, lending transactions, repayment records and starting balances.
          </p>
          <button
            onClick={handleClearData}
            disabled={clearing}
            className="w-full border border-red-300 text-red-600 py-2.5 rounded-lg text-sm font-medium disabled:opacity-50"
          >
            {clearing ? "Clearing…" : "Clear All Data"}
          </button>
        </div>
      </div>

      <BottomNav />
    </div>
  );
}
