'use client';
import dynamic from 'next/dynamic';
import { Splash } from '@/components/Splash';

const TeamApp = dynamic(() => import('@/components/team/TeamApp'), { ssr: false, loading: () => <Splash /> });

export default function Page() {
  return <TeamApp />;
}
