import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Plus, Receipt, Repeat } from 'lucide-react';
import { useHomeBase } from '../../context/HomeBaseContext';
import {
  buildMonthCalendarGrid,
  canLogRecurringForPeriod,
  formatCurrency,
  formatDisplayDate,
} from '../../utils/finance';
import { Button } from '../ui/Button';

interface FinancialCalendarProps {
  onAddTransactionForDate: (dateStr: string) => void;
  onScanSlipForDate: (dateStr: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const FinancialCalendar: React.FC<FinancialCalendarProps> = ({
  onAddTransactionForDate,
  onScanSlipForDate,
}) => {
  const { household, transactions, recurringPayments, can, logRecurringOccurrence } = useHomeBase();
  const currency = household?.currency ?? 'NGN';
  const dateFormat = household?.dateFormat ?? 'DD/MM/YYYY';
  const canRecord = can('recordExpenses');

  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const cells = useMemo(
    () => buildMonthCalendarGrid(viewYear, viewMonth, transactions, recurringPayments, todayStr),
    [viewYear, viewMonth, transactions, recurringPayments, todayStr]
  );

  const selectedCell = useMemo(
    () => cells.find((c) => c.dateStr === selectedDate) ?? cells.find((c) => c.inCurrentMonth) ?? cells[0],
    [cells, selectedDate]
  );

  const monthTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const c of cells) {
      if (!c.inCurrentMonth) continue;
      income += c.incomeTotal;
      expense += c.expenseTotal;
    }
    return { income, expense, net: income - expense };
  }, [cells]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedDate(todayStr);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left 8 Cols: Monthly Ledger Grid */}
      <section className="xl:col-span-8 rounded-[26px] glass-panel p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className="h-10 w-10 rounded-2xl flex items-center justify-center text-[var(--hb-accent)]"
              style={{ background: 'var(--hb-accent-soft)' }}
            >
              <CalendarIcon className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-lg font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
                {MONTH_NAMES[viewMonth]} {viewYear}
              </h3>
              <p className="text-xs font-mono tabular-nums text-[#556070] dark:text-[#98A3B3]">
                In +{formatCurrency(monthTotals.income, currency)} · Out -
                {formatCurrency(monthTotals.expense, currency)} · Net{' '}
                <span className={monthTotals.net >= 0 ? 'text-[var(--hb-accent)]' : 'text-[#C6382B]'}>
                  {monthTotals.net >= 0 ? '+' : ''}
                  {formatCurrency(monthTotals.net, currency)}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="Previous month"
              className="min-h-[38px] min-w-[38px] rounded-xl glass-subtle flex items-center justify-center text-[#0E131B] dark:text-[#F4F6FA] hover:bg-white/75 dark:hover:bg-white/10 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <Button size="sm" variant="outline" onClick={goToday}>
              Today
            </Button>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="Next month"
              className="min-h-[38px] min-w-[38px] rounded-xl glass-subtle flex items-center justify-center text-[#0E131B] dark:text-[#F4F6FA] hover:bg-white/75 dark:hover:bg-white/10 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 7-Column Weekday Headers */}
        <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold uppercase tracking-[0.06em] text-[#556070] dark:text-[#98A3B3]">
          {WEEKDAYS.map((d) => (
            <div key={d} className="py-1.5">
              {d}
            </div>
          ))}
        </div>

        {/* 6x7 Day Cells */}
        <div className="grid grid-cols-7 gap-1.5" role="grid" aria-label="Monthly financial calendar">
          {cells.map((cell) => {
            const isSelected = cell.dateStr === selectedCell?.dateStr;
            const hasActivity = cell.incomeTotal > 0 || cell.expenseTotal > 0 || cell.dueRecurring.length > 0;
            return (
              <button
                key={cell.dateStr}
                type="button"
                onClick={() => setSelectedDate(cell.dateStr)}
                aria-label={`${cell.dateStr}, income ${cell.incomeTotal}, expense ${cell.expenseTotal}`}
                className={`min-h-[54px] sm:min-h-[86px] p-1.5 sm:p-2 rounded-xl sm:rounded-2xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[var(--hb-accent)] bg-[var(--hb-accent-soft)] shadow-xs'
                    : cell.inCurrentMonth
                      ? 'glass-subtle border-transparent hover:border-black/15 dark:hover:border-white/20'
                      : 'opacity-40 border-transparent hover:opacity-70'
                }`}
              >
                <div className="flex items-center justify-between gap-1 w-full">
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      cell.isToday
                        ? 'text-[var(--hb-accent)] underline underline-offset-2'
                        : 'text-[#0E131B] dark:text-[#F4F6FA]'
                    }`}
                  >
                    {cell.dayNumber}
                  </span>
                  {cell.dueRecurring.length > 0 && (
                    <span
                      title={`${cell.dueRecurring.length} recurring due`}
                      className="hidden sm:inline text-[10px] font-mono text-[#D97706] dark:text-[#FBBF24]"
                    >
                      Due
                    </span>
                  )}
                </div>

                {hasActivity && (
                  <>
                    <div className="flex sm:hidden items-center gap-1 pt-1">
                      {cell.incomeTotal > 0 && (
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--hb-accent)]" />
                      )}
                      {cell.expenseTotal > 0 && (
                        <span className="h-1.5 w-1.5 rounded-full bg-[#C6382B] dark:bg-[#F87171]" />
                      )}
                      {cell.dueRecurring.length > 0 && (
                        <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
                      )}
                    </div>
                    <div className="hidden sm:block space-y-0.5 w-full overflow-hidden">
                      {cell.incomeTotal > 0 && (
                        <p className="font-mono text-[10px] leading-tight tabular-nums text-[var(--hb-accent)] truncate">
                          +{formatCurrency(cell.incomeTotal, currency)}
                        </p>
                      )}
                      {cell.expenseTotal > 0 && (
                        <p className="font-mono text-[10px] leading-tight tabular-nums text-[#C6382B] dark:text-[#FCA5A5] truncate">
                          -{formatCurrency(cell.expenseTotal, currency)}
                        </p>
                      )}
                    </div>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Right 4 Cols: Selected Day Inspector */}
      <section className="xl:col-span-4 rounded-[26px] glass-panel p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3 border-b glass-divider pb-4">
          <div>
            <p className="text-xs font-mono text-[#556070] dark:text-[#98A3B3]">
              Selected Date
            </p>
            <h4 className="font-display text-lg font-semibold text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
              {selectedCell ? formatDisplayDate(selectedCell.dateStr, dateFormat) : '—'}
            </h4>
          </div>
          {canRecord && selectedCell && (
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => onScanSlipForDate(selectedCell.dateStr)}
                icon={<Receipt className="h-3.5 w-3.5" />}
              >
                Scan
              </Button>
              <Button
                size="sm"
                onClick={() => onAddTransactionForDate(selectedCell.dateStr)}
                icon={<Plus className="h-3.5 w-3.5" />}
              >
                Log
              </Button>
            </div>
          )}
        </div>

        {selectedCell && (
          <>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-2xl glass-subtle p-3">
                <p className="text-[#556070] dark:text-[#98A3B3]">Day Income</p>
                <p className="font-mono text-base font-bold tabular-nums text-[var(--hb-accent)] mt-0.5">
                  +{formatCurrency(selectedCell.incomeTotal, currency)}
                </p>
              </div>
              <div className="rounded-2xl glass-subtle p-3">
                <p className="text-[#556070] dark:text-[#98A3B3]">Day Expenses</p>
                <p className="font-mono text-base font-bold tabular-nums text-[#C6382B] dark:text-[#FCA5A5] mt-0.5">
                  -{formatCurrency(selectedCell.expenseTotal, currency)}
                </p>
              </div>
            </div>

            {selectedCell.dueRecurring.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#D97706] flex items-center gap-1.5">
                  <Repeat className="h-3.5 w-3.5" /> Scheduled Recurring Due
                </p>
                <div className="space-y-2">
                  {selectedCell.dueRecurring.map((rec) => {
                    const ready = canLogRecurringForPeriod(rec);
                    return (
                      <div
                        key={rec.id}
                        className="rounded-2xl glass-subtle p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-[#0E131B] dark:text-[#F4F6FA] truncate">
                            {rec.title}
                          </p>
                          <p className="font-mono text-[#556070] dark:text-[#98A3B3]">
                            {formatCurrency(rec.amount, currency)} · {rec.frequency}
                          </p>
                        </div>
                        {canRecord && (
                          <Button
                            size="sm"
                            variant={ready ? 'primary' : 'secondary'}
                            disabled={!ready}
                            onClick={() => logRecurringOccurrence(rec.id)}
                          >
                            {ready ? 'Post' : 'Posted'}
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#556070] dark:text-[#98A3B3]">
                Day Ledger ({selectedCell.transactions.length})
              </p>
              {selectedCell.transactions.length === 0 ? (
                <p className="text-xs text-[#556070] dark:text-[#98A3B3] py-4">
                  No transactions recorded on this date. Use Log or Scan above to add one.
                </p>
              ) : (
                <div className="divide-y glass-divider">
                  {selectedCell.transactions.map((tx) => (
                    <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-[#0E131B] dark:text-[#F4F6FA] truncate">
                          {tx.title}
                        </p>
                        <p className="text-[#556070] dark:text-[#98A3B3]">
                          {tx.category} · {tx.paymentMethod}
                        </p>
                      </div>
                      <span
                        className={`font-mono font-semibold tabular-nums shrink-0 ${
                          tx.type === 'income'
                            ? 'text-[var(--hb-accent)]'
                            : 'text-[#0E131B] dark:text-[#F4F6FA]'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatCurrency(tx.amount, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
