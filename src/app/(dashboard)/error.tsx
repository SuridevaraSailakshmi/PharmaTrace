'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { AlertBanner } from '@/components/ui/alert';

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[Dashboard ErrorBoundary]', error);
  }, [error]);

  return (
    <div className="card-3d max-w-lg mx-auto my-8 p-5 space-y-4 bg-white">
      <AlertBanner variant="error" title="Unable to Load Workspace">
        An unexpected error interrupted this view. Retry loading the page or navigate back to the Dashboard.
      </AlertBanner>
      <div className="flex items-center justify-end gap-2">
        <Button asChild variant="outline" size="sm">
          <Link href="/dashboard">Dashboard</Link>
        </Button>
        <Button type="button" variant="gold" size="sm" onClick={() => reset()}>
          Retry
        </Button>
      </div>
    </div>
  );
}
