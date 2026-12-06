import { AuthorizationService } from '@/lib/auth/AuthorizationService';
import { redirect } from 'next/navigation';

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await AuthorizationService.getCurrentUser();
  if (user && user.isActive) {
    redirect('/dashboard');
  }

  return (
    <div className="min-h-screen bg-[#FAF8F3] text-[#001840]">
      {children}
    </div>
  );
}
