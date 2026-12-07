'use client';
import React from 'react';
import CategoriesView from '../categories';
import { FinanceDashboardView } from './FinanceDashboardView';
import { FinanceAccountsView } from './FinanceAccountsView';
import { FinanceIncomeView } from './FinanceIncomeView';
import { FinanceExpensesView } from './FinanceExpensesView';
import { FinanceTransactionsView } from './FinanceTransactionsView';

export interface FinanceMainTabProps {
  subTab?: string;
  onSubTabChange?: (tab: string) => void;
}

export const FinanceMainTab: React.FC<FinanceMainTabProps> = ({ subTab, onSubTabChange }) => {
  const t = (subTab || 'dashboard').toLowerCase().replace(/^\/+/, '');
  if (t === 'accounts') return <FinanceAccountsView onSubTabChange={onSubTabChange} />;
  if (t === 'income') return <FinanceIncomeView onSubTabChange={onSubTabChange} />;
  if (t === 'income-categories') return <CategoriesView kind="income" onSubTabChange={onSubTabChange} />;
  if (t === 'expenses') return <FinanceExpensesView onSubTabChange={onSubTabChange} />;
  if (t === 'expense-categories') return <CategoriesView kind="expense" onSubTabChange={onSubTabChange} />;
  if (t === 'transactions') return <FinanceTransactionsView onSubTabChange={onSubTabChange} />;
  return <FinanceDashboardView onSubTabChange={onSubTabChange} />;
};
