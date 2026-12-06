'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { AlertBanner } from '@/components/ui/alert';
import { PageHeader } from '@/components/ui/page-header';
import { FormSkeleton } from '@/components/ui/skeleton-loader';
import { DimensionalIcon } from '@/components/ui/dimensional-icon';
import { CheckCircle2, AlertCircle, Save } from 'lucide-react';

interface SsccConfig {
  gs1CompanyPrefix: string;
  extensionDigit: string;
  exists: boolean;
}

interface Setting {
  key: string;
  value: string | boolean;
}

export default function AdminSettingsPage() {
  const [ssccConfig, setSsccConfig] = useState<SsccConfig | null>(null);
  const [settings, setSettings] = useState<Setting[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingSSCC, setIsSavingSSCC] = useState(false);

  const [companyPrefix, setCompanyPrefix] = useState('');
  const [extensionDigit, setExtensionDigit] = useState('0');

  const [appName, setAppName] = useState('');
  const [defaultTimezone, setDefaultTimezone] = useState('');
  const [isSavingApp, setIsSavingApp] = useState(false);
  const [isSavingTz, setIsSavingTz] = useState(false);
  const [isSavingMaintenance, setIsSavingMaintenance] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [ssccRes, settingsRes] = await Promise.all([
        fetch('/api/protected/admin/settings/sscc'),
        fetch('/api/protected/admin/settings'),
      ]);

      if (ssccRes.ok) {
        const ssccData = await ssccRes.json();
        setSsccConfig(ssccData.exists === false ? null : ssccData);
        if (ssccData.gs1CompanyPrefix) setCompanyPrefix(ssccData.gs1CompanyPrefix);
        if (ssccData.extensionDigit) setExtensionDigit(ssccData.extensionDigit);
      }

      if (settingsRes.ok) {
        const sData = await settingsRes.json();
        const settingsArray = Array.isArray(sData) ? sData : [];
        setSettings(settingsArray);

        const appVal = settingsArray.find((s: Setting) => s.key === 'app_name')?.value;
        if (typeof appVal === 'string') setAppName(appVal);
        else setAppName('PharmaTrace Enterprise');

        const tzVal = settingsArray.find((s: Setting) => s.key === 'default_timezone')?.value;
        if (typeof tzVal === 'string') setDefaultTimezone(tzVal);
        else setDefaultTimezone('UTC');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const runFetch = async () => {
      await fetchData();
    };
    runFetch();
  }, [fetchData]);

  const handleSaveSSCC = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !window.confirm(
        'WARNING: Modifying the production SSCC configuration will alter all subsequent Logistics Unit identifiers. Do you wish to proceed?'
      )
    )
      return;

    setIsSavingSSCC(true);
    try {
      const res = await fetch('/api/protected/admin/settings/sscc', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyPrefix, extensionDigit }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || 'Failed to update SSCC Config');
      }
      alert('GS1 SSCC Configuration Updated Successfully.');
      fetchData();
    } catch (err: unknown) {
      if (err instanceof Error) {
        alert(err.message);
      } else {
        alert('An unknown error occurred');
      }
    } finally {
      setIsSavingSSCC(false);
    }
  };

  const handleSaveSetting = async (key: string, value: string | boolean) => {
    try {
      const res = await fetch('/api/protected/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || 'Failed to update setting');
      }
      alert(`Setting "${key}" updated successfully.`);
      await fetchData();
    } catch (err: unknown) {
      if (err instanceof Error) {
        alert(err.message);
      } else {
        alert('An unknown error occurred');
      }
    }
  };

  const handleSaveAppName = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingApp(true);
    try {
      await handleSaveSetting('app_name', appName);
    } finally {
      setIsSavingApp(false);
    }
  };

  const handleSaveTimezone = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingTz(true);
    try {
      await handleSaveSetting('default_timezone', defaultTimezone);
    } finally {
      setIsSavingTz(false);
    }
  };

  const isMaintenance = Boolean(settings.find((s) => s.key === 'maintenance_mode')?.value);
  const handleToggleMaintenance = async () => {
    setIsSavingMaintenance(true);
    try {
      await handleSaveSetting('maintenance_mode', !isMaintenance);
    } finally {
      setIsSavingMaintenance(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="SYSTEM GOVERNANCE"
          title="Loading Enterprise Settings..."
          description="Loading GS1 and platform settings..."
          icon="settings"
        />
        <FormSkeleton />
      </div>
    );
  }

  const trimmedPrefix = companyPrefix.trim();
  const trimmedExtension = extensionDigit.trim();
  const isValidSsccStructure = /^\d{7,10}$/.test(trimmedPrefix) && /^\d$/.test(trimmedExtension);
  const previewPrefix = trimmedPrefix || '0000000';
  const previewExtension = trimmedExtension || '0';
  const previewSerial = '000000001';
  const mockSSCC = `(00) ${previewExtension}${previewPrefix}${previewSerial.slice(0, Math.max(0, 16 - previewPrefix.length - previewExtension.length))}X`;

  return (
    <div className="space-y-4 lg:space-y-5 animate-in fade-in duration-300">
      <PageHeader
        eyebrow="GLOBAL SUPPLY CHAIN ARCHITECTURE"
        title="GS1 Logistics & System Configuration"
        description="Configure GS1 Company Prefix, SSCC-18 extension digit, and platform operational settings."
        icon="settings"
        iconVariant="gold"
      />

      <div className="space-y-4">
        {/* GS1 SSCC Configuration Card */}
        <Card className="overflow-hidden">
          <CardHeader className="bg-[var(--color-bg-secondary)] border-b border-[var(--color-border-subtle)] py-3 px-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <DimensionalIcon name="sscc" variant="royal" size="sm" />
                <div className="min-w-0">
                  <CardTitle className="text-sm text-[#001840]">
                    SSCC-18 Logistics Container Architecture
                  </CardTitle>
                </div>
              </div>
              <Badge variant="gold" className="self-start sm:self-auto">
                {ssccConfig?.exists ? 'GS1 Active' : 'GS1 Standard'}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="p-4 space-y-4">
            <AlertBanner variant="warning" title="Production Caution">
              Changing your GS1 Company Prefix or Extension Digit alters the mathematical basis of all future SSCC barcodes. Ensure your GS1 organization certificate confirms these assigned digits.
            </AlertBanner>

            <form id="sscc-form" onSubmit={handleSaveSSCC} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="companyPrefix" required>
                    GS1 Company Prefix
                  </Label>
                  <Input
                    id="companyPrefix"
                    required
                    placeholder="e.g. 8901234"
                    value={companyPrefix}
                    onChange={(e) => setCompanyPrefix(e.target.value)}
                    className="font-mono"
                  />
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    Assigned by your national GS1 Member Organization (7 to 10 numeric digits).
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="extensionDigit" required>
                    Extension Digit
                  </Label>
                  <Input
                    id="extensionDigit"
                    required
                    maxLength={1}
                    placeholder="0"
                    value={extensionDigit}
                    onChange={(e) => setExtensionDigit(e.target.value)}
                    className="font-mono"
                  />
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    Single digit (0-9) used to increase SSCC container capacity.
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[var(--color-bg-secondary)] border border-[var(--color-border)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
                <div className="space-y-0.5">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-text-muted)] block">
                    Synthesized SSCC-18 Syntax Preview
                  </span>
                  <span className="font-mono text-sm font-bold text-[#001840] tracking-wider">
                    {mockSSCC}
                  </span>
                </div>
                {isValidSsccStructure ? (
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--color-success)] font-bold">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Valid GS1 Structure</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--color-text-muted)] font-semibold">
                    <AlertCircle className="h-3.5 w-3.5" />
                    <span>Enter 7–10 digit prefix &amp; 0–9 extension</span>
                  </span>
                )}
              </div>
            </form>
          </CardContent>

          <CardFooter className="bg-[var(--color-bg-secondary)] border-t border-[var(--color-border-subtle)] py-3 px-4 flex justify-end">
            <Button type="submit" form="sscc-form" disabled={isSavingSSCC} variant="gold" size="sm">
              <Save className="h-3.5 w-3.5" />
              <span>{isSavingSSCC ? 'Applying Configuration...' : 'Commit GS1 Architecture'}</span>
            </Button>
          </CardFooter>
        </Card>

        {/* System Governance & Operational Controls */}
        <Card className="overflow-hidden">
          <CardHeader className="bg-[var(--color-bg-secondary)] border-b border-[var(--color-border-subtle)] py-3 px-4">
            <div className="flex items-center gap-2.5">
              <DimensionalIcon name="database" variant="navy" size="sm" />
              <div>
                <CardTitle className="text-sm text-[#001840]">
                  System Governance &amp; Operational Controls
                </CardTitle>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-4 divide-y divide-[var(--color-border-subtle)]">
            <div className="py-3 first:pt-0">
              <form
                onSubmit={handleSaveAppName}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <span className="text-xs font-bold text-[#001840] block">
                    Application Instance Name
                  </span>
                  <span className="text-[11px] text-[var(--color-text-muted)] block">
                    Displayed in header navigation, reports, and labels.
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                  <Input
                    value={appName}
                    onChange={(e) => setAppName(e.target.value)}
                    placeholder="PharmaTrace Enterprise"
                    className="sm:w-48 text-xs"
                  />
                  <Button type="submit" size="sm" variant="default" disabled={isSavingApp}>
                    {isSavingApp ? 'Saving...' : 'Update'}
                  </Button>
                </div>
              </form>
            </div>

            <div className="py-3">
              <form
                onSubmit={handleSaveTimezone}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <span className="text-xs font-bold text-[#001840] block">
                    Default System Timezone
                  </span>
                  <span className="text-[11px] text-[var(--color-text-muted)] block">
                    Timestamp timezone for audit logs and batch records.
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                  <Input
                    value={defaultTimezone}
                    onChange={(e) => setDefaultTimezone(e.target.value)}
                    placeholder="UTC"
                    className="sm:w-48 text-xs font-mono"
                  />
                  <Button type="submit" size="sm" variant="default" disabled={isSavingTz}>
                    {isSavingTz ? 'Saving...' : 'Update'}
                  </Button>
                </div>
              </form>
            </div>

            <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="space-y-0.5">
                <span className="text-xs font-bold text-[#001840] block">
                  Operational Maintenance Mode
                </span>
                <span className="text-[11px] text-[var(--color-text-muted)] block">
                  Temporarily restricts non-administrative operators during system maintenance.
                </span>
              </div>
              <button
                type="button"
                onClick={handleToggleMaintenance}
                disabled={isSavingMaintenance}
                className="cursor-pointer self-start sm:self-auto"
              >
                <Badge variant={isMaintenance ? 'destructive' : 'success'}>
                  {isMaintenance ? 'Maintenance Active' : 'Normal Operations'}
                </Badge>
              </button>
            </div>

            <div className="py-3 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="space-y-0.5">
                <span className="text-xs font-bold text-[#001840] block">
                  PostgreSQL Atomic Audit Trail
                </span>
                <span className="text-[11px] text-[var(--color-text-muted)] block">
                  Atomic RPC persistence enforces an immutable traceability ledger.
                </span>
              </div>
              <Badge variant="gold" className="self-start sm:self-auto">
                Enforced (RPC)
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
