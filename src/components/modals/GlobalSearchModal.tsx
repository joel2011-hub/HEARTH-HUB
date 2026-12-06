import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Camera,
  CheckCircle2,
  CreditCard,
  LayoutDashboard,
  Package,
  PiggyBank,
  Receipt,
  Search,
  ShoppingBag,
  Store,
  Users,
  Wallet,
} from 'lucide-react';
import { useHomeBase } from '../../context/HomeBaseContext';
import type { NavSection } from '../../types/homebase';
import { formatCurrency } from '../../utils/finance';
import { SegmentedControl } from '../ui/GlassPrimitives';
import { Modal } from '../ui/Modal';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

interface SearchHit {
  id: string;
  section: NavSection;
  sectionLabel: string;
  title: string;
  meta: string;
  icon: React.ReactNode;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({ open, onClose }) => {
  const {
    inventory,
    catalogProducts,
    shoppingList,
    transactions,
    receipts,
    budgets,
    savingsGoals,
    activityLogs,
    household,
    isStaff,
    setActiveView,
  } = useHomeBase();
  const [queryText, setQueryText] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'catalogue' | 'inventory' | 'shopping' | 'finance' | 'activity'>('all');

  useEffect(() => {
    if (open) setQueryText('');
  }, [open]);

  const currency = household?.currency ?? 'NGN';

  const results = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const hits: SearchHit[] = [];

    if (filterType === 'all' || filterType === 'catalogue') {
      for (const prod of catalogProducts) {
        if (!prod.isActive) continue;
        const hay = `${prod.name} ${prod.brand || ''} ${prod.category} ${(prod.alternativeNames || []).join(' ')}`.toLowerCase();
        if (!q || hay.includes(q)) {
          hits.push({
            id: `cat-${prod.id}`,
            section: 'catalogue',
            sectionLabel: 'Market & Supermarket',
            title: prod.name,
            meta: `${prod.availablePlaces.join(' / ')} · ${prod.category}`,
            icon: <Store className="h-4 w-4 text-[var(--hb-accent)]" />,
          });
        }
      }
    }

    if (filterType === 'all' || filterType === 'inventory') {
      for (const item of inventory) {
        if (!q || item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q)) {
          hits.push({
            id: `inv-${item.id}`,
            section: 'inventory',
            sectionLabel: 'Kitchen Inventory',
            title: item.name,
            meta: `${item.category} · ${item.quantity} ${item.unit}`,
            icon: <Package className="h-4 w-4 text-[var(--hb-accent)]" />,
          });
        }
      }
    }

