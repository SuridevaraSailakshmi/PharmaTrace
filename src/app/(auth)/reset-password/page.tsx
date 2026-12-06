'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AlertBanner } from '@/components/ui/alert';
import { ArrowLeft, Eye, EyeOff, KeyRound } from 'lucide-react';
import { AuthSplitShell } from '@/components/layout/AuthSplitShell';
import { createClient } from '@/lib/supabase/client';
import type { EmailOtpType } from '@supabase/supabase-js';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [checkingSession, setCheckingSession] = useState(true);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && session)) {
        setHasRecoverySession(true);
        setSessionError(null);
        setCheckingSession(false);
      }
    });

    const initRecoverySession = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const urlError = params.get('error') || params.get('error_description');
        const code = params.get('code');
        const tokenHash = params.get('token_hash');
        const type = params.get('type') as EmailOtpType | null;

        if (urlError) {
          if (active) {
            setSessionError('This password recovery link is invalid or has expired. Please request a new link.');
            setHasRecoverySession(false);
            setCheckingSession(false);
          }
          return;
        }

        if (code) {
          const { error: exchErr } = await supabase.auth.exchangeCodeForSession(code);
          if (exchErr && active) {
            setSessionError('This password recovery link is invalid or has expired. Please request a new link.');
            setHasRecoverySession(false);
            setCheckingSession(false);
            return;
          }
        } else if (tokenHash && type) {
          const { error: otpErr } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
          if (otpErr && active) {
            setSessionError('This password recovery link is invalid or has expired. Please request a new link.');
            setHasRecoverySession(false);
            setCheckingSession(false);
            return;
          }
        }

        const { data } = await supabase.auth.getSession();
        if (!active) return;
        if (data?.session) {
          setHasRecoverySession(true);
          setSessionError(null);
        } else {
          setHasRecoverySession(false);
          setSessionError('No active password recovery session detected. Open the link from your recovery email or request a new one.');
        }
      } catch {
        if (active) {
          setHasRecoverySession(false);
          setSessionError('Unable to verify recovery session. Request a new password recovery email.');
        }
      } finally {
        if (active) setCheckingSession(false);
      }
    };

    initRecoverySession();

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!hasRecoverySession) {
      setSubmitError('A valid recovery session is required before updating your password.');
      return;
    }

    if (password.length < 8) {
      setSubmitError('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setSubmitError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setSubmitError(updateError.message || 'Unable to update password. Request a new recovery link.');
        return;
      }

      await supabase.auth.signOut().catch(() => undefined);
      setSuccessMessage('Password updated successfully. Redirecting to sign in...');
      router.push('/login?reset=success');
    } catch {
      setSubmitError('Failed to update password. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthSplitShell
      brandSubtitle="CREDENTIAL MANAGEMENT"
      brandTitle={
        <>
          Establish a <br />
          <span className="text-[#D9C59A] italic font-display">New Password.</span>
        </>
      }
      brandDescription="Set a new password for your operator account."
      formEyebrow="SECURITY RE-CREDENTIALING"
      formTitle="Establish New Password"
      formDescription="Enter and confirm your new password."
    >
      <form className="space-y-3.5" onSubmit={handleSubmit} noValidate>
        {!checkingSession && sessionError && (
          <AlertBanner variant="warning" title="Recovery Session Required">
            <div>{sessionError}</div>
            <Link
              href="/forgot-password"
              className="inline-block mt-1 font-bold underline text-[#001840]"
            >
              Request a new recovery link
            </Link>
          </AlertBanner>
        )}

        {submitError && (
          <AlertBanner variant="error" title="Password Update Failed">
            {submitError}
          </AlertBanner>
        )}

        {successMessage && (
          <AlertBanner variant="success" title="Password Updated">
            {successMessage}
          </AlertBanner>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="password">New Password</Label>
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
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

        <div className="space-y-1.5">
          <Label htmlFor="confirmPassword">Confirm New Password</Label>
          <Input
            id="confirmPassword"
            name="confirmPassword"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter new password"
          />
        </div>

        <Button
          type="submit"
          variant="gold"
          size="lg"
          disabled={checkingSession || isSubmitting || !hasRecoverySession}
          className="w-full text-xs uppercase tracking-wider font-bold"
        >
          <KeyRound className="h-4 w-4" />
          <span>{isSubmitting ? 'Updating Password...' : 'Commit New Password'}</span>
        </Button>

        <div className="text-center pt-3 border-t border-[var(--color-border-subtle)]">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#001840] hover:text-[var(--color-accent-accessible)] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to operator login
          </Link>
        </div>
      </form>
    </AuthSplitShell>
  );
}
