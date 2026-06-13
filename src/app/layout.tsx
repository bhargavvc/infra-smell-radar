import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Infra Smell Radar',
  description: 'Local, deterministic Kubernetes YAML static analyzer — no LLM, no network.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full" suppressHydrationWarning>
      <body className="min-h-full bg-bg text-text" suppressHydrationWarning>{children}</body>
    </html>
  );
}
