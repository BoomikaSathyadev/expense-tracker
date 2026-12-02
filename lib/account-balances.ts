import type { PaymentMethod } from "@/lib/types";

type StartingBalances = {
  cash: number;
  bank: number;
};

type AccountTransaction = {
  id: string;
  type: "lent" | "borrowed";
  amount: number;
  payment_method: PaymentMethod | null;
};

type AccountRepayment = {
  transaction_id: string;
  amount: number;
  payment_method: PaymentMethod | null;
};

type AccountRecord = {
  amount: number;
  payment_method: PaymentMethod | null;
};

export function calculateAccountBalances(
  starting: StartingBalances,
  income: AccountRecord[],
  expenses: AccountRecord[],
  transactions: AccountTransaction[],
  repayments: AccountRepayment[]
): StartingBalances {
  const balancesInCents = {
    Cash: Math.round(starting.cash * 100),
    Bank: Math.round(starting.bank * 100),
  };
  const transactionTypes = new Map(
    transactions.map((transaction) => [transaction.id, transaction.type])
  );
  const apply = (method: PaymentMethod | null, amount: number) => {
    if (method) balancesInCents[method] += Math.round(amount * 100);
  };

  income.forEach((record) => apply(record.payment_method, record.amount));
  expenses.forEach((record) => apply(record.payment_method, -record.amount));
  transactions.forEach((transaction) =>
    apply(
      transaction.payment_method,
      transaction.type === "borrowed" ? transaction.amount : -transaction.amount
    )
  );
  repayments.forEach((repayment) => {
    const type = transactionTypes.get(repayment.transaction_id);
    if (!type) return;
    apply(
      repayment.payment_method,
      type === "lent" ? repayment.amount : -repayment.amount
    );
  });

  return {
    cash: balancesInCents.Cash / 100,
    bank: balancesInCents.Bank / 100,
  };
}
