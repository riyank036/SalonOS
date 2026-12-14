"use client";

export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="page">
    <section className="state state--error" role="alert" aria-labelledby="dashboard-error-title">
      <div className="state-symbol" aria-hidden="true">!</div>
      <h2 id="dashboard-error-title">Dashboard data could not be loaded</h2>
      <p>Refresh this view to try loading the latest branch records again.</p>
      <button className="button button--secondary" type="button" onClick={reset}>Try again</button>
    </section>
  </div>;
}