    if (filterType === 'all' || filterType === 'shopping') {
      for (const item of shoppingList) {
        if (!q || item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q)) {
          hits.push({
            id: `shop-${item.id}`,
            section: 'shopping',
            sectionLabel: 'Shopping List',
            title: item.name,
            meta: `${item.status} · ${item.requiredQuantity} ${item.unit}`,
            icon: <ShoppingBag className="h-4 w-4 text-[#D97706]" />,
          });
        }
      }
    }

    if (!isStaff && (filterType === 'all' || filterType === 'finance')) {
      for (const rec of receipts) {
        const itemsTxt = rec.items.map((i) => i.productName).join(' ').toLowerCase();
        if (
          !q ||
          rec.merchant.toLowerCase().includes(q) ||
          (rec.receiptNumber || '').toLowerCase().includes(q) ||
          itemsTxt.includes(q)
        ) {
          hits.push({
            id: `rec-${rec.id}`,
            section: 'transactions',
            sectionLabel: 'Receipts',
            title: `${rec.merchant} (${rec.items.length} items)`,
            meta: `${rec.shoppingPlace || rec.documentKind} · ${formatCurrency(rec.totalAmount, currency)} · ${rec.receiptDate}`,
            icon: <Receipt className="h-4 w-4 text-[var(--hb-accent)]" />,
          });
        }
      }
      for (const tx of transactions) {
        if (!q || tx.title.toLowerCase().includes(q) || tx.category.toLowerCase().includes(q)) {
          hits.push({
            id: `tx-${tx.id}`,
            section: 'transactions',
            sectionLabel: 'Transactions',
            title: tx.title,
            meta: `${tx.type} · ${formatCurrency(tx.amount, currency)} · ${tx.category}`,
            icon: <CreditCard className="h-4 w-4 text-[var(--hb-accent)]" />,
          });
        }
      }
      for (const b of budgets) {
        if (!q || b.name.toLowerCase().includes(q) || b.category.toLowerCase().includes(q)) {
          hits.push({
            id: `bud-${b.id}`,
            section: 'budget',
            sectionLabel: 'Budget',
            title: b.name,
            meta: `${b.category} · ${formatCurrency(b.amount, currency)}`,
            icon: <Wallet className="h-4 w-4 text-[var(--hb-accent)]" />,
          });
        }
      }
      for (const g of savingsGoals) {
        if (!q || g.name.toLowerCase().includes(q)) {
          hits.push({
            id: `goal-${g.id}`,
            section: 'savings',
            sectionLabel: 'Savings Goals',
            title: g.name,
            meta: `${formatCurrency(g.currentAmount, currency)} / ${formatCurrency(g.targetAmount, currency)}`,
            icon: <PiggyBank className="h-4 w-4 text-[var(--hb-accent)]" />,
          });
        }
      }
    }

    if (filterType === 'all' || filterType === 'activity') {
      for (const log of activityLogs) {
        if (!q || log.summary.toLowerCase().includes(q) || log.actorName.toLowerCase().includes(q)) {
          hits.push({
            id: `act-${log.id}`,
            section: isStaff ? 'overview' : 'family',
            sectionLabel: 'Activity',
            title: log.summary,
            meta: `${log.actorName} · ${log.action}`,
            icon: <Users className="h-4 w-4 text-[#556070] dark:text-[#98A3B3]" />,
          });
        }
      }
    }

    return hits.slice(0, 14);
  }, [
    queryText,
    filterType,
    catalogProducts,
    inventory,
    shoppingList,
    transactions,
    receipts,
    budgets,
    savingsGoals,
    activityLogs,
    currency,
    isStaff,
  ]);

  const quickActions: Array<{ label: string; view: NavSection; icon: React.ReactNode }> = [
    { label: 'Overview', view: 'overview', icon: <LayoutDashboard className="h-3.5 w-3.5" /> },
    { label: 'Catalogue', view: 'catalogue', icon: <Store className="h-3.5 w-3.5" /> },
    { label: 'Photo Scanner', view: 'scanner', icon: <Camera className="h-3.5 w-3.5" /> },
    { label: 'Shopping List', view: 'shopping', icon: <CheckCircle2 className="h-3.5 w-3.5" /> },
    { label: 'Notifications', view: 'notifications', icon: <Bell className="h-3.5 w-3.5" /> },
  ];

  const filterOptions = [
    { id: 'all' as const, label: 'All' },
    { id: 'catalogue' as const, label: 'Catalogue' },
    { id: 'inventory' as const, label: 'Pantry' },
    { id: 'shopping' as const, label: 'Shopping' },
    ...(!isStaff ? [{ id: 'finance' as const, label: 'Finances & Receipts' }] : []),
    { id: 'activity' as const, label: 'Activity' },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Search HomeBase"
      subtitle="Spotlight command across kitchen supplies, shopping items, transactions, and activity."
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="h-4 w-4 text-[#556070] dark:text-[#98A3B3] absolute left-4 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search rice, cooking oil, groceries budget, EKEDC..."
            autoFocus
            aria-label="Global search query"
            className="w-full pl-11 pr-4 py-3 rounded-2xl glass-input text-sm"
          />
        </div>

        <SegmentedControl
          layoutId="global-search-filter"
          options={filterOptions}
          value={filterType}
          onChange={setFilterType}
        />

        <div className="divide-y glass-divider max-h-80 overflow-y-auto">
          {results.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#556070] dark:text-[#98A3B3]">
              No matching records found for “{queryText}”.
            </p>
          ) : (
            results.map((hit) => (
              <button
                key={hit.id}
                type="button"
                onClick={() => {
                  setActiveView(hit.section);
                  onClose();
                }}
                className="w-full py-3 px-2.5 flex items-center justify-between gap-3 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.05] rounded-2xl transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-9 w-9 rounded-xl glass-subtle flex items-center justify-center shrink-0">
                    {hit.icon}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0E131B] dark:text-[#F4F6FA] truncate">
                      {hit.title}
                    </p>
                    <p className="text-xs text-[#556070] dark:text-[#98A3B3] truncate">
                      {hit.sectionLabel} · {hit.meta}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[#556070] dark:text-[#98A3B3] shrink-0" />
              </button>
            ))
          )}
        </div>

        <div className="pt-3 border-t glass-divider flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#556070] dark:text-[#98A3B3] mr-1">Jump to:</span>
          {quickActions.map((qa) => (
            <button
              key={qa.view}
              type="button"
              onClick={() => {
                setActiveView(qa.view);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium glass-subtle text-[#0E131B] dark:text-[#F4F6FA] hover:bg-white/80 dark:hover:bg-white/10 cursor-pointer transition-colors"
            >
              {qa.icon}
              {qa.label}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
};
