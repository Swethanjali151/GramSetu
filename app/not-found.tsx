import { FileQuestion } from 'lucide-react';
import { ButtonLink, Card } from '@/components/ui';

export default function NotFound() {
  return (
    <main id="main-content" className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-12 sm:px-6">
      <Card padding="lg" className="flex flex-col gap-4">
        <div className="flex h-11 w-11 items-center justify-center rounded-md bg-subtle text-muted">
          <FileQuestion className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="type-24 text-ink">Page Not Found</h1>
        <p className="type-14 text-muted">
          The page or complaint route you requested could not be found.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <ButtonLink href="/" variant="primary">
            Back Home
          </ButtonLink>
          <ButtonLink href="/track" variant="secondary">
            Track Complaint
          </ButtonLink>
        </div>
      </Card>
    </main>
  );
}
