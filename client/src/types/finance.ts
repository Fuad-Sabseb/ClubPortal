export type BudgetStatus = 'pending_advisor' | 'pending_union' | 'approved' | 'rejected';
export type TxType = 'income' | 'expense';

export interface BudgetRequestItem {
  id: string;
  clubId: string;
  clubName: string | null;
  submittedBy: string;
  submittedByName: string | null;
  eventId: string | null;
  title: string;
  description: string;
  requestedAmount: number;
  approvedAmount: number | null;
  semester: string;
  status: BudgetStatus;
  advisorReviewedBy: string | null;
  advisorReviewedAt: string | null;
  unionReviewedBy: string | null;
  unionReviewedAt: string | null;
  reviewNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialTransactionItem {
  id: string;
  clubId: string;
  budgetRequestId: string | null;
  recordedBy: string;
  recordedByName: string | null;
  txType: TxType;
  amount: number;
  category: string;
  description: string;
  receiptUrl: string | null;
  txDate: string;
  reportedToUnion: boolean;
  createdAt: string;
}

export interface ClubTransactionsResponse {
  transactions: FinancialTransactionItem[];
  summary: {
    totalIncome: number;
    totalExpense: number;
    balance: number;
  };
}
