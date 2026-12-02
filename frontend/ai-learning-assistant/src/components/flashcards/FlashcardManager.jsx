import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { ArrowLeft, BookOpen, Brain, CheckCircle2, ChevronLeft, ChevronRight, GraduationCap, Plus, Sparkles, Trash2 } from "lucide-react";
import Flashcard from "./Flashcard";
import flashcardService from "../../services/flashcardService";
import aiService from "../../services/aiService";
import { queryKeys } from "../../lib/queryClient";
import { timeAgo } from "../../lib/format";
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Menu, Skeleton } from "../ui";

const FlashcardManager = ({ documentId }) => {
  const queryClient = useQueryClient();
  const setsKey = queryKeys.flashcardsForDocument(documentId);

  const [selectedSetId, setSelectedSetId] = useState(null);
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [setToDelete, setSetToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [reviewing, setReviewing] = useState(false);

  const {
    data: sets = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: setsKey,
    queryFn: () => flashcardService.getFlashcardsForDocument(documentId).then((res) => (Array.isArray(res?.data) ? res.data : [])),
    enabled: Boolean(documentId),
  });

  const selectedSet = sets.find((s) => s._id === selectedSetId) || null;

  // Other screens show counts derived from flashcard sets
  const invalidateRelated = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.flashcardSets });
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    queryClient.invalidateQueries({ queryKey: queryKeys.documents });
  };

  const updateCard = (cardId, patch) =>
    queryClient.setQueryData(setsKey, (old = []) =>
      old.map((set) => ({
        ...set,
        cards: set.cards.map((card) => (card._id === cardId ? { ...card, ...patch(card) } : card)),
      }))
    );

  const handleGenerateFlashcards = async () => {
    setGenerating(true);
    try {
      await aiService.generateFlashcards(documentId);
      toast.success("Flashcards generated.");
      await refetch();
      invalidateRelated();
    } catch (error) {
      toast.error(error?.message || "Failed to generate flashcards.");
    } finally {
      setGenerating(false);
      queryClient.invalidateQueries({ queryKey: queryKeys.usage });
    }
  };

  const handleToggleStar = async (cardId) => {
    updateCard(cardId, (card) => ({ isStarred: !card.isStarred })); // optimistic
    try {
      await flashcardService.toggleStar(cardId);
      invalidateRelated();
    } catch (error) {
      updateCard(cardId, (card) => ({ isStarred: !card.isStarred }));
      toast.error(error?.message || "Failed to update the star.");
    }
  };

  // Only an explicit "mark reviewed" counts as a review (browsing with Previous/Next doesn't)
  const handleMarkReviewed = async () => {
    const card = selectedSet?.cards[currentCardIndex];
    if (!card) return;
    setReviewing(true);
    try {
      await flashcardService.reviewFlashcard(card._id, currentCardIndex);
      updateCard(card._id, (c) => ({ reviewCount: (c.reviewCount || 0) + 1, lastReviewed: new Date().toISOString() }));
      invalidateRelated();
      if (currentCardIndex < selectedSet.cards.length - 1) setCurrentCardIndex((i) => i + 1);
      else toast.success("You've reviewed the whole set.");
    } catch (error) {
      toast.error(error?.message || "Failed to mark the card as reviewed.");
    } finally {
      setReviewing(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!setToDelete) return;
    setDeleting(true);
    try {
      await flashcardService.deleteFlashcardSet(setToDelete._id);
      toast.success("Flashcard set deleted.");
      queryClient.setQueryData(setsKey, (old = []) => old.filter((s) => s._id !== setToDelete._id));
      invalidateRelated();
      setSetToDelete(null);
    } catch (error) {
      toast.error(error?.message || "Failed to delete flashcard set.");
    } finally {
      setDeleting(false);
    }
  };

  const openSet = (set) => {
    setSelectedSetId(set._id);
    setCurrentCardIndex(0);
  };

  const renderViewer = () => {
    const total = selectedSet.cards.length;
    const currentCard = selectedSet.cards[currentCardIndex];
    const reviewed = selectedSet.cards.filter((c) => c.reviewCount > 0).length;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="ghost" size="sm" leftIcon={ArrowLeft} onClick={() => setSelectedSetId(null)}>
            Back to Sets
          </Button>
          <div className="flex items-center gap-2">
            <Badge tone="success" icon={CheckCircle2}>
              {reviewed}/{total} reviewed
            </Badge>
            <Button
              as={Link}
              to={`/documents/${documentId}/flashcards?set=${selectedSet._id}`}
              variant="soft"
              size="sm"
              leftIcon={GraduationCap}
            >
              Open study mode
            </Button>
          </div>
        </div>

        {currentCard ? (
          <div className="mx-auto w-full max-w-2xl">
            <Flashcard key={currentCard._id} flashcard={currentCard} onToggleStar={handleToggleStar} />

            <div className="mt-6 flex items-center justify-center gap-3">
              <Button
                variant="secondary"
                leftIcon={ChevronLeft}
                onClick={() => setCurrentCardIndex((i) => i - 1)}
                disabled={currentCardIndex === 0}
              >
                Previous
              </Button>
              <span className="min-w-16 text-center text-sm font-medium tabular-nums text-muted" aria-live="polite">
                {currentCardIndex + 1} / {total}
              </span>
              <Button
                variant="secondary"
                rightIcon={ChevronRight}
                onClick={() => setCurrentCardIndex((i) => i + 1)}
                disabled={currentCardIndex === total - 1}
              >
                Next
              </Button>
            </div>
            <div className="mt-4 flex justify-center">
              <Button variant="soft" leftIcon={CheckCircle2} loading={reviewing} onClick={handleMarkReviewed}>
                Got it — mark reviewed
              </Button>
            </div>
          </div>
        ) : (
          <EmptyState icon={BookOpen} title="This set has no cards" />
        )}
      </div>
    );
  };

  const renderSetList = () => {
    if (isLoading) {
      return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading flashcard sets">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-36" />
          ))}
        </div>
      );
    }

    if (isError) {
      return <ErrorState title="Couldn't load flashcards" onRetry={refetch} />;
    }

    if (sets.length === 0) {
      return (
        <EmptyState
          icon={Brain}
          title="No flashcards yet"
          description="Generate a set of flashcards from this document to start practising active recall."
          action={
            <Button leftIcon={Sparkles} loading={generating} onClick={handleGenerateFlashcards}>
              {generating ? "Generating…" : "Generate Flashcards"}
            </Button>
          }
        />
      );
    }

    return (
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="text-lg font-semibold text-fg">Your flashcard sets</h3>
            <p className="mt-0.5 text-sm text-muted">
              {sets.length} {sets.length === 1 ? "set" : "sets"} for this document
            </p>
          </div>
          <Button leftIcon={Plus} loading={generating} onClick={handleGenerateFlashcards}>
            {generating ? "Generating…" : "Generate New Set"}
          </Button>
        </div>

        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sets.map((set, index) => {
            const reviewed = set.cards.filter((c) => c.reviewCount > 0).length;
            const name = `Set ${sets.length - index}`;
            return (
              <li key={set._id}>
                <Card interactive className="relative h-full p-5">
                  {/* Whole card opens the set; the menu sits above this button */}
                  <button
                    type="button"
                    onClick={() => openSet(set)}
                    aria-label={`Open ${name}, ${set.cards.length} cards`}
                    className="absolute inset-0 rounded-xl"
                  />
                  <div className="pointer-events-none flex items-start justify-between gap-3">
                    <div className="flex size-10 items-center justify-center rounded-lg bg-primary-soft text-primary-text">
                      <BookOpen className="size-5" aria-hidden="true" />
                    </div>
                    <div className="pointer-events-auto relative z-10">
                      <Menu
                        label={`Actions for ${name}`}
                        items={[{ label: "Delete set", icon: Trash2, tone: "danger", onClick: () => setSetToDelete(set) }]}
                      />
                    </div>
                  </div>
                  <div className="pointer-events-none mt-4">
                    <h4 className="font-semibold text-fg">{name}</h4>
                    <p className="mt-0.5 text-xs text-subtle">Created {timeAgo(set.createdAt)}</p>
                  </div>
                  <div className="pointer-events-none mt-4 flex flex-wrap gap-2">
                    <Badge>{set.cards.length} {set.cards.length === 1 ? "card" : "cards"}</Badge>
                    {reviewed > 0 && <Badge tone="success">{reviewed} reviewed</Badge>}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  return (
    <>
      {selectedSet ? renderViewer() : renderSetList()}

      <ConfirmDialog
        open={Boolean(setToDelete)}
        onClose={() => setSetToDelete(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Delete flashcard set?"
        description="All cards in this set will be permanently removed. This can't be undone."
        confirmLabel="Delete set"
      />
    </>
  );
};

export default FlashcardManager;
