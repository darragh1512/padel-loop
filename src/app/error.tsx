"use client";

// The catch-all for any screen without its own error page. Something went wrong
// loading it, most often the connection. It never claims there's nothing there.

import RouteError from "@/components/ios/RouteError";

export default function AppError({ error, unstable_retry }: { error: Error; unstable_retry: () => void }) {
  return (
    <RouteError
      error={error}
      retry={unstable_retry}
      head={
        <header className="ios-nav">
          <h1 className="ios-lt">Padel Loop</h1>
        </header>
      }
      title="Something Went Wrong"
      body="This screen didn’t load. Check your connection and try again."
    />
  );
}
