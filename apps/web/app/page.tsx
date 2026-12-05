import { APP_NAME } from "@askwell/shared";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-2 p-6 text-center">
      <h1 className="text-4xl font-semibold tracking-tight">{APP_NAME}</h1>
      <p className="text-muted">An AI support chat widget for any website. Coming soon.</p>
    </main>
  );
}
