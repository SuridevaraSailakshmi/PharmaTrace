'use client';

import * as React from 'react';
import { ShieldCheck } from 'lucide-react';

interface AuthSplitShellProps {
  brandSubtitle?: string;
  brandEyebrow?: string;
  brandTitle: React.ReactNode;
  brandDescription: string;
  brandHighlights?: React.ReactNode;
  formEyebrow?: string;
  formTitle: string;
  formDescription?: string;
  children: React.ReactNode;
}

export function AuthSplitShell({
  brandSubtitle = 'GS1 Traceability Platform',
  brandEyebrow,
  brandTitle,
  brandDescription,
  brandHighlights,
  formEyebrow,
  formTitle,
  formDescription,
  children,
}: AuthSplitShellProps) {
  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[var(--color-bg-secondary)] text-[#001840]">
      {/* Left Branding Panel */}
      <section
        aria-label="PharmaTrace Branding"
        className="hidden md:flex md:w-[44%] lg:w-[46%] flex-col justify-between p-8 lg:p-12 bg-[#001840] text-white surface-navy-3d border-y-0 border-l-0 rounded-none"
      >
        <div className="flex items-center gap-2.5 relative z-10">
          <div className="w-8 h-8 rounded-lg bg-[#102A71] border border-[#D9C59A]/60 flex items-center justify-center shrink-0">
            <ShieldCheck className="h-4 w-4 text-[#D9C59A]" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-sm font-extrabold tracking-wider text-white uppercase leading-tight">
              PHARMATRACE
            </span>
            <span className="text-[9px] font-bold tracking-[0.16em] text-[#D9C59A] uppercase leading-tight mt-0.5">
              {brandSubtitle}
            </span>
          </div>
        </div>

        <div className="max-w-sm relative z-10 space-y-4 my-auto py-6">
          {brandEyebrow && (
            <div className="eyebrow-kicker eyebrow-kicker-dark">
              <span className="eyebrow-rule" />
              <span>{brandEyebrow}</span>
            </div>
          )}

          <h2 className="text-2xl lg:text-[1.875rem] font-extrabold tracking-tight text-white leading-[1.15]">
            {brandTitle}
          </h2>

          <p className="text-slate-200 text-xs leading-relaxed">
            {brandDescription}
          </p>

          {brandHighlights && (
            <div className="pt-3 border-t border-white/15">
              {brandHighlights}
            </div>
          )}
        </div>

        <div className="relative z-10 text-[11px] text-slate-300 font-medium">
          Pharmaceutical Batch, Container &amp; GS1 Serialization Control
        </div>
      </section>

      {/* Right Authentication Form Surface */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8 lg:p-12 bg-[var(--color-bg-secondary)]">
        <div className="w-full max-w-[360px] space-y-4">
          <div className="md:hidden flex items-center gap-2.5 pb-1">
            <div className="w-8 h-8 rounded-lg bg-[#001840] border border-[#B8975A] flex items-center justify-center shrink-0">
              <ShieldCheck className="h-4 w-4 text-[#D9C59A]" />
            </div>
            <div>
              <span className="text-sm font-extrabold text-[#001840] uppercase tracking-wider block leading-tight">
                PHARMATRACE
              </span>
              <span className="text-[9px] font-bold tracking-[0.14em] text-[var(--color-accent-accessible)] uppercase block mt-0.5">
                {brandSubtitle}
              </span>
            </div>
          </div>

          <div className="space-y-1">
            {formEyebrow && (
              <div className="eyebrow-kicker">
                <span className="eyebrow-rule" />
                <span>{formEyebrow}</span>
              </div>
            )}
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#001840] tracking-tight leading-tight">
              {formTitle}
            </h1>
            {formDescription && (
              <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
                {formDescription}
              </p>
            )}
          </div>

          <div className="card-3d p-5 sm:p-6 bg-white">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
