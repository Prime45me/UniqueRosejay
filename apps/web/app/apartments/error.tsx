'use client';

import { DivisionError } from '@/components/stays/DivisionError';

export default function ApartmentsError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <DivisionError name="Apartments" {...props} />;
}
