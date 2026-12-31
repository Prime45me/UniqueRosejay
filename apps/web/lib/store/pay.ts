import type { ApiErrorBody } from '@/lib/store/types';

/** Opens Paystack's payment page for an order this browser placed. Returns a message when that is not possible. */
export async function openPaymentPage(reference: string): Promise<string | null> {
  try {
    const response = await fetch(`/api/store/orders/${reference}/pay`, { method: 'POST', credentials: 'same-origin' });
    const json = (await response.json().catch(() => null)) as ({ data?: { url: string } } & Partial<ApiErrorBody>) | null;
    if (response.ok && json?.data) {
      // The Back button then leads to the saved order instead of a checkout whose basket is already empty.
      window.history.replaceState(null, '', `/store/orders/${reference}`);
      window.location.assign(json.data.url);
      return null;
    }
    return response.status === 429 ? 'Too many attempts. Please wait a few minutes and try again.' : json?.error?.message ?? 'We could not open the payment page. Please try again.';
  } catch {
    return 'We could not open the payment page. Check your connection and try again.';
  }
}
