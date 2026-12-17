'use client';

import { AlertTriangle, RotateCcw } from 'lucide-react';
import { useEffect } from 'react';
import { Button, ButtonLink, Card } from '@/components/ui';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('GramSetu route error:', error);
  }, [error]);

  return (
    <main id="main-content" className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-12 sm:px-6">
      <Card padding="lg" className="flex flex-col gap-4">
        <div className="flex h-11 w-11 items-center justify-center rounded-md bg-danger-soft text-danger">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="type-24 text-ink">Something went wrong</h1>
        <p className="type-14 text-muted">
          We encountered a temporary error loading this page. You can retry safely or return home.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <Button
            variant="primary"
            onClick={() => reset()}
            leftIcon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
          >
            Try Again
          </Button>
          <ButtonLink href="/" variant="secondary">
            Back Home
          </ButtonLink>
        </div>
      </Card>
    </main>
  );
}
