import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'PharmaTrace — GS1 Pharmaceutical Traceability',
  description:
    'Enterprise pharmaceutical QR code, SSCC logistics unit generation, and audit trail management.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="scroll-smooth">
      <body className="min-h-screen bg-[#FAF8F3] text-[#001840] antialiased selection:bg-[#B8975A]/25 selection:text-[#001840]">
        {children}
      </body>
    </html>
  );
}
