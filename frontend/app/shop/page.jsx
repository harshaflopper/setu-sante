'use client';
import dynamic from 'next/dynamic';
import { Splash } from '@/components/Splash';

const ShopApp = dynamic(() => import('@/components/shop/ShopApp'), { ssr: false, loading: () => <Splash /> });

export default function Page() {
  return <ShopApp />;
}
