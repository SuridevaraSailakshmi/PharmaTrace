'use client';

import { useState, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { AlertBanner } from '@/components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table';
import { Search, ChevronLeft, ChevronRight, UserCheck, UserX, Shield, RefreshCw, Building2, Save, X } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { TableSkeleton } from '@/components/ui/skeleton-loader';
import { EmptyState } from '@/components/ui/empty-state';
import type { UnitRecord } from '@/types/master-data';

interface User {
  id: string;
  email: string;
  fullName: string | null;
  roleId: string;
  isActive: boolean;
  createdAt: string;
  defaultUnitId?: string | null;
  defaultUnitName?: string | null;
  canSwitchUnits?: boolean;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);

  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [editingUnitUser, setEditingUnitUser] = useState<User | null>(null);
  const [assignDefaultUnitId, setAssignDefaultUnitId] = useState<string>('');
  const [assignCanSwitch, setAssignCanSwitch] = useState<boolean>(false);
  const [assignAuthorizedIds, setAssignAuthorizedIds] = useState<string[]>([]);
  const [savingUnit, setSavingUnit] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    if (!editingUnitUser) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingUnit) {
        setEditingUnitUser(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingUnitUser, savingUnit]);

  useEffect(() => {
    const loadUnits = async () => {
      try {
        const res = await fetch('/api/protected/admin/master-data/catalog');
        if (res.ok) {
          const data = await res.json();
          if (data.migrationApplied && Array.isArray(data.units)) {
            setUnits(data.units.filter((u: UnitRecord) => u.isActive));
          }
        }
      } catch {
        // Master data migration may not be applied yet
      }
    };
    loadUnits();
  }, []);

  const openUnitAssignment = async (u: User) => {
    setModalError(null);
    setEditingUnitUser(u);
    setAssignDefaultUnitId(u.defaultUnitId || '');
    setAssignCanSwitch(Boolean(u.canSwitchUnits));
    setAssignAuthorizedIds(u.defaultUnitId ? [u.defaultUnitId] : []);
    try {
      const res = await fetch(`/api/protected/admin/users/${u.id}/unit`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.authorizedUnitIds)) {
          setAssignAuthorizedIds(data.authorizedUnitIds);
        }
      }
    } catch {
      // ignore
    }
  };

  const handleSaveUnitAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUnitUser) return;
    setModalError(null);
    setSavingUnit(true);
    try {
      const effectiveAuthorizedIds = assignCanSwitch
        ? Array.from(
            new Set([
              ...(assignDefaultUnitId ? [assignDefaultUnitId] : []),
              ...assignAuthorizedIds,
            ])
          )
        : assignDefaultUnitId
        ? [assignDefaultUnitId]
        : [];

      const res = await fetch(`/api/protected/admin/users/${editingUnitUser.id}/unit`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          defaultUnitId: assignDefaultUnitId || null,
          canSwitchUnits: assignCanSwitch,
          authorizedUnitIds: effectiveAuthorizedIds,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Failed to update unit assignment');
      }
      setEditingUnitUser(null);
      fetchUsers();
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Failed to save unit assignment');
    } finally {
      setSavingUnit(false);
    }
  };

  const fetchUsers = async (signal?: AbortSignal) => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        pageSize: '10',
      });
      if (search) params.append('search', search);
      if (activeFilter) params.append('isActive', activeFilter);

      const res = await fetch(`/api/protected/admin/users?${params.toString()}`, { signal });
      if (!res.ok) throw new Error('Failed to fetch users');
      const data = await res.json();

      setUsers(data.data || []);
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
      fetchUsers(controller.signal);
    }, 300);
    return () => {
      clearTimeout(delayDebounceFn);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, activeFilter, page]);

  const handleUpdateUser = async (id: string, newRoleId: string, isActive: boolean) => {
    if (!window.confirm('Are you sure you want to modify this user account clearance?')) return;

    try {
      const res = await fetch(`/api/protected/admin/users/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roleId: newRoleId, isActive }),
      });

      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || 'Failed to update user');
      }

      fetchUsers();
    } catch (err: unknown) {
      if (err instanceof Error) {
        alert(err.message);
      } else {
        alert('An unknown error occurred');
      }
    }
  };

  const adminCount = users.filter((u) => u.roleId === 'ADMIN').length;
  const activeCount = users.filter((u) => u.isActive).length;

  return (
    <div className="space-y-4 lg:space-y-5 animate-in fade-in duration-300">
      <PageHeader
        eyebrow="SECURITY & ACCESS CONTROL"
        title="User Clearance & Personnel"
        description="Manage operator directory accounts, roles, unit assignments, and access status."
        icon="users"
        iconVariant="navy"
      >
        <Button variant="outline" size="sm" onClick={() => fetchUsers()}>
          <RefreshCw className={isLoading ? 'h-3 w-3 animate-spin' : 'h-3 w-3'} />
          <span>Refresh</span>
        </Button>
      </PageHeader>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <StatCard
          title="Total Registered"
          value={total}
          subtitle="All directory accounts"
          icon="users"
          iconVariant="navy"
        />

        <StatCard
          title="Active Clearances"
          value={activeCount}
          subtitle="Enabled on current page"
          icon="shield"
          iconVariant="emerald"
        />

        <StatCard
          title="Administrators"
          value={adminCount}
          subtitle="Admin role on current page"
          icon="settings"
          iconVariant="gold"
        />
      </div>

      <Card className="p-3.5 bg-white">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--color-text-light)] pointer-events-none" />
            <Input
              placeholder="Search by operator email or full name..."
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
              aria-label="Filter by account status"
              value={activeFilter}
              onChange={(e) => {
                setActiveFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Account Statuses</option>
              <option value="true">Active Only</option>
              <option value="false">Inactive / Suspended</option>
            </Select>
          </div>
        </div>
      </Card>

      {error && (
        <AlertBanner variant="error" title="Directory Query Error">
          {error}
        </AlertBanner>
      )}

      {isLoading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : users.length === 0 ? (
        <EmptyState
          icon="users"
          title="No Personnel Found"
          description={
            search || activeFilter
              ? 'No accounts matched the active search filter criteria.'
              : 'No user accounts have been registered in the database.'
          }
          action={
            (search || activeFilter) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setActiveFilter('');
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
                <TableHead>Operator Identity</TableHead>
                <TableHead>Assigned Role</TableHead>
                <TableHead>Assigned Unit</TableHead>
                <TableHead>Clearance Status</TableHead>
                <TableHead>Registered</TableHead>
                <TableHead className="text-right">Access Controls</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="font-bold text-xs text-[#001840]">
                        {u.fullName || 'Unnamed User'}
                      </span>
                      <span className="text-[11px] font-mono text-[var(--color-text-muted)]">
                        {u.email}
                      </span>
                    </div>
                  </TableCell>

                  <TableCell>
                    <Badge variant={u.roleId === 'ADMIN' ? 'gold' : 'secondary'}>
                      <Shield className="h-2.5 w-2.5" />
                      <span>{u.roleId}</span>
                    </Badge>
                  </TableCell>

                  <TableCell>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[11px] font-semibold text-[#001840]">
                        {u.defaultUnitName || 'Unassigned'}
                      </span>
                      {u.canSwitchUnits && (
                        <span className="text-[10px] font-mono text-[var(--color-success)]">
                          Multi-unit switch enabled
                        </span>
                      )}
                    </div>
                  </TableCell>

                  <TableCell>
                    {u.isActive ? (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--color-success)] whitespace-nowrap">
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-success)]" />
                        Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--color-error)] whitespace-nowrap">
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-error)]" />
                        Suspended
                      </span>
                    )}
                  </TableCell>

                  <TableCell className="text-[11px] text-[var(--color-text-muted)] whitespace-nowrap">
                    {new Date(u.createdAt).toLocaleDateString()}
                  </TableCell>

                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {units.length > 0 && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => openUnitAssignment(u)}
                        >
                          <Building2 className="h-3 w-3 text-[var(--color-accent-accessible)]" />
                          <span>Unit</span>
                        </Button>
                      )}

                      <Select
                        aria-label={`Change role for ${u.email}`}
                        className="h-7 w-auto min-w-[84px] text-[11px] px-2"
                        value={u.roleId}
                        onChange={(e) => handleUpdateUser(u.id, e.target.value, u.isActive)}
                      >
                        <option value="WORKER">Worker</option>
                        <option value="ADMIN">Admin</option>
                      </Select>

                      <Button
                        variant={u.isActive ? 'outline' : 'default'}
                        size="sm"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => handleUpdateUser(u.id, u.roleId, !u.isActive)}
                      >
                        {u.isActive ? (
                          <span className="text-[var(--color-error)] flex items-center gap-1">
                            <UserX className="h-3 w-3" />
                            <span>Revoke</span>
                          </span>
                        ) : (
                          <span className="text-white flex items-center gap-1">
                            <UserCheck className="h-3 w-3" />
                            <span>Authorize</span>
                          </span>
                        )}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {/* Responsive Pagination */}
          <div className="px-4 py-3 border-t border-[var(--color-border-subtle)] bg-[var(--color-bg-secondary)] flex flex-col sm:flex-row justify-between items-center gap-2.5">
            <span className="text-[11px] font-medium text-[var(--color-text-muted)]">
              Showing <span className="font-bold text-[#001840]">{users.length}</span> of{' '}
              <span className="font-bold text-[#001840]">{total}</span> personnel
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
              <span className="text-[11px] font-bold text-[#001840] px-2 tabular-nums">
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

      {/* Accessible Centered Unit Assignment Modal */}
      {editingUnitUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#001840]/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unit-assign-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingUnit) {
              setEditingUnitUser(null);
            }
          }}
        >
          <Card className="w-full max-w-lg bg-white overflow-hidden shadow-2xl">
            <div className="px-4 py-3 bg-[var(--color-bg-secondary)] border-b border-[var(--color-border)] flex items-center justify-between gap-3">
              <div>
                <h3 id="unit-assign-title" className="text-xs font-bold text-[#001840]">
                  Assign Unit Access — {editingUnitUser.fullName || editingUnitUser.email}
                </h3>
                <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                  Configure the operator&apos;s default manufacturing unit and authorized switch permissions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUnitUser(null)}
                className="p-1 rounded-md text-[var(--color-text-muted)] hover:text-[#001840] hover:bg-white transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <form onSubmit={handleSaveUnitAssignment} className="p-4 space-y-4">
              {modalError && (
                <AlertBanner variant="error" title="Update Failed">
                  {modalError}
                </AlertBanner>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
                <div className="space-y-1">
                  <Label htmlFor="assign_default_unit">Default Assigned Unit</Label>
                  <Select
                    id="assign_default_unit"
                    value={assignDefaultUnitId}
                    onChange={(e) => {
                      const nextDefault = e.target.value;
                      setAssignDefaultUnitId(nextDefault);
                      if (nextDefault) {
                        setAssignAuthorizedIds((prev) => Array.from(new Set([...prev, nextDefault])));
                      }
                    }}
                  >
                    <option value="">No default unit</option>
                    {units.map((unit) => (
                      <option key={unit.id} value={unit.id}>
                        {unit.unitName} ({unit.unitCode})
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="flex items-center h-9">
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#001840] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={assignCanSwitch}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setAssignCanSwitch(checked);
                        if (checked && assignDefaultUnitId) {
                          setAssignAuthorizedIds((prev) => Array.from(new Set([...prev, assignDefaultUnitId])));
                        }
                      }}
                      className="rounded border-[var(--color-border-control)]"
                    />
                    <span>Allow operator to switch between authorized units</span>
                  </label>
                </div>
              </div>

              {assignCanSwitch && (
                <div className="space-y-1.5 pt-2 border-t border-[var(--color-border-subtle)]">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="block">Authorized Units for Switching</Label>
                    <span className="text-[11px] font-semibold text-[var(--color-text-muted)]">
                      {Array.from(
                        new Set([
                          ...(assignDefaultUnitId ? [assignDefaultUnitId] : []),
                          ...assignAuthorizedIds,
                        ])
                      ).length}{' '}
                      selected
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {units.map((unit) => {
                      const checked =
                        assignAuthorizedIds.includes(unit.id) || assignDefaultUnitId === unit.id;
                      return (
                        <label
                          key={unit.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[11px] font-medium text-[#001840] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={assignDefaultUnitId === unit.id}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setAssignAuthorizedIds((prev) => Array.from(new Set([...prev, unit.id])));
                              } else {
                                setAssignAuthorizedIds((prev) => prev.filter((id) => id !== unit.id));
                              }
                            }}
                          />
                          <span>{unit.unitName}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border-subtle)]">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditingUnitUser(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="gold" size="sm" disabled={savingUnit}>
                  <Save className="h-3 w-3" />
                  <span>{savingUnit ? 'Saving...' : 'Save Unit Assignment'}</span>
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
