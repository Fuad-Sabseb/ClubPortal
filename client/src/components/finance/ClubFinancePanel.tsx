import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  FileText,
  Plus,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { ApiError, apiRequest } from '../../lib/apiClient';
import type { UploadResponse } from '../../types/clubs';
import type {
  BudgetRequestItem,
  BudgetStatus,
  ClubTransactionsResponse,
  TxType,
} from '../../types/finance';

interface ClubFinancePanelProps {
  clubId: string;
  canManage: boolean;
}

const BUDGET_BADGE: Record<BudgetStatus, string> = {
  pending_advisor: 'bg-amber-50 text-amber-700 border-amber-200',
  pending_union: 'bg-purple-50 text-purple-700 border-purple-200',
  approved: 'bg-green-50 text-green-700 border-green-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
};

function formatEtb(amount: number) {
  return `${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ETB`;
}

export function ClubFinancePanel({ clubId, canManage }: ClubFinancePanelProps) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [txFilter, setTxFilter] = useState<string>('');
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [submittingReport, setSubmittingReport] = useState(false);

  // Budget form state
  const [bTitle, setBTitle] = useState('');
  const [bDesc, setBDesc] = useState('');
  const [bAmount, setBAmount] = useState('');
  const [bSemester, setBSemester] = useState('2026-Spring');
  const [bSaving, setBSaving] = useState(false);

  // Transaction form state
  const [txType, setTxType] = useState<TxType>('expense');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState('');
  const [txDesc, setTxDesc] = useState('');
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [txReceiptUrl, setTxReceiptUrl] = useState('');
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [txSaving, setTxSaving] = useState(false);

  const { data: budgetsData, isLoading: loadingBudgets } = useQuery<{
    budgets: BudgetRequestItem[];
  }>({
    queryKey: ['budgets', clubId],
    queryFn: () => apiRequest<{ budgets: BudgetRequestItem[] }>(`/api/budgets?clubId=${clubId}`),
  });

  const { data: txData, isLoading: loadingTx } = useQuery<ClubTransactionsResponse>({
    queryKey: ['transactions', clubId, txFilter],
    queryFn: () =>
      apiRequest<ClubTransactionsResponse>(
        `/api/clubs/${clubId}/transactions${txFilter ? `?txType=${txFilter}` : ''}`
      ),
  });

  const handleReceiptUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('folder', 'receipts');
    formData.append('file', file);
    setUploadingReceipt(true);
    try {
      const res = await apiRequest<UploadResponse>('/api/uploads', {
        method: 'POST',
        body: formData,
      });
      setTxReceiptUrl(res.url);
      showToast('Receipt uploaded', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Receipt upload failed', 'error');
    } finally {
      setUploadingReceipt(false);
    }
  };

  const handleCreateBudget = async (e: FormEvent) => {
    e.preventDefault();
    const amount = Number.parseFloat(bAmount);
    if (!bTitle.trim() || !bDesc.trim() || Number.isNaN(amount) || amount <= 0 || !bSemester.trim()) {
      showToast('Please fill all budget request fields with a valid amount', 'error');
      return;
    }

    setBSaving(true);
    try {
      await apiRequest(`/api/clubs/${clubId}/budgets`, {
        method: 'POST',
        body: {
          title: bTitle.trim(),
          description: bDesc.trim(),
          requestedAmount: amount,
          semester: bSemester.trim(),
        },
      });
      showToast('Budget request submitted for Faculty Advisor review', 'success');
      setBTitle('');
      setBDesc('');
      setBAmount('');
      setBudgetModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['budgets', clubId] });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to submit budget', 'error');
    } finally {
      setBSaving(false);
    }
  };

  const handleCreateTx = async (e: FormEvent) => {
    e.preventDefault();
    const amount = Number.parseFloat(txAmount);
    if (
      !txCategory.trim() ||
      !txDesc.trim() ||
      !txDate ||
      Number.isNaN(amount) ||
      amount <= 0
    ) {
      showToast('Please enter a valid transaction amount, category, and description', 'error');
      return;
    }

    setTxSaving(true);
    try {
      await apiRequest(`/api/clubs/${clubId}/transactions`, {
        method: 'POST',
        body: {
          txType,
          amount,
          category: txCategory.trim(),
          description: txDesc.trim(),
          txDate,
          receiptUrl: txReceiptUrl || undefined,
        },
      });
      showToast('Financial transaction recorded', 'success');
      setTxAmount('');
      setTxCategory('');
      setTxDesc('');
      setTxReceiptUrl('');
      setTxModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['transactions', clubId] });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to record transaction', 'error');
    } finally {
      setTxSaving(false);
    }
  };

  const handleSemesterReport = async () => {
    setSubmittingReport(true);
    try {
      await apiRequest(`/api/clubs/${clubId}/semester-report`, {
        method: 'PATCH',
        body: { notes: 'Semester financial records verified and submitted to JUSU.' },
      });
      showToast('Semester financial report submitted to Student Union', 'success');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['transactions', clubId] }),
        queryClient.invalidateQueries({ queryKey: ['club'] }),
      ]);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to submit semester report', 'error');
    } finally {
      setSubmittingReport(false);
    }
  };

  const summary = txData?.summary ?? { totalIncome: 0, totalExpense: 0, balance: 0 };

  return (
    <div className="space-y-6">
      {/* Balance Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500">
            <span>Total Income</span>
            <ArrowUpCircle className="h-4 w-4 text-green-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-green-700">
            {formatEtb(summary.totalIncome)}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500">
            <span>Total Expenses</span>
            <ArrowDownCircle className="h-4 w-4 text-red-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-red-700">
            {formatEtb(summary.totalExpense)}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500">
            <span>Remaining Balance</span>
            <Wallet className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-gray-900">
            {formatEtb(summary.balance)}
          </div>
        </div>
      </div>

      {/* Budget Requests */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Budget Requests</h2>
            <p className="text-xs text-gray-500">
              Requests ≥ 5,000 ETB escalate from Faculty Advisor to Student Union (BR-5).
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={() => setBudgetModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Request Budget
            </button>
          )}
        </div>

        {loadingBudgets ? (
          <div className="h-24 bg-gray-100 rounded-lg animate-pulse" />
        ) : budgetsData?.budgets.length === 0 ? (
          <p className="text-sm text-gray-500 py-4">No budget requests submitted yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-gray-500 uppercase bg-gray-50 border-y border-gray-200">
                <tr>
                  <th className="px-3 py-2">Title</th>
                  <th className="px-3 py-2">Semester</th>
                  <th className="px-3 py-2">Requested</th>
                  <th className="px-3 py-2">Approved</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {budgetsData?.budgets.map((b) => (
                  <tr key={b.id}>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-gray-900">{b.title}</div>
                      {b.reviewNotes && (
                        <div className="text-xs text-gray-500">Note: {b.reviewNotes}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-gray-600">{b.semester}</td>
                    <td className="px-3 py-2.5 text-xs font-medium">
                      {formatEtb(b.requestedAmount)}
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      {b.approvedAmount !== null ? formatEtb(b.approvedAmount) : '—'}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-block px-2 py-0.5 text-xs font-medium rounded-full border capitalize ${
                          BUDGET_BADGE[b.status]
                        }`}
                      >
                        {b.status.replace('_', ' ')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Financial Ledger */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-gray-900">Financial Ledger</h2>
            <select
              value={txFilter}
              onChange={(e) => setTxFilter(e.target.value)}
              className="px-2.5 py-1 text-xs border border-gray-300 rounded-lg bg-white"
              aria-label="Filter transactions"
            >
              <option value="">All Types</option>
              <option value="income">Income</option>
              <option value="expense">Expense</option>
            </select>
          </div>

          {canManage && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={submittingReport}
                onClick={handleSemesterReport}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                {submittingReport ? 'Reporting...' : 'Submit Semester Report'}
              </button>
              <button
                type="button"
                onClick={() => setTxModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                Record Transaction
              </button>
            </div>
          )}
        </div>

        {loadingTx ? (
          <div className="h-24 bg-gray-100 rounded-lg animate-pulse" />
        ) : txData?.transactions.length === 0 ? (
          <p className="text-sm text-gray-500 py-4">No financial transactions recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-gray-500 uppercase bg-gray-50 border-y border-gray-200">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Category</th>
                  <th className="px-3 py-2">Description</th>
                  <th className="px-3 py-2">Amount</th>
                  <th className="px-3 py-2">Receipt</th>
                  <th className="px-3 py-2">Union Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {txData?.transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-3 py-2.5 text-xs text-gray-600">
                      {new Date(tx.txDate).toLocaleDateString()}
                    </td>
                    <td className="px-3 py-2.5 text-xs font-medium text-gray-800">
                      {tx.category}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-gray-600">{tx.description}</td>
                    <td
                      className={`px-3 py-2.5 text-xs font-semibold ${
                        tx.txType === 'income' ? 'text-green-700' : 'text-red-700'
                      }`}
                    >
                      {tx.txType === 'income' ? '+' : '-'}
                      {formatEtb(tx.amount)}
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      {tx.receiptUrl ? (
                        <a
                          href={tx.receiptUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          View
                        </a>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      {tx.reportedToUnion ? (
                        <span className="text-green-700 font-medium">Reported</span>
                      ) : (
                        <span className="text-amber-700">Pending Report</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Request Budget Modal */}
      {budgetModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setBudgetModalOpen(false)}
        >
          <div
            className="bg-white rounded-xl border border-gray-200 shadow-xl max-w-md w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">Submit Budget Request</h3>
              <button
                type="button"
                onClick={() => setBudgetModalOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateBudget} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Title</label>
                <input
                  type="text"
                  value={bTitle}
                  onChange={(e) => setBTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Amount (ETB)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={bAmount}
                    onChange={(e) => setBAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Semester</label>
                  <input
                    type="text"
                    value={bSemester}
                    onChange={(e) => setBSemester(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Justification / Description
                </label>
                <textarea
                  rows={3}
                  value={bDesc}
                  onChange={(e) => setBDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBudgetModalOpen(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bSaving}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {bSaving ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Transaction Modal */}
      {txModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setTxModalOpen(false)}
        >
          <div
            className="bg-white rounded-xl border border-gray-200 shadow-xl max-w-md w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">Record Transaction</h3>
              <button
                type="button"
                onClick={() => setTxModalOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateTx} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Type</label>
                  <select
                    value={txType}
                    onChange={(e) => setTxType(e.target.value as TxType)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                  >
                    <option value="expense">Expense</option>
                    <option value="income">Income</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Amount (ETB)
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Category</label>
                  <input
                    type="text"
                    value={txCategory}
                    onChange={(e) => setTxCategory(e.target.value)}
                    placeholder="e.g. Catering, Grant"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Description</label>
                <input
                  type="text"
                  value={txDesc}
                  onChange={(e) => setTxDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Receipt (Optional)
                </label>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingReceipt ? 'Uploading...' : 'Upload Receipt'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,application/pdf"
                      onChange={handleReceiptUpload}
                      className="hidden"
                      disabled={uploadingReceipt}
                    />
                  </label>
                  {txReceiptUrl && (
                    <span className="text-xs text-green-700 truncate max-w-[180px]">Attached</span>
                  )}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTxModalOpen(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={txSaving || uploadingReceipt}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {txSaving ? 'Recording...' : 'Save Transaction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
