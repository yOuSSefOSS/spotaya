export function CartIcon({
  size = 18,
  strokeWidth = 2,
  className = "",
}: {
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 rtl:-scale-x-100 ${className}`}
    >
      <path d="M2.5 4h2.6l2.15 10.3a1.8 1.8 0 0 0 1.76 1.45h8.7a1.8 1.8 0 0 0 1.76-1.42l1.38-6.33H6.2" />
      <circle cx="9.25" cy="19.75" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="17.75" cy="19.75" r="1.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function CheckIcon({
  size = 15,
  strokeWidth = 2.5,
  className = "",
}: {
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
