/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { WelcomeOnboarding } from './components/auth/WelcomeOnboarding';
import { AppShell } from './components/layout/AppShell';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { BudgetView } from './components/views/BudgetView';
import { CatalogueView } from './components/views/CatalogueView';
import { FamilyView } from './components/views/FamilyView';
import { InventoryView } from './components/views/InventoryView';
import { NotificationsView } from './components/views/NotificationsView';
import { OverviewView } from './components/views/OverviewView';
import { ReportsView } from './components/views/ReportsView';
import { SavingsView } from './components/views/SavingsView';
import { ScannerView } from './components/views/ScannerView';
import { SettingsView } from './components/views/SettingsView';
import { ShoppingListView } from './components/views/ShoppingListView';
import { TransactionsView } from './components/views/TransactionsView';
import { HomeBaseProvider, useHomeBase } from './context/HomeBaseContext';

const ToastViewport: React.FC = () => {
  const { toasts, dismissToast } = useHomeBase();

  return (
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
              className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};

const HomeBaseRouter: React.FC = () => {
  const { mode, activeView, isStaff } = useHomeBase();

  if (mode !== 'app') {
    return (
      <>
        <WelcomeOnboarding />
        <ToastViewport />
      </>
    );
  }

  const renderView = () => {
    if (isStaff) {
      switch (activeView) {
        case 'catalogue':
          return <CatalogueView />;
        case 'scanner':
          return <ScannerView />;
        case 'shopping':
          return <ShoppingListView />;
        case 'notifications':
          return <NotificationsView />;
        case 'overview':
        default:
          return <OverviewView />;
      }
    }

    switch (activeView) {
      case 'catalogue':
        return <CatalogueView />;
      case 'inventory':
        return <InventoryView />;
      case 'scanner':
        return <ScannerView />;
      case 'shopping':
        return <ShoppingListView />;
      case 'budget':
        return <BudgetView />;
      case 'transactions':
        return <TransactionsView />;
      case 'reports':
        return <ReportsView />;
      case 'savings':
        return <SavingsView />;
      case 'notifications':
        return <NotificationsView />;
      case 'family':
        return <FamilyView />;
      case 'settings':
        return <SettingsView />;
      case 'overview':
      default:
        return <OverviewView />;
    }
  };

  return (
    <>
      <AppShell>{renderView()}</AppShell>
      <ToastViewport />
    </>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <HomeBaseProvider>
        <HomeBaseRouter />
      </HomeBaseProvider>
    </ErrorBoundary>
  );
}
