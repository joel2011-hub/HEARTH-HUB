/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { WelcomeOnboarding } from './components/auth/WelcomeOnboarding';
import { AppShell } from './components/layout/AppShell';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { BudgetView } from './components/views/BudgetView';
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

const HomeBaseRouter: React.FC = () => {
  const { mode, activeView, isStaff } = useHomeBase();

  if (mode !== 'app') {
    return <WelcomeOnboarding />;
  }

  const renderView = () => {
    if (isStaff) {
      switch (activeView) {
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

  return <AppShell>{renderView()}</AppShell>;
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
