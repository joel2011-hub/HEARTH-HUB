import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCheck,
  Clock,
  Package,
  PiggyBank,
  ShoppingBag,
  SlidersHorizontal,
  Wallet,
} from 'lucide-react';
import { useHomeBase } from '../../context/HomeBaseContext';
import type { HouseholdNotification, NavSection } from '../../types/homebase';
import { formatDisplayDate } from '../../utils/finance';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/GlassPrimitives';

type FilterTab = 'all' | 'unread' | 'kitchen' | 'finance';

interface NotifPreferences {
  lowStock: boolean;
  expiry: boolean;
  shopping: boolean;
  budgetAlerts: boolean;
  recurringReminders: boolean;
}

const PREFS_KEY = 'homebase_notif_prefs_v1';

const DEFAULT_PREFS: NotifPreferences = {
  lowStock: true,
  expiry: true,
  shopping: true,
  budgetAlerts: true,
  recurringReminders: true,
};

const VIEW_LABELS: Record<NavSection, string> = {
  overview: 'Overview',
  catalogue: 'Market & Supermarket',
  inventory: 'Kitchen Inventory',
  scanner: 'Photo Scanner',
  shopping: 'Shopping List',
  budget: 'Household Budget',
  transactions: 'Transactions',
  reports: 'Financial Reports',
  savings: 'Savings Goals',
  notifications: 'Notifications',
  family: 'Family Management',
  settings: 'Settings',
};

