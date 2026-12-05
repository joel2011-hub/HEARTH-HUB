import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CreditCard,
  History,
  Pencil,
  Plus,
  Receipt,
  Repeat,
  Search,
  Trash2,
} from 'lucide-react';
import { useHomeBase } from '../../context/HomeBaseContext';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type RecurringPayment,
  type Transaction,
} from '../../types/homebase';
import { canLogRecurringForPeriod, formatCurrency, formatDisplayDate } from '../../utils/finance';
import { FinancialCalendar } from '../finance/FinancialCalendar';
import { FinanceScannerModal } from '../modals/FinanceScannerModal';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/GlassPrimitives';
import { Modal } from '../ui/Modal';

export const TransactionsView: React.FC = () => {
  const {
    household,
    transactions,
    recurringPayments,
    isAdmin,
    can,
    saveTransaction,
    removeTransaction,
    saveRecurringPayment,
    logRecurringOccurrence,
  } = useHomeBase();

  const currency = household?.currency ?? 'NGN';
  const dateFormat = household?.dateFormat ?? 'DD/MM/YYYY';
  const canRecord = can('recordExpenses');

  const [activeTab, setActiveTab] = useState<'ledger' | 'calendar' | 'recurring'>('ledger');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerDefaultDate, setScannerDefaultDate] = useState<string | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'date_desc' | 'amount_desc' | 'amount_asc'>('date_desc');

  // Transaction Modal
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<'income' | 'expense'>('expense');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer');
  const [description, setDescription] = useState('');
  const [receiptRef, setReceiptRef] = useState('');

  // Recurring Modal
  const [recModalOpen, setRecModalOpen] = useState(false);
  const [recTitle, setRecTitle] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recType, setRecType] = useState<'income' | 'expense'>('expense');
  const [recCategory, setRecCategory] = useState<string>('Utilities');
  const [recFreq, setRecFreq] = useState<RecurringPayment['frequency']>('monthly');
  const [recDue, setRecDue] = useState(new Date().toISOString().slice(0, 10));

  const allCategories = useMemo(() => {
    const set = new Set<string>([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES]);
    transactions.forEach((t) => set.add(t.category));
    return Array.from(set);
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((t) => {
        if (typeFilter !== 'all' && t.type !== typeFilter) return false;
        if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
        if (q && !t.title.toLowerCase().includes(q) && !t.category.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'amount_desc') return b.amount - a.amount;
        if (sortBy === 'amount_asc') return a.amount - b.amount;
        return b.date.localeCompare(a.date);
      });
  }, [transactions, search, typeFilter, categoryFilter, sortBy]);

  const openAddTx = (presetDate?: string) => {
    setEditingTx(null);
    setTitle('');
    setAmount('');
    setType('expense');
    setCategory(EXPENSE_CATEGORIES[0]);
    setDate(presetDate || new Date().toISOString().slice(0, 10));
    setPaymentMethod('Bank Transfer');
    setDescription('');
    setReceiptRef('');
    setTxModalOpen(true);
  };

  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setTitle(tx.title);
    setAmount(String(tx.amount));
    setType(tx.type);
    setCategory(tx.category);
    setDate(tx.date.slice(0, 10));
    setPaymentMethod(tx.paymentMethod);
    setDescription(tx.description || '');
    setReceiptRef(tx.receiptRef || '');
    setTxModalOpen(true);
  };

  const handleSaveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!title.trim() || !Number.isFinite(num) || num <= 0) return;
    await saveTransaction({
      id: editingTx?.id,
      title: title.trim(),
      amount: num,
      type,
      category,
      date,
      paymentMethod,
      description: description.trim() || undefined,
      receiptRef: receiptRef.trim() || undefined,
    });
    setTxModalOpen(false);
  };

  const handleSaveRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(recAmount);
    if (!recTitle.trim() || !Number.isFinite(num) || num <= 0) return;
    await saveRecurringPayment({
      title: recTitle.trim(),
      amount: num,
      type: recType,
      category: recCategory,
      frequency: recFreq,
      nextDueDate: recDue,
      paymentMethod: 'Bank Transfer',
      isActive: true,
    });
    setRecModalOpen(false);
    setRecTitle('');
    setRecAmount('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#556070] dark:text-[#98A3B3]">
            Full Audit Trail & Scheduled Bills
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
            Transactions & Recurring Bills
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedControl
            layoutId="tx-main-tab"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { id: 'ledger', label: `Transactions (${transactions.length})` },
              { id: 'calendar', label: 'Calendar' },
              { id: 'recurring', label: `Recurring (${recurringPayments.length})` },
            ]}
          />

          {canRecord && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setScannerDefaultDate(undefined);
                  setScannerOpen(true);
                }}
                icon={<Receipt className="h-4 w-4" />}
              >
                Scan Receipt / Slip
              </Button>
              <Button
                size="sm"
                onClick={() => (activeTab === 'recurring' ? setRecModalOpen(true) : openAddTx())}
                icon={<Plus className="h-4 w-4" />}
              >
                {activeTab === 'recurring' ? 'Add Recurring' : 'Add Transaction'}
              </Button>
            </div>
          )}
        </div>
      </div>

      {activeTab === 'calendar' ? (
        <FinancialCalendar
          onAddTransactionForDate={(d) => openAddTx(d)}
          onScanSlipForDate={(d) => {
            setScannerDefaultDate(d);
            setScannerOpen(true);
          }}
        />
      ) : activeTab === 'ledger' ? (
        <>
          <div className="rounded-[26px] glass-panel p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-4 relative">
              <Search className="h-4 w-4 text-[#556070] dark:text-[#98A3B3] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title or category..."
                className="w-full pl-10 pr-4 py-2 rounded-2xl glass-input text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <select
                aria-label="Filter by type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
                className="w-full rounded-2xl glass-input px-3.5 py-2 text-sm"
              >
                <option value="all">All Types</option>
                <option value="income">Income</option>
                <option value="expense">Expense</option>
              </select>
            </div>
            <div className="md:col-span-3">
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2 text-sm"
              >
                <option value="All">All Categories</option>
                {allCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3">
              <select
                aria-label="Sort transactions"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="w-full rounded-2xl glass-input px-3.5 py-2 text-sm"
              >
                <option value="date_desc">Sort: Newest Date</option>
                <option value="amount_desc">Sort: Highest Amount</option>
                <option value="amount_asc">Sort: Lowest Amount</option>
              </select>
            </div>
          </div>

          <div className="rounded-[26px] glass-panel overflow-x-auto">
            {filteredTransactions.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <CreditCard className="h-8 w-8 mx-auto text-[#556070] dark:text-[#98A3B3]" />
                <p className="font-display text-lg font-semibold">No transactions recorded</p>
                <p className="text-sm text-[#556070] dark:text-[#98A3B3]">
                  Log income, expenses, or complete a shopping purchase to see entries here.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b glass-divider text-xs text-[#556070] dark:text-[#98A3B3]">
                    <th className="py-3.5 px-5 font-medium">Transaction</th>
                    <th className="py-3.5 px-4 font-medium">Category</th>
                    <th className="py-3.5 px-4 font-medium">Date</th>
                    <th className="py-3.5 px-4 font-medium">Recorded By</th>
                    <th className="py-3.5 px-4 font-medium text-right">Amount</th>
                    <th className="py-3.5 px-5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y glass-divider text-sm">
                  {filteredTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-black/[0.025] dark:hover:bg-white/[0.03] transition-colors">
                      <td className="py-3.5 px-5">
                        <button
                          type="button"
                          onClick={() => setDetailTx(tx)}
                          className="text-left font-medium text-[#0E131B] dark:text-[#F4F6FA] hover:underline cursor-pointer"
                        >
                          {tx.title}
                        </button>
                        <p className="text-xs text-[#556070] dark:text-[#98A3B3]">{tx.paymentMethod}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#556070] dark:text-[#98A3B3]">{tx.category}</td>
                      <td className="py-3.5 px-4 text-xs font-mono tabular-nums">
                        {formatDisplayDate(tx.date, dateFormat)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#556070] dark:text-[#98A3B3]">{tx.recordedByName}</td>
                      <td
                        className={`py-3.5 px-4 text-right font-mono font-semibold tabular-nums ${
                          tx.type === 'income' ? 'text-[var(--hb-accent)]' : 'text-[#0E131B] dark:text-[#F4F6FA]'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatCurrency(tx.amount, currency)}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {canRecord && (
                            <button
                              type="button"
                              onClick={() => openEditTx(tx)}
                              aria-label={`Edit ${tx.title}`}
                              className="p-2 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => removeTransaction(tx.id)}
                              aria-label={`Delete ${tx.title}`}
                              className="p-2 rounded-full text-[#C6382B] dark:text-[#F87171] hover:bg-red-500/12 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {recurringPayments.length === 0 ? (
            <div className="md:col-span-3 rounded-[26px] glass-panel p-12 text-center space-y-2">
              <CalendarClock className="h-8 w-8 mx-auto text-[#556070] dark:text-[#98A3B3]" />
              <p className="font-display text-lg font-semibold">No recurring bills or income scheduled</p>
              <p className="text-sm text-[#556070] dark:text-[#98A3B3]">
                Schedule electricity, internet, water, or monthly allowances.
              </p>
            </div>
          ) : (
            recurringPayments.map((rec) => {
              const ready = canLogRecurringForPeriod(rec);
              return (
                <div
                  key={rec.id}
                  className="rounded-[26px] glass-panel p-5 space-y-4 transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-[#556070] dark:text-[#98A3B3] capitalize">
                        {rec.frequency} · {rec.category}
                      </p>
                      <h4 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
                        {rec.title}
                      </h4>
                    </div>
                    <Repeat className="h-4 w-4 text-[var(--hb-accent)]" />
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono text-xl font-bold tabular-nums">
                      {formatCurrency(rec.amount, currency)}
                    </span>
                    <span className="text-xs font-mono text-[#556070] dark:text-[#98A3B3]">
                      Due {formatDisplayDate(rec.nextDueDate, dateFormat)}
                    </span>
                  </div>
                  {canRecord && (
                    <Button
                      size="sm"
                      variant={ready ? 'primary' : 'secondary'}
                      disabled={!ready}
                      className="w-full"
                      onClick={() => logRecurringOccurrence(rec.id)}
                    >
                      {ready ? 'Log Payment for Current Cycle' : 'Already Logged This Cycle'}
                    </Button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Add / Edit Transaction Modal */}
      <Modal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title={editingTx ? `Edit ${editingTx.title}` : 'Add Transaction'}
        subtitle="All edits are recorded in the financial audit trail."
      >
        <form onSubmit={handleSaveTx} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <SegmentedControl
                layoutId="tx-modal-type"
                value={type}
                onChange={(t) => {
                  setType(t);
                  setCategory(t === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
                }}
                options={[
                  { id: 'expense', label: 'Expense' },
                  { id: 'income', label: 'Income' },
                ]}
                size="md"
                className="w-full justify-center"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="tx-title" className="block text-xs font-medium mb-1">
                Transaction Title
              </label>
              <input
                id="tx-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="tx-amt" className="block text-xs font-medium mb-1">
                Amount ({currency})
              </label>
              <input
                id="tx-amt"
                type="number"
                min="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="tx-date" className="block text-xs font-medium mb-1">
                Date
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="tx-cat" className="block text-xs font-medium mb-1">
                Category
              </label>
              <select
                id="tx-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              >
                {(type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="tx-method" className="block text-xs font-medium mb-1">
                Payment Method
              </label>
              <select
                id="tx-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              >
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Debit Card">Debit Card</option>
                <option value="Cash">Cash</option>
                <option value="Mobile Wallet">Mobile Wallet</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="tx-desc" className="block text-xs font-medium mb-1">
                Description (Optional)
              </label>
              <input
                id="tx-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setTxModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingTx ? 'Save Changes' : 'Record Transaction'}</Button>
          </div>
        </form>
      </Modal>

      {/* Transaction Detail & Audit Trail Modal */}
      <Modal
        open={Boolean(detailTx)}
        onClose={() => setDetailTx(null)}
        title={detailTx?.title || 'Transaction Details'}
        subtitle={detailTx ? `${detailTx.category} · ${formatDisplayDate(detailTx.date, dateFormat)}` : ''}
      >
        {detailTx && (
          <div className="space-y-4 text-xs">
            <div className="rounded-2xl glass-subtle p-4 flex items-center justify-between">
              <span className="capitalize font-medium">{detailTx.type}</span>
              <span className="font-mono text-xl font-bold tabular-nums">
                {formatCurrency(detailTx.amount, currency)}
              </span>
            </div>
            <div className="space-y-1.5">
              <p>
                <strong>Payment Method:</strong> {detailTx.paymentMethod}
              </p>
              <p>
                <strong>Recorded By:</strong> {detailTx.recordedByName}
              </p>
              {detailTx.description && (
                <p>
                  <strong>Description:</strong> {detailTx.description}
                </p>
              )}
            </div>
            <div className="pt-3 border-t glass-divider">
              <p className="font-semibold flex items-center gap-1.5 mb-2">
                <History className="h-3.5 w-3.5" /> Edit Audit History
              </p>
              {!detailTx.auditTrail || detailTx.auditTrail.length === 0 ? (
                <p className="text-[#556070] dark:text-[#98A3B3]">No edits since creation.</p>
              ) : (
                <div className="divide-y glass-divider rounded-2xl glass-subtle px-3.5">
                  {detailTx.auditTrail.map((a, idx) => (
                    <div key={idx} className="py-2.5">
                      <p className="font-medium">{a.summary}</p>
                      <p className="text-[#556070] dark:text-[#98A3B3]">
                        {a.editedByName} · {formatDisplayDate(a.editedAt, dateFormat)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Add Recurring Modal */}
      <Modal
        open={recModalOpen}
        onClose={() => setRecModalOpen(false)}
        title="Schedule Recurring Bill or Income"
        subtitle="HomeBase prevents duplicate transactions when logging each billing cycle."
      >
        <form onSubmit={handleSaveRecurring} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="rec-title" className="block text-xs font-medium mb-1">
                Title
              </label>
              <input
                id="rec-title"
                type="text"
                required
                value={recTitle}
                onChange={(e) => setRecTitle(e.target.value)}
                placeholder="e.g., Fiber Internet Subscription"
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="rec-amt" className="block text-xs font-medium mb-1">
                Amount ({currency})
              </label>
              <input
                id="rec-amt"
                type="number"
                min="1"
                required
                value={recAmount}
                onChange={(e) => setRecAmount(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="rec-freq" className="block text-xs font-medium mb-1">
                Frequency
              </label>
              <select
                id="rec-freq"
                value={recFreq}
                onChange={(e) => setRecFreq(e.target.value as RecurringPayment['frequency'])}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
            <div>
              <label htmlFor="rec-cat" className="block text-xs font-medium mb-1">
                Category
              </label>
              <select
                id="rec-cat"
                value={recCategory}
                onChange={(e) => setRecCategory(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              >
                {[...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rec-due" className="block text-xs font-medium mb-1">
                Next Due Date
              </label>
              <input
                id="rec-due"
                type="date"
                value={recDue}
                onChange={(e) => setRecDue(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setRecModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Schedule Payment</Button>
          </div>
        </form>
      </Modal>
      {/* Income & Expense Receipt / Slip Scanner */}
      {canRecord && (
        <FinanceScannerModal
          open={scannerOpen}
          onClose={() => setScannerOpen(false)}
          defaultDate={scannerDefaultDate}
        />
      )}
    </div>
  );
};
