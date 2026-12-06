'use client';

import { useActionState, useState } from 'react';
import { register } from './actions';
import Link from 'next/link';
import { useFormStatus } from 'react-dom';
import { Shield, Eye, EyeOff, ArrowRight, CheckCircle2 } from 'lucide-react';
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
          Creating Account...
        </span>
      ) : (
        <>
          <span>Register Account</span>
          <ArrowRight className="h-4 w-4" />
        </>
      )}
    </Button>
  );
}

export default function RegisterPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [state, formAction] = useActionState(async (_prevState: unknown, formData: FormData) => {
    const res = await register(formData);
    if (res?.error) {
      return { error: res.error, success: false, autoActivated: false };
    }
    return { error: null, success: true, autoActivated: res?.autoActivated };
  }, { error: null, success: false, autoActivated: false });

  return (
    <AuthSplitShell
      brandSubtitle="PERSONNEL ENROLLMENT"
      brandEyebrow="ORGANIZATIONAL ACCESS"
      brandTitle={
        <>
          Join the PharmaTrace <br />
          <span className="text-[#D9C59A] italic font-display">Workspace.</span>
        </>
      }
      brandDescription="Register operator credentials to access GS1 traceability and label generation workflows."
      brandHighlights={
        <div className="p-3 rounded-lg bg-white/[0.06] border border-[#D9C59A]/30 text-[11px] text-slate-200 space-y-1">
          <div className="font-bold text-[#D9C59A] flex items-center gap-1.5">
            <Shield className="h-3.5 w-3.5 shrink-0" />
            <span>Clearance Policy Notice</span>
          </div>
          <p className="leading-relaxed text-slate-300">
            New accounts may require administrator approval before operational permissions are activated.
          </p>
        </div>
      }
      formTitle="Create Account"
      formDescription="Register an operator account for traceability workflows."
    >
      {state?.success ? (
        <div className="text-center space-y-4 py-4">
          <div className="w-12 h-12 rounded-full bg-[var(--color-success-bg)] border border-[var(--color-success-border)] text-[var(--color-success)] flex items-center justify-center mx-auto">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h3 className="text-lg font-bold text-[#001840]">Registration Successful</h3>
          <p className="text-sm text-[var(--color-text-muted)] leading-relaxed">
            {state.autoActivated
              ? 'Your account is active. You can sign in now.'
              : 'Your account has been registered and is awaiting administrator authorization.'}
          </p>
          <div className="pt-2">
            <Button asChild variant="gold" size="lg" className="w-full">
              <Link href="/login">Proceed to Sign In</Link>
            </Button>
          </div>
        </div>
      ) : (
        <form className="space-y-3" action={formAction}>
          {state?.error && (
            <AlertBanner variant="error" title="Registration Error">
              {state.error}
            </AlertBanner>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="fullName">Full Name</Label>
            <Input
              id="fullName"
              name="fullName"
              type="text"
              required
              placeholder="Full name"
            />
          </div>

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
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                placeholder="Create password"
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

          <div className="pt-1">
            <SubmitButton />
          </div>

          <div className="text-center pt-3 border-t border-[var(--color-border-subtle)]">
            <p className="text-xs text-[var(--color-text-muted)]">
              Already registered?{' '}
              <Link
                href="/login"
                className="font-bold text-[#001840] hover:text-[var(--color-accent-accessible)] transition-colors"
              >
                Sign in
              </Link>
            </p>
          </div>
        </form>
      )}
    </AuthSplitShell>
  );
}
