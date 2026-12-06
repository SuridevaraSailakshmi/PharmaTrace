'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AlertBanner } from '@/components/ui/alert';
import { ArrowLeft, Mail } from 'lucide-react';
import { AuthSplitShell } from '@/components/layout/AuthSplitShell';
import { createClient } from '@/lib/supabase/client';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=/reset-password`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo,
      });

      if (resetError && resetError.status === 429) {
        setError('Too many recovery requests. Please wait a few minutes and try again.');
        return;
      }

      // Intentionally report neutral success regardless of account existence to prevent user enumeration.
      setSubmitted(true);
    } catch {
      setError('Unable to send recovery email right now. Please try again later.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthSplitShell
      brandSubtitle="CREDENTIAL MANAGEMENT"
      brandTitle={
        <>
          Account <br />
          <span className="text-[#D9C59A] italic font-display">Password Recovery.</span>
        </>
      }
      brandDescription="Request a password recovery email for your registered operator account."
      formEyebrow="CREDENTIAL RECOVERY"
      formTitle="Reset Access Password"
      formDescription="Enter your registered account email."
    >
      <form className="space-y-3.5" onSubmit={handleSubmit} noValidate>
        {error && (
          <AlertBanner variant="error" title="Recovery Error">
            {error}
          </AlertBanner>
        )}

        {submitted && (
          <AlertBanner variant="success" title="Recovery Request Received">
            If an active account exists for that email address, a password recovery link has been sent.
          </AlertBanner>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="email-address">Email</Label>
          <Input
            id="email-address"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.com"
          />
        </div>

        <Button
          type="submit"
          variant="gold"
          size="lg"
          disabled={isSubmitting}
          className="w-full text-xs uppercase tracking-wider font-bold"
        >
          <Mail className="h-4 w-4" />
          <span>{isSubmitting ? 'Sending Link...' : 'Send Recovery Link'}</span>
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
