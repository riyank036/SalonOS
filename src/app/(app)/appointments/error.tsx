"use client";

export default function AppointmentsError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="page">
    <section className="state state--error" role="alert" aria-labelledby="appointments-error-title">
      <div className="state-symbol" aria-hidden="true">!</div>
      <h1 id="appointments-error-title">We could not load appointments</h1>
      <p>Refresh the schedule. Your booking records remain unchanged.</p>
      <button className="button button--secondary" type="button" onClick={reset}>Try again</button>
    </section>
  </div>;
}
