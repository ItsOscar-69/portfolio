import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@fontsource/hanken-grotesk/200.css';
import '@fontsource/hanken-grotesk/300.css';
import '@fontsource/hanken-grotesk/400.css';
import '@fontsource/hanken-grotesk/500.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/michroma/400.css';
import '@fontsource/big-shoulders-display/900';
import './globals.css';

export const metadata: Metadata = { title: 'Portfolio' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
