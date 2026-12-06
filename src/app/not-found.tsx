import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[var(--color-bg-secondary)] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <EmptyState
          icon="search"
          title="Page Not Found"
          description="The requested PharmaTrace route could not be found."
          action={
            <Button asChild variant="gold" size="default">
              <Link href="/dashboard">Return to Dashboard</Link>
            </Button>
          }
        />
      </div>
    </div>
  );
}
