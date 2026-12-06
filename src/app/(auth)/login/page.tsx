'use client';

import { Suspense, useActionState, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { login } from './actions';
import Link from 'next/link';
import { useFormStatus } from 'react-dom';
import { Eye, EyeOff, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AlertBanner } from '@/components/ui/alert';
import { AuthSplitShell } from '@/components/layout/AuthSplitShell';

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      disabled={pending}
      variant="gold"
      size="lg"
      className="w-full text-xs uppercase tracking-wider font-bold"
    >
      {pending ? (
        <span className="flex items-center gap-2">
          <span className="h-4 w-4 rounded-full border-2 border-[#001840] border-t-transparent animate-spin" />
          Signing In...
        </span>
      ) : (
        <>
          <span>Sign In</span>
          <ArrowRight className="h-4 w-4" />
        </>
      )}
    </Button>
  );
}

function ResetSuccessBanner() {
  const searchParams = useSearchParams();
  if (searchParams.get('reset') !== 'success') return null;
  return (
    <AlertBanner variant="success" title="Password Updated">
      Your password has been updated. Sign in with your new credentials.
    </AlertBanner>
  );
}

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [state, formAction] = useActionState(async (_prevState: unknown, formData: FormData) => {
    const res = await login(formData);
    if (res?.error) {
      return { error: res.error };
    }
    return { error: null };
  }, { error: null });

  return (
    <AuthSplitShell
      brandTitle={
        <>
          Pharmaceutical <br />
          <span className="text-[#D9C59A] italic font-display">Traceability &amp; Labeling.</span>
        </>
      }
      brandDescription="Manage Product Reference Codes (PRC), GS1 SSCC-18 identifiers, container weights, and serialization audit records."
      formEyebrow="OPERATOR AUTHENTICATION"
      formTitle="Sign In"
      formDescription="Sign in with your operator email and password."
    >
      <form className="space-y-3.5" action={formAction}>
        <Suspense fallback={null}>
          <ResetSuccessBanner />
        </Suspense>
        {state?.error && (
          <AlertBanner variant="error" title="Authentication Failed">
            {state.error}
          </AlertBanner>
        )}

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="name@company.com"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="password">Password</Label>
              <Link
                href="/forgot-password"
                className="text-xs font-semibold text-[var(--color-accent-accessible)] hover:text-[#001840] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                placeholder="Enter password"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-[var(--color-text-muted)] hover:text-[#001840] cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        <SubmitButton />

        <div className="text-center pt-3 border-t border-[var(--color-border-subtle)]">
          <p className="text-xs text-[var(--color-text-muted)]">
            Need an account?{' '}
            <Link
              href="/register"
              className="font-bold text-[#001840] hover:text-[var(--color-accent-accessible)] transition-colors"
            >
              Register Personnel
            </Link>
          </p>
        </div>
      </form>
    </AuthSplitShell>
  );
}
