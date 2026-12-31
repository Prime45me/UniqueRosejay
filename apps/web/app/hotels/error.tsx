'use client';

import { DivisionError } from '@/components/stays/DivisionError';

export default function HotelsError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <DivisionError name="Hotels" {...props} />;
}
