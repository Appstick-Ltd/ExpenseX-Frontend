'use client';
import { useParams } from 'next/navigation';
import { FinanceMainTab } from '../views/FinanceMainTab';

export default function AdminFinanceSubtab() {
  const params = useParams();
  const subtab = (params?.subtab as string) || 'dashboard';
  return <FinanceMainTab subTab={subtab} />;
}
