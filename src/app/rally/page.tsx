'use client';
import dynamic from 'next/dynamic';
import RallyLoading from './RallyLoading';
const Rally = dynamic(() => import('./Rally'), { ssr: false, loading: () => <RallyLoading /> });
export default function Page() {
  return <Rally />;
}
