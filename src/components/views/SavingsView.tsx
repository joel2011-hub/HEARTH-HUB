import React, { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Pencil, PiggyBank, Plus } from 'lucide-react';
import { useHomeBase } from '../../context/HomeBaseContext';
import type { SavingsGoal } from '../../types/homebase';
import { computeSavingsPercentage, formatCurrency, formatDisplayDate } from '../../utils/finance';
import { Button } from '../ui/Button';
import { AnimatedNumber, ProgressRing } from '../ui/GlassPrimitives';
import { Modal } from '../ui/Modal';

export const SavingsView: React.FC = () => {
  const { household, savingsGoals, can, saveSavingsGoal, recordSavingsMovement } = useHomeBase();
  const currency = household?.currency ?? 'NGN';
  const dateFormat = household?.dateFormat ?? 'DD/MM/YYYY';
  const canManage = can('manageSavings');

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('250000');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [targetDate, setTargetDate] = useState('2027-06-30');
  const [description, setDescription] = useState('');

  const [moveGoal, setMoveGoal] = useState<SavingsGoal | null>(null);
  const [moveType, setMoveType] = useState<'deposit' | 'withdrawal'>('deposit');
  const [moveAmount, setMoveAmount] = useState('');
  const [moveNote, setMoveNote] = useState('');
  const [moveError, setMoveError] = useState('');

  const openCreate = () => {
    setEditingGoal(null);
    setName('');
    setTargetAmount('250000');
    setCurrentAmount('0');
    setTargetDate('2027-06-30');
    setDescription('');
    setGoalModalOpen(true);
  };

  const openEdit = (g: SavingsGoal) => {
    setEditingGoal(g);
    setName(g.name);
    setTargetAmount(String(g.targetAmount));
    setCurrentAmount(String(g.currentAmount));
    setTargetDate(g.targetDate);
    setDescription(g.description || '');
    setGoalModalOpen(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(targetAmount);
    const current = Number(currentAmount);
    if (!name.trim() || !Number.isFinite(target) || target <= 0) return;
    await saveSavingsGoal({
      id: editingGoal?.id,
      name: name.trim(),
      targetAmount: target,
      currentAmount: Math.max(0, Number.isFinite(current) ? current : 0),
      targetDate,
      description: description.trim() || undefined,
    });
    setGoalModalOpen(false);
  };

  const handleMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveGoal) return;
    const amt = Number(moveAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setMoveError('Enter a valid amount greater than zero.');
      return;
    }
    if (moveType === 'withdrawal' && amt > moveGoal.currentAmount) {
      setMoveError(
        `Cannot withdraw more than the available ${formatCurrency(moveGoal.currentAmount, currency)} balance.`
      );
      return;
    }
    setMoveError('');
    await recordSavingsMovement(moveGoal.id, amt, moveType, moveNote.trim() || undefined);
    setMoveGoal(null);
    setMoveAmount('');
    setMoveNote('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#556070] dark:text-[#98A3B3]">
            Family Reserves & Kitchen Upgrades
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
            Savings Goals
          </h2>
        </div>
        {canManage && (
          <Button onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
            Create Goal
          </Button>
        )}
      </div>

      {savingsGoals.length === 0 ? (
        <div className="rounded-[26px] glass-panel p-12 text-center space-y-3">
          <PiggyBank className="h-8 w-8 mx-auto text-[#556070] dark:text-[#98A3B3]" />
          <p className="font-display text-lg font-semibold">No savings goals yet</p>
          <p className="text-sm text-[#556070] dark:text-[#98A3B3] max-w-md mx-auto">
            Create family targets for emergency household funds, new kitchen appliances, or annual home improvements.
          </p>
          {canManage && (
            <div className="pt-2">
              <Button onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
                Create First Goal
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {savingsGoals.map((goal) => {
            const pct = computeSavingsPercentage(goal);

            return (
              <article
                key={goal.id}
                className="rounded-[26px] glass-panel p-6 space-y-5 transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <ProgressRing
                      percentage={pct}
                      size={64}
                      strokeWidth={6}
                      label={`${pct}%`}
                    />
                    <div className="min-w-0">
                      <h3 className="font-display text-lg font-semibold text-[#0E131B] dark:text-[#F4F6FA] truncate">
                        {goal.name}
                      </h3>
                      <p className="text-xs text-[#556070] dark:text-[#98A3B3]">
                        Target {formatDisplayDate(goal.targetDate, dateFormat)}
                      </p>
                    </div>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => openEdit(goal)}
                      aria-label={`Edit ${goal.name}`}
                      className="p-2 rounded-full text-[#556070] dark:text-[#98A3B3] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {goal.description && (
                  <p className="text-xs text-[#556070] dark:text-[#98A3B3] leading-relaxed">{goal.description}</p>
                )}

                <div className="flex items-baseline justify-between py-3.5 border-y glass-divider">
                  <div>
                    <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Saved So Far</p>
                    <p className="font-mono text-xl font-bold tabular-nums text-[var(--hb-accent)]">
                      <AnimatedNumber value={goal.currentAmount} formatter={(v) => formatCurrency(v, currency)} />
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Target</p>
                    <p className="font-mono text-xl font-bold tabular-nums text-[#0E131B] dark:text-[#F4F6FA]">
                      {formatCurrency(goal.targetAmount, currency)}
                    </p>
                  </div>
                </div>

                {canManage && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={() => {
                        setMoveGoal(goal);
                        setMoveType('deposit');
                        setMoveAmount('');
                        setMoveError('');
                      }}
                      icon={<ArrowDownLeft className="h-3.5 w-3.5" />}
                    >
                      Add Contribution
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={goal.currentAmount <= 0}
                      onClick={() => {
                        setMoveGoal(goal);
                        setMoveType('withdrawal');
                        setMoveAmount('');
                        setMoveError('');
                      }}
                      icon={<ArrowUpRight className="h-3.5 w-3.5" />}
                    >
                      Record Withdrawal
                    </Button>
                  </div>
                )}

                {goal.contributions.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#556070] dark:text-[#98A3B3]">
                      Recent Activity
                    </p>
                    <div className="divide-y glass-divider text-xs">
                      {goal.contributions
                        .slice(-3)
                        .reverse()
                        .map((c) => (
                          <div key={c.id} className="py-2 flex items-center justify-between gap-2">
                            <span className="truncate">
                              {c.memberName} · {c.note || c.type}
                            </span>
                            <span
                              className={`font-mono font-semibold shrink-0 ${
                                c.type === 'deposit' ? 'text-[var(--hb-accent)]' : 'text-[#C6382B]'
                              }`}
                            >
                              {c.type === 'deposit' ? '+' : '-'}
                              {formatCurrency(c.amount, currency)}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Goal Modal */}
      <Modal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title={editingGoal ? `Edit ${editingGoal.name}` : 'Create Savings Goal'}
      >
        <form onSubmit={handleSaveGoal} className="space-y-4">
          <div className="space-y-3">
            <div>
              <label htmlFor="goal-name" className="block text-xs font-medium mb-1">
                Goal Name
              </label>
              <input
                id="goal-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Emergency Household Fund"
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="goal-target" className="block text-xs font-medium mb-1">
                  Target Amount ({currency})
                </label>
                <input
                  id="goal-target"
                  type="number"
                  min="1"
                  required
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="goal-date" className="block text-xs font-medium mb-1">
                  Target Date
                </label>
                <input
                  id="goal-date"
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
            </div>
            {!editingGoal && (
              <div>
                <label htmlFor="goal-init" className="block text-xs font-medium mb-1">
                  Initial Savings ({currency})
                </label>
                <input
                  id="goal-init"
                  type="number"
                  min="0"
                  value={currentAmount}
                  onChange={(e) => setCurrentAmount(e.target.value)}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
            )}
            <div>
              <label htmlFor="goal-desc" className="block text-xs font-medium mb-1">
                Description
              </label>
              <textarea
                id="goal-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setGoalModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Goal</Button>
          </div>
        </form>
      </Modal>

      {/* Contribution / Withdrawal Modal */}
      <Modal
        open={Boolean(moveGoal)}
        onClose={() => {
          setMoveGoal(null);
          setMoveError('');
        }}
        title={
          moveGoal
            ? `${moveType === 'deposit' ? 'Add Contribution to' : 'Withdraw from'} ${moveGoal.name}`
            : 'Savings Movement'
        }
      >
        <form onSubmit={handleMovement} className="space-y-4">
          {moveGoal && (
            <div className="rounded-2xl glass-subtle px-3.5 py-2.5 flex items-center justify-between text-xs">
              <span className="text-[#556070] dark:text-[#98A3B3]">Available Goal Balance</span>
              <span className="font-mono font-semibold tabular-nums text-[var(--hb-accent)]">
                {formatCurrency(moveGoal.currentAmount, currency)}
              </span>
            </div>
          )}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="move-amt" className="block text-xs font-medium">
                Amount ({currency})
              </label>
              {moveType === 'withdrawal' && moveGoal && moveGoal.currentAmount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMoveAmount(String(moveGoal.currentAmount));
                    setMoveError('');
                  }}
                  className="text-[11px] font-semibold text-[var(--hb-accent)] hover:underline cursor-pointer"
                >
                  Use Max ({formatCurrency(moveGoal.currentAmount, currency)})
                </button>
              )}
            </div>
            <input
              id="move-amt"
              type="number"
              min="1"
              max={moveType === 'withdrawal' && moveGoal ? moveGoal.currentAmount : undefined}
              required
              value={moveAmount}
              onChange={(e) => {
                setMoveAmount(e.target.value);
                setMoveError('');
              }}
              className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
            />
          </div>
          {moveError && (
            <p className="text-xs font-medium text-[#C6382B] dark:text-[#FCA5A5]">{moveError}</p>
          )}
          <div>
            <label htmlFor="move-note" className="block text-xs font-medium mb-1">
              Note (Optional)
            </label>
            <input
              id="move-note"
              type="text"
              value={moveNote}
              onChange={(e) => setMoveNote(e.target.value)}
              placeholder="e.g., Monthly deposit"
              className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setMoveGoal(null);
                setMoveError('');
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant={moveType === 'withdrawal' ? 'danger' : 'primary'}>
              {moveType === 'deposit' ? 'Confirm Deposit' : 'Confirm Withdrawal'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