export const NotificationsView: React.FC = () => {
  const {
    notifications,
    currentMember,
    household,
    isStaff,
    markNotificationRead,
    setActiveView,
    pushToast,
  } = useHomeBase();

  const [filter, setFilter] = useState<FilterTab>('all');
  const [showPrefs, setShowPrefs] = useState(false);
  const [prefs, setPrefs] = useState<NotifPreferences>(() => {
    try {
      const saved = localStorage.getItem(PREFS_KEY);
      return saved ? { ...DEFAULT_PREFS, ...JSON.parse(saved) } : DEFAULT_PREFS;
    } catch {
      return DEFAULT_PREFS;
    }
  });

  const updatePref = (key: keyof NotifPreferences) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    pushToast('Notification preference updated.', 'info');
  };

  const uid = currentMember?.uid || '';

  const matchesPreferences = (n: HouseholdNotification): boolean => {
    if (n.type === 'low_stock') return prefs.lowStock;
    if (n.type === 'expiry') return prefs.expiry;
    if (n.type === 'missing') return prefs.shopping;
    if (n.type === 'budget') return prefs.budgetAlerts;
    if (n.type === 'recurring') return prefs.recurringReminders;
    return true;
  };

  const resetPrefs = () => {
    setPrefs(DEFAULT_PREFS);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(DEFAULT_PREFS));
    } catch {
      // ignore
    }
    pushToast('All alert preferences restored.', 'info');
  };

  const prefEnabledNotifications = useMemo(
    () => notifications.filter((n) => matchesPreferences(n)),
    [notifications, prefs]
  );

  const hiddenByPrefsCount = notifications.length - prefEnabledNotifications.length;

  const filteredNotifications = useMemo(() => {
    return prefEnabledNotifications
      .filter((n) => {
        if (filter === 'unread') return !n.readBy.includes(uid);
        if (filter === 'kitchen') {
          return ['low_stock', 'missing', 'expiry', 'activity'].includes(n.type);
        }
        if (filter === 'finance') {
          if (isStaff) return false;
          return ['budget', 'recurring', 'savings'].includes(n.type);
        }
        return true;
      })
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [prefEnabledNotifications, filter, uid, isStaff]);

  const unreadList = useMemo(
    () => prefEnabledNotifications.filter((n) => !n.readBy.includes(uid)),
    [prefEnabledNotifications, uid]
  );

  const handleMarkAllRead = async () => {
    for (const n of unreadList) {
      await markNotificationRead(n.id);
    }
    pushToast('All visible alerts marked as read.', 'success');
  };

  const canJumpToView = (view?: NavSection): view is NavSection => {
    if (!view) return false;
    if (isStaff) {
      return ['overview', 'scanner', 'shopping', 'notifications'].includes(view);
    }
    return true;
  };

  const renderIcon = (type: HouseholdNotification['type']) => {
    switch (type) {
      case 'low_stock':
        return <Package className="h-4 w-4 text-[#B45309] dark:text-[#FCD34D]" />;
      case 'missing':
        return <ShoppingBag className="h-4 w-4 text-[#C6382B] dark:text-[#FCA5A5]" />;
      case 'expiry':
        return <Clock className="h-4 w-4 text-[#B45309] dark:text-[#FCD34D]" />;
      case 'budget':
      case 'recurring':
        return <Wallet className="h-4 w-4 text-[var(--hb-accent)]" />;
      case 'savings':
        return <PiggyBank className="h-4 w-4 text-[var(--hb-accent)]" />;
      default:
        return <Bell className="h-4 w-4 text-[#556070] dark:text-[#98A3B3]" />;
    }
  };

  const filterOptions: Array<{ id: FilterTab; label: string }> = [
    { id: 'all', label: 'All Alerts' },
    { id: 'unread', label: `Unread (${unreadList.length})` },
    { id: 'kitchen', label: 'Kitchen & Restock' },
    ...(!isStaff ? [{ id: 'finance' as const, label: 'Budget & Savings' }] : []),
  ];

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#556070] dark:text-[#98A3B3]">
            Alert Center
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
            Household Notifications
          </h2>
          <p className="text-sm text-[#556070] dark:text-[#98A3B3] mt-1">
            {isStaff
              ? 'Kitchen restock reminders, missing item updates, and shift alerts.'
              : 'Kitchen stock alerts, expiry reminders, budget thresholds, and family milestones.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowPrefs((prev) => !prev)}
            icon={<SlidersHorizontal className="h-3.5 w-3.5" />}
          >
            {showPrefs ? 'Hide Preferences' : 'Alert Preferences'}
          </Button>
          {unreadList.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={handleMarkAllRead}
              icon={<CheckCheck className="h-3.5 w-3.5" />}
            >
              Mark All Read ({unreadList.length})
            </Button>
          )}
        </div>
      </div>

      {/* Collapsible Notification Preferences */}
      {showPrefs && (
        <section className="rounded-[26px] glass-panel p-5 space-y-4">
          <div>
            <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
              Alert Delivery Preferences
            </h3>
            <p className="text-xs text-[#556070] dark:text-[#98A3B3]">
              Choose which notifications appear prominently in your feed.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              {
                key: 'lowStock' as const,
                label: 'Low-Stock Alerts',
                desc: 'Notify when pantry staples drop below minimum level.',
                staffAllowed: true,
              },
              {
                key: 'expiry' as const,
                label: 'Expiry Warnings',
                desc: 'Remind before perishable kitchen supplies expire.',
                staffAllowed: true,
              },
              {
                key: 'shopping' as const,
                label: 'Shopping Updates',
                desc: 'Updates when missing items are confirmed from scans.',
                staffAllowed: true,
              },
              {
                key: 'budgetAlerts' as const,
                label: 'Budget Thresholds',
                desc: 'Warn at 50%, 75%, 90%, and 100% category utilization.',
                staffAllowed: false,
              },
              {
                key: 'recurringReminders' as const,
                label: 'Recurring Bills',
                desc: 'Upcoming utility, rent, and scheduled expense alerts.',
                staffAllowed: false,
              },
            ]
              .filter((p) => (isStaff ? p.staffAllowed : true))
              .map((item) => (
                <label
                  key={item.key}
                  className="flex items-start gap-3 rounded-2xl glass-subtle p-3.5 cursor-pointer hover:bg-white/70 dark:hover:bg-white/[0.07] transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={prefs[item.key]}
                    onChange={() => updatePref(item.key)}
                    className="mt-0.5 h-4 w-4 rounded accent-[var(--hb-accent)]"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0E131B] dark:text-[#F4F6FA]">{item.label}</p>
                    <p className="text-xs text-[#556070] dark:text-[#98A3B3] mt-0.5">{item.desc}</p>
                  </div>
                </label>
              ))}
          </div>
        </section>
      )}

      {/* Filter Segmented Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          layoutId="notif-filter"
          value={filter}
          onChange={setFilter}
          options={filterOptions}
        />
        {hiddenByPrefsCount > 0 && (
          <div className="rounded-2xl glass-subtle px-3.5 py-2 text-xs flex items-center gap-3 text-[#556070] dark:text-[#98A3B3]">
            <span>{hiddenByPrefsCount} alert(s) muted by your preferences</span>
            <button
              type="button"
              onClick={resetPrefs}
              className="font-semibold text-[var(--hb-accent)] hover:underline cursor-pointer"
            >
              Show All
            </button>
          </div>
        )}
      </div>

      {/* Notification Feed */}
      {filteredNotifications.length === 0 ? (
        <div className="rounded-[26px] glass-panel p-10 text-center">
          <div className="mx-auto h-12 w-12 rounded-2xl glass-subtle flex items-center justify-center text-[#556070] dark:text-[#98A3B3] mb-3">
            <Bell className="h-5 w-5" />
          </div>
          <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
            You are all caught up
          </h3>
          <p className="text-sm text-[#556070] dark:text-[#98A3B3] mt-1">
            No notifications match this filter right now.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredNotifications.map((n) => {
            const isRead = n.readBy.includes(uid);
            const jumpView = canJumpToView(n.actionView) ? n.actionView : undefined;
            return (
              <article
                key={n.id}
                className={`rounded-[24px] p-4 sm:p-5 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isRead ? 'glass-subtle opacity-85' : 'glass-panel ring-1 ring-[var(--hb-accent)]/30'
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`h-10 w-10 rounded-2xl shrink-0 flex items-center justify-center ${
                      n.type === 'missing'
                        ? 'bg-red-500/12'
                        : n.type === 'low_stock' || n.type === 'expiry'
                          ? 'bg-amber-500/12'
                          : 'bg-emerald-500/12'
                    }`}
                  >
                    {renderIcon(n.type)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-sm sm:text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
                        {n.title}
                      </h3>
                      {!isRead && (
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--hb-accent)]">
                          Unread
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-[#556070] dark:text-[#98A3B3] mt-1">{n.message}</p>
                    <p className="text-xs font-mono text-[#556070] dark:text-[#98A3B3] mt-1.5">
                      {formatDisplayDate(n.createdAt, household?.dateFormat)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  {!isRead && (
                    <Button variant="ghost" size="sm" onClick={() => markNotificationRead(n.id)}>
                      Mark Read
                    </Button>
                  )}
                  {jumpView && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        if (!isRead) await markNotificationRead(n.id);
                        setActiveView(jumpView);
                      }}
                      icon={<ArrowRight className="h-3.5 w-3.5" />}
                    >
                      Open {VIEW_LABELS[jumpView]}
                    </Button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {isStaff && (
        <div className="rounded-2xl glass-subtle p-4 flex items-center gap-3 text-xs text-[#556070] dark:text-[#98A3B3]">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#B45309]" />
          <span>
            Financial alerts, budgets, and spending summaries are restricted to Family Admins and Members.
          </span>
        </div>
      )}
    </div>
  );
};
