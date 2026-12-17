'use client';

import { LogOut, User } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Badge, Button, buttonClasses } from '@/components/ui';
import type { UserRole } from '@/lib/auth/token';

interface AccountNavStatusProps {
  user: {
    fullName: string;
    role: UserRole;
  } | null;
}

export function AccountNavStatus({ user }: AccountNavStatusProps) {
  const t = useTranslations('auth');
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch('/api/auth/session', { method: 'DELETE' });
      router.push('/');
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Link href="/login" className={buttonClasses('secondary', 'sm')}>
          {t('navLogin')}
        </Link>
        <Link href="/signup" className={buttonClasses('primary', 'sm')}>
          {t('navSignup')}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      <div
        title={user.fullName}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-line bg-subtle px-2.5 py-1 text-sm font-medium text-ink"
      >
        <User className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
        <span className="hidden max-w-[90px] truncate 2xl:inline">{user.fullName}</span>
        <Badge tone="brand">{user.role}</Badge>
      </div>
      <Button
        variant="ghost"
        size="sm"
        aria-label={t('navLogout')}
        title={t('navLogout')}
        loading={loggingOut}
        onClick={() => void handleLogout()}
        leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
      >
        <span className="hidden 2xl:inline">{t('navLogout')}</span>
      </Button>
    </div>
  );
}
