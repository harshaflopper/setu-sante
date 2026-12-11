'use client';
import { LangProvider } from '@/lib/i18n';
import { ToastProvider } from './ui/Toast';
import { LivePillProvider } from './ui/kit';

export function Providers({ children }) {
  return (
    <LangProvider>
      <ToastProvider>
        <LivePillProvider>{children}</LivePillProvider>
      </ToastProvider>
    </LangProvider>
  );
}
