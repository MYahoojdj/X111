export function PaymentActionIcon({ kind, className = '' }: { kind: 'deposit' | 'withdraw'; className?: string }) {
  return kind === 'deposit'
    ? <img src="/brand/x111/profile-deposit.avif" alt="" className={`payment-action-deposit ${className}`} />
    : <span aria-hidden="true" className={`payment-action-withdraw ${className}`} />
}
