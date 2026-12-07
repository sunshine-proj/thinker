/** A picture asking for a phone to be turned sideways. The stylesheet shows it on upright phones only. */
export function RotateHint() {
  return (
    <p className="play3d-rotate">
      <svg aria-hidden="true" fill="none" height="40" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" viewBox="0 0 48 40" width="48">
        <rect height="30" rx="4" width="17" x="3" y="5" />
        <path d="M27 6c8 1 13 6 14 13m-5-3 5 4 4-5" />
        <rect height="14" rx="3" width="22" x="24" y="24" />
      </svg>
      <span>Turn your phone sideways for a bigger picture.</span>
    </p>
  );
}
