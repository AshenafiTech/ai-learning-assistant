// Spaced-repetition helpers for flashcard decks (mirror the server's rules in backend/utils/srs.js)

/** A card that has never been reviewed. */
export const isNewCard = (card) => !card?.srs?.dueAt || card.srs.state === 0;

/** Counts for a deck: due now, never studied, studied, and the next time a card becomes due. */
export const deckCounts = (deck, now = new Date()) => {
  let due = 0;
  let fresh = 0;
  let next = null;
  for (const card of deck?.cards || []) {
    if (isNewCard(card)) {
      fresh += 1;
      continue;
    }
    const dueAt = new Date(card.srs.dueAt);
    if (dueAt <= now) due += 1;
    else if (!next || dueAt < next) next = dueAt;
  }
  const total = deck?.cards?.length || 0;
  return { due, fresh, studied: total - fresh, total, next };
};

/** Review status of one card: new, due, learning or scheduled (with its due date). */
export const cardStatus = (card, now = new Date()) => {
  if (isNewCard(card)) return { key: "new" };
  const dueAt = new Date(card.srs.dueAt);
  if (dueAt <= now) return { key: "due", dueAt };
  if (card.srs.state === 1 || card.srs.state === 3) return { key: "learning", dueAt };
  return { key: "scheduled", dueAt };
};
