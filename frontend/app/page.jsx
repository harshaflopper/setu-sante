'use client';
import dynamic from 'next/dynamic';
import { Splash } from '@/components/Splash';

const CustomerApp = dynamic(() => import('@/components/customer/CustomerApp'), { ssr: false, loading: () => <Splash /> });

export default function Page() {
  return <CustomerApp />;
}
