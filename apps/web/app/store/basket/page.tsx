import type { Metadata } from 'next';
import { BasketView } from '@/components/store/cart/BasketView';
import { OrderingClosed } from '@/components/store/OrderingClosed';
import { Container } from '@/components/ui/Container';
import { FRONTEND_ONLY } from '@/lib/deployment';
import { storeGet } from '@/lib/store/api';
import type { FulfilmentMethod } from '@/lib/store/types';

export const metadata: Metadata = {
  title: 'Your basket — Store',
  robots: { index: false }
};

export default async function BasketPage() {
  // No fulfilment methods means URJ has not opened online ordering.
  const { data: methods } = FRONTEND_ONLY ? { data: [] } : await storeGet<FulfilmentMethod[]>('/fulfilment-methods');
  if (methods.length === 0) return <OrderingClosed />;

  return (
    <Container className="py-10 lg:py-14">
      <BasketView />
    </Container>
  );
}
