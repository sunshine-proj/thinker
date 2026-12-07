/** Longer rows than this do not fit a card or a phone: games have up to sixty stars. */
const MAX_SYMBOLS = 9;

/** Stars shown as symbols (or, for many, a count) and as text, so colour is never the only signal. */
export function StarRating({ stars, max, label = "stars" }: { readonly stars: number; readonly max: number; readonly label?: string }) {
  return (
    <span aria-label={`${stars} of ${max} ${label}`} className="star-rating" role="img">
      <span aria-hidden="true">
        {max > MAX_SYMBOLS ? (
          `★ ${stars} / ${max}`
        ) : (
          <>
            {"★".repeat(stars)}
            <span className="star-rating__empty">{"☆".repeat(Math.max(0, max - stars))}</span>
          </>
        )}
      </span>
    </span>
  );
}
