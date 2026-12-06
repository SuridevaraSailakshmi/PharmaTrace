'use client';

import { useState, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { AlertBanner } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/status-badge';
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table';
import { Search, ChevronLeft, ChevronRight, Eye, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/ui/page-header';
import { TableSkeleton } from '@/components/ui/skeleton-loader';
import { EmptyState } from '@/components/ui/empty-state';

interface HistoryRecordSummary {
  id: string;
  productReferenceCode: string;
  sscc: string;
  productName: string | null;
  batchNo: string | null;
  status: string;
  createdAt: string;
  createdByName?: string;
}

export default function HistoryPage() {
  const [records, setRecords] = useState<HistoryRecordSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchHistory = async (signal?: AbortSignal) => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        pageSize: '10',
      });
      if (search) params.append('search', search);
      if (statusFilter) params.append('status', statusFilter);

      const res = await fetch(`/api/protected/history?${params.toString()}`, { signal });
      if (!res.ok) throw new Error('Failed to fetch history');
      const data = await res.json();

      setRecords(data.data || []);
      setTotal(data.total || 0);
      setHasNext(data.hasNext || false);
      setHasPrevious(data.hasPrevious || false);
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('An unknown error occurred');
      }
    } finally {
      if (!signal?.aborted) setIsLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    const delayDebounceFn = setTimeout(() => {
      fetchHistory(controller.signal);
    }, 300);

    return () => {
      clearTimeout(delayDebounceFn);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, statusFilter, page]);

  return (
    <div className="space-y-4 lg:space-y-5 animate-in fade-in duration-300">
      <PageHeader
        eyebrow="AUDIT TRAIL & COMPLIANCE LEDGER"
        title="Traceability Record History"
        description="Search and inspect serialized PRC records, SSCC-18 logistics units, and verification status."
        icon="history"
        iconVariant="navy"
      >
        <Button variant="outline" size="sm" onClick={() => fetchHistory()}>
          <RefreshCw className={isLoading ? 'h-3 w-3 animate-spin' : 'h-3 w-3'} />
          <span>Refresh</span>
        </Button>
      </PageHeader>

      {/* Filter and Search Bar */}
      <Card className="p-3.5 bg-white">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--color-text-light)] pointer-events-none" />
            <Input
              placeholder="Search by PRC, SSCC, Batch Number, or Product Name..."
              className="pl-9"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="w-full sm:w-48 shrink-0">
            <Select
              aria-label="Filter by verification status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Verification Statuses</option>
              <option value="GENERATED">Generated (Active)</option>
              <option value="VOID">Voided</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="ARCHIVED">Archived</option>
            </Select>
          </div>
        </div>
      </Card>

      {error && (
        <AlertBanner variant="error" title="Ledger Query Error">
          {error}
        </AlertBanner>
      )}

      {isLoading ? (
        <TableSkeleton rows={8} cols={7} />
      ) : records.length === 0 ? (
        <EmptyState
          icon="search"
          title="No Matching Records Found"
          description={
            search || statusFilter
              ? 'No traceability records matched your search filters. Try adjusting your query or resetting status filters.'
              : 'No pharmaceutical traceability records have been created yet.'
          }
          action={
            (search || statusFilter) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('');
                  setPage(1);
                }}
              >
                Clear Filters
              </Button>
            )
          }
        />
      ) : (
        <div className="card-3d overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[156px]">PRC</TableHead>
                <TableHead className="w-[168px]">SSCC</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Batch / Lot</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {records.map((r) => (
                <TableRow key={r.id} className="group">
                  <TableCell>
                    <span className="font-mono text-[11px] font-bold text-[#001840] bg-[var(--color-bg-secondary)] px-2 py-0.5 rounded border border-[var(--color-border)] whitespace-nowrap">
                      {r.productReferenceCode}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="font-mono text-[11px] font-semibold text-[var(--color-accent-accessible)] whitespace-nowrap">
                      {r.sscc || '—'}
                    </span>
                  </TableCell>
                  <TableCell className="font-semibold text-xs text-[#001840] min-w-[150px]">
                    {r.productName || '—'}
                  </TableCell>
                  <TableCell className="font-mono text-[11px] text-[var(--color-text-secondary)] whitespace-nowrap">
                    {r.batchNo || '—'}
                  </TableCell>
                  <TableCell className="text-[11px] text-[var(--color-text-muted)] whitespace-nowrap">
                    {new Date(r.createdAt).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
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

          {/* Standardized Pagination Toolbar */}
          <div className="px-4 py-3 border-t border-[var(--color-border-subtle)] bg-[var(--color-bg-secondary)] flex flex-col sm:flex-row justify-between items-center gap-2.5">
            <span className="text-[11px] font-medium text-[var(--color-text-muted)]">
              Showing <span className="font-bold text-[#001840]">{records.length}</span> of{' '}
              <span className="font-bold text-[#001840]">{total}</span> total entries
            </span>

            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                disabled={!hasPrevious}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3 w-3" />
                <span>Previous</span>
              </Button>
              <span className="text-[11px] font-bold px-2.5 text-[#001840] tabular-nums">
                Page {page}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={!hasNext}
                onClick={() => setPage((p) => p + 1)}
              >
                <span>Next</span>
                <ChevronRight className="h-3 w-3" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
