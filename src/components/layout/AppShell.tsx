import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Camera,
  ChevronRight,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PiggyBank,
  Search,
  Settings,
  ShoppingBag,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useHomeBase } from '../../context/HomeBaseContext';
import type { NavSection } from '../../types/homebase';
import { GlobalSearchModal } from '../modals/GlobalSearchModal';
import { Button } from '../ui/Button';

interface NavItem {
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
  staffAllowed: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: <LayoutDashboard className="h-4 w-4" />, staffAllowed: true },
  { id: 'inventory', label: 'Kitchen Inventory', shortLabel: 'Pantry', icon: <Package className="h-4 w-4" />, staffAllowed: false },
  { id: 'scanner', label: 'AI Scanner', shortLabel: 'Scanner', icon: <Camera className="h-4 w-4" />, staffAllowed: true },
  { id: 'shopping', label: 'Shopping List', shortLabel: 'Shopping', icon: <ShoppingBag className="h-4 w-4" />, staffAllowed: true },
  { id: 'budget', label: 'Household Budget', shortLabel: 'Budget', icon: <Wallet className="h-4 w-4" />, staffAllowed: false },
  { id: 'transactions', label: 'Transactions', shortLabel: 'Ledger', icon: <CreditCard className="h-4 w-4" />, staffAllowed: false },
  { id: 'reports', label: 'Financial Reports', shortLabel: 'Reports', icon: <BarChart3 className="h-4 w-4" />, staffAllowed: false },
  { id: 'savings', label: 'Savings Goals', shortLabel: 'Savings', icon: <PiggyBank className="h-4 w-4" />, staffAllowed: false },
  { id: 'notifications', label: 'Notifications', shortLabel: 'Alerts', icon: <Bell className="h-4 w-4" />, staffAllowed: true },
  { id: 'family', label: 'Family Management', shortLabel: 'Family', icon: <Users className="h-4 w-4" />, staffAllowed: false },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: <Settings className="h-4 w-4" />, staffAllowed: false },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    household,
    currentMember,
    members,
    notifications,
    activeView,
    setActiveView,
    isStaff,
    isCloudMode,
    switchPreviewMember,
    signInWithGoogle,
    signOutUser,
    toasts,
    dismissToast,
    lowStockPromptItem,
    dismissLowStockPrompt,
    addShoppingItem,
  } = useHomeBase();

  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleNavItems = NAV_ITEMS.filter((item) => (!isStaff ? true : item.staffAllowed));
  const currentNav = visibleNavItems.find((n) => n.id === activeView) || visibleNavItems[0];

  const unreadCount = currentMember
    ? notifications.filter((n) => !n.readBy.includes(currentMember.uid)).length
    : 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeView]);

  const mobileTabs: NavSection[] = isStaff
    ? ['overview', 'scanner', 'shopping', 'notifications']
    : ['overview', 'inventory', 'scanner', 'budget'];

  return (
    <div
      data-accent={household?.accentColor || 'moss'}
      className="min-h-screen liquid-canvas text-[#0E131B] dark:text-[#F4F6FA] flex"
    >
      {/* Floating Liquid Glass Sidebar Rail (Desktop) */}
      <aside className="hidden lg:flex lg:w-[264px] lg:flex-col lg:fixed lg:inset-y-0 lg:p-3.5 z-30">
        <div className="flex-1 flex flex-col rounded-[28px] glass-dock overflow-hidden">
          <div className="px-5 pt-5 pb-4 border-b glass-divider">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-xl font-bold tracking-tight text-[#0E131B] dark:text-[#F4F6FA] whitespace-nowrap">
                HomeBase
              </span>
              <span className="text-[11px] font-mono text-[#556070] dark:text-[#98A3B3] whitespace-nowrap">
                {household?.currency || 'NGN'}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#556070] dark:text-[#98A3B3] truncate">
              {household?.name || 'Household Workspace'}
            </p>
          </div>

          <nav className="flex-1 overflow-y-auto px-2.5 py-3.5 space-y-0.5" aria-label="Main navigation">
            {visibleNavItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`relative w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl text-sm font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                    active
                      ? 'text-white'
                      : 'text-[#4B5565] hover:text-[#0E131B] hover:bg-black/[0.04] dark:text-[#9FAAC0] dark:hover:text-[#F4F6FA] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-glass-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-2xl bg-[var(--hb-accent)] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_6px_18px_-6px_var(--hb-accent)]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                    <span className="shrink-0" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === 'notifications' && unreadCount > 0 && (
                    <span
                      className={`relative z-10 font-mono text-[11px] px-1.5 py-0.5 rounded-lg ${
                        active
                          ? 'bg-white/25 text-white'
                          : 'bg-black/[0.06] text-[#0E131B] dark:bg-white/10 dark:text-[#F4F6FA]'
                      }`}
                    >
                      {unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t glass-divider space-y-3">
            {!isCloudMode && members.length > 1 && (
              <div>
                <label
                  htmlFor="preview-role-select"
                  className="block text-[11px] font-medium text-[#556070] dark:text-[#98A3B3] mb-1.5"
                >
                  Preview Role Switcher
                </label>
                <select
                  id="preview-role-select"
                  value={currentMember?.uid || ''}
                  onChange={(e) => switchPreviewMember(e.target.value)}
                  className="w-full rounded-xl glass-input px-2.5 py-2 text-xs text-[#0E131B] dark:text-[#F4F6FA]"
                >
                  {members.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.displayName} ({m.role})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-8 w-8 rounded-full bg-[var(--hb-accent-soft)] text-[var(--hb-accent)] font-display font-semibold text-xs flex items-center justify-center shrink-0">
                  {(currentMember?.displayName || 'U').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0E131B] dark:text-[#F4F6FA] truncate">
                    {currentMember?.displayName || 'User'}
                  </p>
                  <p className="text-[11px] text-[#556070] dark:text-[#98A3B3] capitalize">
                    {currentMember?.role === 'staff' ? 'Household Staff' : currentMember?.role || 'Member'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={signOutUser}
                aria-label="Sign out"
                title="Sign out"
                className="min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center glass-subtle text-[#556070] hover:text-[#0E131B] dark:text-[#98A3B3] dark:hover:text-[#F4F6FA] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Spatial Viewport */}
      <div className="flex-1 lg:pl-[264px] flex flex-col min-w-0">
        {/* Floating Liquid Glass Top Header */}
        <header className="sticky top-0 z-20 px-3 sm:px-6 lg:px-8 pt-2.5 lg:pt-3.5">
          <div className="max-w-[1360px] mx-auto h-[52px] lg:h-[60px] rounded-2xl glass-dock px-3.5 lg:px-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#0E131B] dark:text-[#F4F6FA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="sm:hidden font-display text-base font-bold tracking-tight whitespace-nowrap">
                  HomeBase
                </span>
                <h1 className="hidden sm:block font-display text-base lg:text-lg font-semibold tracking-tight text-[#0E131B] dark:text-[#F4F6FA] truncate">
                  {currentNav.label}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Open global search"
                className="min-h-[38px] px-3 rounded-xl glass-subtle text-xs text-[#556070] dark:text-[#98A3B3] hover:text-[#0E131B] dark:hover:text-[#F4F6FA] flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Search className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Search</span>
                <kbd className="hidden md:inline font-mono text-[10px] opacity-70">⌘K</kbd>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('notifications')}
                aria-label="View notifications"
                className="relative min-h-[38px] min-w-[38px] rounded-xl glass-subtle flex items-center justify-center text-[#0E131B] dark:text-[#F4F6FA] hover:bg-white/80 dark:hover:bg-white/10 cursor-pointer transition-colors"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#C6382B] text-white font-mono text-[10px] flex items-center justify-center shadow-xs">
                    {unreadCount}
                  </span>
                )}
              </button>

              <Button
                size="sm"
                onClick={() => setActiveView('scanner')}
                icon={<Camera className="h-3.5 w-3.5" />}
              >
                <span className="hidden sm:inline">Scan Kitchen</span>
                <span className="sm:hidden">Scan</span>
              </Button>
            </div>
          </div>
        </header>

        {/* Preview Workspace Banner */}
        {!isCloudMode && (
          <div className="px-3 sm:px-6 lg:px-8 pt-2.5">
            <div className="max-w-[1360px] mx-auto rounded-2xl glass-subtle px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#4B5565] dark:text-[#A5B0C0]">
                Interactive Preview Workspace · Changes save locally in your browser
              </span>
              <button
                type="button"
                onClick={signInWithGoogle}
                className="font-semibold text-[var(--hb-accent)] hover:underline whitespace-nowrap cursor-pointer"
              >
                Sign in with Google for Cloud Sync
              </button>
            </div>
          </div>
        )}

        {/* Low Stock -> Shopping List Suggestion Banner */}
        <AnimatePresence>
          {lowStockPromptItem && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="px-3 sm:px-6 lg:px-8 pt-3"
            >
              <div className="max-w-[1360px] mx-auto rounded-2xl glass-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm text-[#9A5B13] dark:text-[#FCD34D]">
                  <span className="font-semibold">{lowStockPromptItem.name}</span> reached{' '}
                  <span className="font-mono">{lowStockPromptItem.quantity} {lowStockPromptItem.unit}</span>. Add to your shopping list?
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    onClick={async () => {
                      await addShoppingItem({
                        name: lowStockPromptItem.name,
                        category: lowStockPromptItem.category,
                        requiredQuantity: Math.max(1, lowStockPromptItem.minStockLevel),
                        unit: lowStockPromptItem.unit,
                        estimatedPrice: lowStockPromptItem.purchasePrice || 2500,
                        priority: lowStockPromptItem.quantity === 0 ? 'urgent' : 'high',
                        source: 'inventory',
                        inventoryItemId: lowStockPromptItem.id,
                        notes: 'Triggered by low-stock threshold',
                      });
                      dismissLowStockPrompt();
                    }}
                  >
                    Add to Shopping List
                  </Button>
                  <Button size="sm" variant="ghost" onClick={dismissLowStockPrompt}>
                    Dismiss
                  </Button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Page Viewport */}
        <main className="flex-1 px-3 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 max-w-[1360px] w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 8, scale: 0.995 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.995 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Floating Liquid Glass Bottom Dock (compact <= 56px) */}
      <div className="lg:hidden fixed bottom-2.5 left-3 right-3 z-30 pointer-events-none">
        <nav
          aria-label="Mobile quick navigation"
          className="pointer-events-auto h-[54px] rounded-[22px] glass-dock grid grid-cols-4 items-center px-1.5"
        >
          {mobileTabs.map((tabId) => {
            const item = visibleNavItems.find((i) => i.id === tabId);
            if (!item) return null;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-2xl transition-colors cursor-pointer ${
                  active ? 'text-[var(--hb-accent)] font-semibold' : 'text-[#556070] dark:text-[#98A3B3]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-glass-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                    className="absolute inset-1 rounded-xl bg-[var(--hb-accent-soft)]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{item.icon}</span>
                <span className="relative z-10 text-[10px] leading-none truncate max-w-[72px]">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Mobile Navigation Glass Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="relative z-10 w-[285px] max-w-[85vw] m-2.5 rounded-[28px] glass-dock flex flex-col overflow-hidden"
            >
              <div className="px-5 py-4 border-b glass-divider flex items-center justify-between">
                <div>
                  <p className="font-display text-lg font-bold">HomeBase</p>
                  <p className="text-xs text-[#556070] dark:text-[#98A3B3] truncate">{household?.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="min-h-[40px] min-w-[40px] rounded-full glass-subtle flex items-center justify-center"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-1">
                {visibleNavItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full min-h-[44px] px-3.5 rounded-2xl flex items-center justify-between text-sm font-medium ${
                      activeView === item.id
                        ? 'bg-[var(--hb-accent)] text-white'
                        : 'text-[#4B5565] dark:text-[#A5B0C0]'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      {item.icon}
                      {item.label}
                    </span>
                    <ChevronRight className="h-4 w-4 opacity-50" />
                  </button>
                ))}
              </div>
              <div className="p-4 border-t glass-divider space-y-3">
                {!isCloudMode && members.length > 1 && (
                  <select
                    aria-label="Preview role switcher"
                    value={currentMember?.uid || ''}
                    onChange={(e) => switchPreviewMember(e.target.value)}
                    className="w-full rounded-xl glass-input px-3 py-2 text-xs"
                  >
                    {members.map((m) => (
                      <option key={m.uid} value={m.uid}>
                        {m.displayName} ({m.role})
                      </option>
                    ))}
                  </select>
                )}
                <Button variant="outline" className="w-full" onClick={signOutUser} icon={<LogOut className="h-4 w-4" />}>
                  Sign Out
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Frosted Glass Toast Stack */}
      <div className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-50 space-y-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              className={`pointer-events-auto rounded-2xl px-4 py-3 glass-dock text-xs font-medium flex items-center justify-between gap-3 ${
                t.tone === 'error'
                  ? 'text-[#B83A2D] dark:text-[#FCA5A5]'
                  : t.tone === 'warning'
                    ? 'text-[#9A5B13] dark:text-[#FCD34D]'
                    : 'text-[#0E131B] dark:text-[#F4F6FA]'
              }`}
            >
              <span>{t.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
                className="opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
};
