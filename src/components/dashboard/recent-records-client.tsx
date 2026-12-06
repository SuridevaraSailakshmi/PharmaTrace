'use client';

import { useEffect, useRef, useState } from 'react';
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table';
import { StatusBadge } from '@/components/ui/status-badge';
import { AlertBanner } from '@/components/ui/alert';
import { Eye, QrCode } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { TableSkeleton } from '@/components/ui/skeleton-loader';
import { EmptyState } from '@/components/ui/empty-state';

interface HistoryRecordSummary {
  id: string;
  productReferenceCode: string;
  sscc?: string;
  productName: string | null;
  batchNo: string | null;
  status: string;
  createdAt?: string;
}

export function RecentRecordsClient({
  onDataLoaded,
}: {
  onDataLoaded?: (total: number, records: HistoryRecordSummary[]) => void;
}) {
  const [records, setRecords] = useState<HistoryRecordSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const onDataLoadedRef = useRef(onDataLoaded);

  useEffect(() => {
    onDataLoadedRef.current = onDataLoaded;
  }, [onDataLoaded]);

  useEffect(() => {
    let ignore = false;
    fetch('/api/protected/history?pageSize=6')
      .then(async (res) => {
        if (!res.ok) {
          throw new Error('Failed to load recent traceability records');
        }
        return res.json();
      })
      .then((data) => {
        if (ignore) return;
        const loadedRecords = Array.isArray(data?.data) ? data.data : [];
        setRecords(loadedRecords);
        setError(null);
        if (onDataLoadedRef.current) {
          onDataLoadedRef.current(data.total ?? loadedRecords.length, loadedRecords);
        }
      })
      .catch((err: unknown) => {
        if (ignore) return;
        setError(err instanceof Error ? err.message : 'Unable to load recent records');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, []);

  if (loading) {
    return <TableSkeleton rows={4} cols={5} />;
  }

  if (error) {
    return (
      <AlertBanner variant="error" title="Recent Activity Unavailable">
        {error}
      </AlertBanner>
    );
  }

  if (records.length === 0) {
    return (
      <EmptyState
        icon="history"
        title="No Traceability Records Found"
        description="Generated QR and SSCC records will appear here."
        action={
          <Button asChild variant="gold" size="sm">
            <Link href="/worker/qr">
              <QrCode className="h-4 w-4" />
              <span>Generate First Code</span>
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="card-3d overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[180px]">PRC</TableHead>
            <TableHead>Product</TableHead>
            <TableHead>Batch / Lot</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {records.map((r) => (
            <TableRow key={r.id}>
              <TableCell>
                <span className="font-mono text-[11px] font-bold text-[#001840] bg-[var(--color-bg-secondary)] px-2 py-0.5 rounded border border-[var(--color-border)] whitespace-nowrap">
                  {r.productReferenceCode}
                </span>
              </TableCell>
              <TableCell>
                <div className="text-xs font-semibold text-[#001840]">
                  {r.productName || '—'}
                </div>
                {r.sscc && (
                  <div className="text-[10.5px] font-mono text-[var(--color-text-muted)] mt-0.5">
                    SSCC: {r.sscc}
                  </div>
                )}
              </TableCell>
              <TableCell>
                <span className="text-[11px] font-mono font-medium text-[var(--color-text-secondary)]">
                  {r.batchNo || '—'}
                </span>
              </TableCell>
              <TableCell>
                <StatusBadge status={r.status} />
              </TableCell>
              <TableCell className="text-right">
                <Button variant="outline" size="sm" asChild className="h-7 px-2.5 text-[11px]">
                  <Link href={`/history/${r.id}`}>
                    <Eye className="h-3 w-3 text-[var(--color-accent-accessible)]" />
                    <span>Inspect</span>
                  </Link>
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
