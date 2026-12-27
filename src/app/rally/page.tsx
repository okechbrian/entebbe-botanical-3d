'use client';
import dynamic from 'next/dynamic';
const Rally = dynamic(() => import('./Rally'), { ssr: false });
export default function Page() {
  return <Rally />;
}
