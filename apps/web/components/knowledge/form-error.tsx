/** An error inside a dialog's form, announced to screen readers. */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-control border border-border-strong bg-surface px-3 py-2 text-sm"
    >
      {message}
    </p>
  );
}
