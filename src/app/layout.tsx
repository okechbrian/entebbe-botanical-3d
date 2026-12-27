import type { Metadata } from 'next';
import { SettingsSync } from '@/components/shell/SettingsSync';
import './globals.css';

export const metadata: Metadata = {
  title: 'Entebbe Botanical Gardens 3D',
  description:
    'Interactive 3D exploration, Trail Runner, The White Flash canopy story, and Red Earth Rally mapped to the real trails of Entebbe National Botanical Gardens, Uganda.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <SettingsSync />
        {children}
      </body>
    </html>
  );
}
