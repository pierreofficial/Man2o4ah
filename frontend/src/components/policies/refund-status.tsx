import { StatusBadge, type StatusTone } from '@/components/ui/status-badge';
import type { Schemas } from '@/lib/api/types';

export type RefundState = Schemas['RefundResponseDto']['status'];

const BADGE: Record<RefundState, { tone: StatusTone; label: string }> = {
  pending: { tone: 'warning', label: 'Refund pending' },
  refunded: { tone: 'success', label: 'Refunded' },
  failed: { tone: 'danger', label: 'Refund failed' },
};

/** A refund's status (PAY-03) as a badge. */
export function RefundStatus({ status }: { status: RefundState }) {
  return <StatusBadge {...BADGE[status]} />;
}
