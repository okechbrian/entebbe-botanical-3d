import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Entebbe Botanical Gardens 3D — Virtual GIS Tour & Trail Runner',
  description:
    'Interactive 3D spatial exploration and Temple Run-style trail runner mapped to the real OpenStreetMap trails, rainforest zones, and Lake Victoria shoreline of Entebbe Botanical Gardens, Uganda.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
