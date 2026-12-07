import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { ArrowLeft, BookOpen, Brain, CheckCircle2, ChevronLeft, ChevronRight, GraduationCap, Shuffle, Sparkles, Star } from "lucide-react";
import Flashcard from "../../components/flashcards/Flashcard";
import flashcardService from "../../services/flashcardService";
import documentService from "../../services/documentService";
import aiService from "../../services/aiService";
import { queryKeys } from "../../lib/queryClient";
import { formatDateTime, timeAgo } from "../../lib/format";
import { cn } from "../../lib/cn";
import { Badge, Button, EmptyState, ErrorState, PageHeader, Skeleton } from "../../components/ui";
import { deckCounts } from "../../components/flashcards/deckStats";

const FlashcardPage = () => {
  const { t } = useTranslation("flashcards");
  const { id: documentId } = useParams();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedSetId = searchParams.get("set");
  const setsKey = queryKeys.flashcardsForDocument(documentId);

  const [generating, setGenerating] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [starredOnly, setStarredOnly] = useState(false);
  const [order, setOrder] = useState(null); // shuffled card order (array of card ids) or null
  const [reviewing, setReviewing] = useState(false);

  const {
    data: sets = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: setsKey,
    queryFn: () => flashcardService.getFlashcardsForDocument(documentId).then((res) => (Array.isArray(res?.data) ? res.data : [])),
  });
  const { data: document } = useQuery({
    queryKey: queryKeys.document(documentId),
    queryFn: () => documentService.getDocumentById(documentId),
  });
  const documentTitle = document?.title || sets[0]?.documentId?.title || "Flashcards";

  const selectedSet = useMemo(
    () => sets.find((s) => s._id === requestedSetId) || sets[0] || null,
    [sets, requestedSetId]
  );

  const visibleCards = useMemo(() => {
    if (!selectedSet) return [];
    let cards = selectedSet.cards || [];
    if (starredOnly) cards = cards.filter((c) => c.isStarred);
    if (order) {
      const pos = new Map(order.map((cardId, i) => [cardId, i]));
      cards = [...cards].sort((a, b) => (pos.get(a._id) ?? 0) - (pos.get(b._id) ?? 0));
    }
    return cards;
  }, [selectedSet, starredOnly, order]);

  const total = visibleCards.length;
  const safeIndex = Math.min(currentIndex, Math.max(total - 1, 0));
  const currentCard = visibleCards[safeIndex];

  const selectSet = (setId) => {
    setSearchParams(setId ? { set: setId } : {}, { replace: true });
    setCurrentIndex(0);
    setOrder(null);
    setStarredOnly(false);
  };

  const goNext = useCallback(() => setCurrentIndex((i) => Math.min(i + 1, Math.max(total - 1, 0))), [total]);
  const goPrev = useCallback(() => setCurrentIndex((i) => Math.max(i - 1, 0)), []);

  // ← → move between cards (not while typing)
  useEffect(() => {
    const onKey = (e) => {
      if (e.target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext, goPrev]);

  const updateCard = (cardId, patch) =>
    queryClient.setQueryData(setsKey, (old = []) =>
      old.map((s) => ({ ...s, cards: s.cards.map((c) => (c._id === cardId ? { ...c, ...patch(c) } : c)) }))
    );

  const invalidateRelated = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.flashcardSets });
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    // "Mark reviewed" schedules the card, so review counts change too
    queryClient.invalidateQueries({ queryKey: ["review"] });
  };

  const handleToggleStar = async (cardId) => {
    updateCard(cardId, (c) => ({ isStarred: !c.isStarred }));
    try {
      await flashcardService.toggleStar(cardId);
      invalidateRelated();
    } catch (error) {
      updateCard(cardId, (c) => ({ isStarred: !c.isStarred }));
      toast.error(error?.message || "Failed to update star.");
    }
  };

  const handleMarkReviewed = async () => {
    if (!currentCard || reviewing) return;
    setReviewing(true);
    try {
      await flashcardService.reviewFlashcard(currentCard._id);
      updateCard(currentCard._id, (c) => ({ reviewCount: (c.reviewCount || 0) + 1, lastReviewed: new Date().toISOString() }));
      invalidateRelated();
      if (safeIndex < total - 1) goNext();
      else toast.success("Nice! You've reached the end of this set.");
    } catch (error) {
      toast.error(error?.message || "Failed to mark as reviewed.");
    } finally {
      setReviewing(false);
    }
  };

  const handleShuffle = () => {
    const ids = (selectedSet?.cards || []).map((c) => c._id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setOrder(ids);
    setCurrentIndex(0);
  };

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await aiService.generateFlashcards(documentId);
      toast.success("Flashcards generated.");
      await refetch();
      invalidateRelated();
      queryClient.invalidateQueries({ queryKey: queryKeys.documents });
      if (res?.data?._id) selectSet(res.data._id);
    } catch (error) {
      toast.error(error?.message || "Failed to generate flashcards.");
    } finally {
      setGenerating(false);
      queryClient.invalidateQueries({ queryKey: queryKeys.usage });
    }
  };

  // Exam prep decks (cards from missed prep questions) belong to a hidden document: go back to the track
  const prepTrack = document?.prepTrack;
  const back = (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <Link
        to={prepTrack ? `/prep/${prepTrack}` : `/documents/${documentId}?tab=flashcards`}
        className="inline-flex items-center gap-1.5 rounded text-sm font-medium text-muted hover:text-fg"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {prepTrack ? t("prep:results.backToTrack") : "Back to Document"}
      </Link>
      <Link to="/flashcards" className="rounded text-sm font-medium text-primary-text hover:underline">
        All flashcard sets
      </Link>
    </div>
  );

  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl" aria-label="Loading flashcards">
        <Skeleton className="mb-3 h-4 w-40" />
        <Skeleton className="mb-6 h-8 w-2/3" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="mx-auto max-w-3xl">
        {back}
        <ErrorState title="Couldn't load flashcards" onRetry={refetch} />
      </div>
    );
  }

  const setCards = selectedSet?.cards || [];
  const counts = selectedSet ? deckCounts(selectedSet) : null;
  // Jump into the spaced-repetition session for this set
  const reviewAction =
    counts && (counts.due > 0 || counts.fresh > 0) ? (
      <Button
        as={Link}
        to={`/review?deck=${selectedSet._id}`}
        variant={counts.due > 0 ? "primary" : "soft"}
        leftIcon={counts.due > 0 ? Brain : Sparkles}
      >
        {counts.due > 0 ? t("browse.reviewDue", { count: counts.due }) : t("deck.studyNew")}
      </Button>
    ) : null;
  // Learn mode: multiple choice then typed recall until every card in the set is learned
  const learnAction =
    selectedSet && setCards.length > 0 ? (
      <Button as={Link} to={`/learn/${selectedSet._id}`} variant="secondary" leftIcon={GraduationCap}>
        {t("deck.learn")}
      </Button>
    ) : null;
  const reviewedCount = setCards.filter((c) => c.reviewCount > 0).length;
  const starredCount = setCards.filter((c) => c.isStarred).length;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        back={back}
        title={documentTitle}
        description={t("browse.description")}
        actions={
          reviewAction || learnAction ? (
            <>
              {reviewAction}
              {learnAction}
            </>
          ) : null
        }
      />

      {sets.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No flashcards yet"
          description="Generate a set of AI flashcards from this document to start studying."
          action={
            <Button leftIcon={Sparkles} loading={generating} onClick={handleGenerate}>
              {generating ? "Generating…" : "Generate Flashcards"}
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          {sets.length > 1 && (
            <div role="group" aria-label="Flashcard sets" className="flex flex-wrap gap-2">
              {sets.map((s, i) => {
                const active = s._id === selectedSet?._id;
                return (
                  <button
                    key={s._id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => selectSet(s._id)}
                    title={`Created ${formatDateTime(s.createdAt)}`}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors",
                      active
                        ? "border-transparent bg-primary text-primary-fg"
                        : "border-border bg-surface text-muted hover:border-border-strong hover:text-fg"
                    )}
                  >
                    Set {sets.length - i} · {s.cards?.length || 0} cards
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="success" icon={CheckCircle2}>
                {reviewedCount}/{setCards.length} reviewed
              </Badge>
              <Badge tone="warning" icon={Star}>
                {starredCount} starred
              </Badge>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant={starredOnly ? "soft" : "secondary"}
                size="sm"
                leftIcon={Star}
                aria-pressed={starredOnly}
                onClick={() => {
                  setStarredOnly((v) => !v);
                  setCurrentIndex(0);
                }}
                disabled={starredCount === 0 && !starredOnly}
              >
                Starred only
              </Button>
              <Button variant="secondary" size="sm" leftIcon={Shuffle} onClick={handleShuffle}>
                Shuffle
              </Button>
            </div>
          </div>

          {currentCard ? (
            <>
              <Flashcard key={currentCard._id} flashcard={currentCard} onToggleStar={handleToggleStar} />
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Button variant="secondary" leftIcon={ChevronLeft} onClick={goPrev} disabled={safeIndex === 0}>
                  Previous
                </Button>
                <span className="min-w-16 text-center text-sm font-medium tabular-nums text-muted" aria-live="polite">
                  {safeIndex + 1} / {total}
                </span>
                <Button variant="secondary" rightIcon={ChevronRight} onClick={goNext} disabled={safeIndex >= total - 1}>
                  Next
                </Button>
              </div>
              <div className="flex flex-col items-center gap-2">
                <Button leftIcon={CheckCircle2} loading={reviewing} onClick={handleMarkReviewed}>
                  {reviewing ? "Saving…" : "Got it — mark reviewed"}
                </Button>
                <p className="text-xs text-subtle">
                  {currentCard.reviewCount > 0
                    ? `Reviewed ${currentCard.reviewCount}× · last ${timeAgo(currentCard.lastReviewed)}`
                    : "Not reviewed yet"}
                </p>
              </div>
            </>
          ) : (
            <p className="rounded-xl border border-dashed border-border-strong bg-surface px-6 py-10 text-center text-sm text-muted">
              {starredOnly ? "No starred cards in this set." : "This set has no cards."}
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default FlashcardPage;
