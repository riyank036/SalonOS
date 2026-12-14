"use client";

export default function WalkInsError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="page">
    <section className="state state--error" role="alert" aria-labelledby="walk-ins-error-title">
      <div className="state-symbol" aria-hidden="true">!</div>
      <h1 id="walk-ins-error-title">We could not load walk-ins</h1>
      <p>Refresh the branch queue. Existing walk-in records remain unchanged.</p>
      <button className="button button--secondary" type="button" onClick={reset}>Try again</button>
    </section>
  </div>;
}
