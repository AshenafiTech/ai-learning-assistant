import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { Brain, Plus, Sparkles } from "lucide-react";
import flashcardService from "../../services/flashcardService";
import aiService from "../../services/aiService";
import { queryKeys } from "../../lib/queryClient";
import { formatDate, timeAgo } from "../../lib/format";
import { Button, ConfirmDialog, EmptyState, ErrorState, Skeleton } from "../ui";
import DeckCard from "./DeckCard";
import DeckEditorDialog from "./DeckEditorDialog";

/** A deck's own title (e.g. missed quiz questions), else "Set from Dec 2, 2026", numbered when several share a date. */
const deckNames = (sets, t) => {
  const dates = sets.map((set) => formatDate(set.createdAt));
  return sets.map((set, index) => {
    if (set.title) return set.title;
    const date = dates[index];
    const sameDay = dates.filter((d) => d === date).length;
    if (sameDay < 2) return t("deck.name", { date });
    // Number oldest-first within the day (sets arrive newest first)
    const n = dates.slice(index).filter((d) => d === date).length;
    return t("deck.nameNumbered", { date, n });
  });
};

/** The document's "Study Flashcards" tab: its decks, with review, browse, edit and delete. */
const FlashcardManager = ({ documentId }) => {
  const { t } = useTranslation("flashcards");
  const queryClient = useQueryClient();
  const setsKey = queryKeys.flashcardsForDocument(documentId);

  const [generating, setGenerating] = useState(false);
  const [setToDelete, setSetToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [editingId, setEditingId] = useState(null);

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

  const names = deckNames(sets, t);
  const editingDeck = sets.find((set) => set._id === editingId) || null;

  // Other screens show counts derived from flashcard sets and review schedules
  const invalidateRelated = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.flashcardSets });
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    queryClient.invalidateQueries({ queryKey: queryKeys.documents });
    queryClient.invalidateQueries({ queryKey: ["review"] });
  };

  const handleGenerateFlashcards = async () => {
    setGenerating(true);
    try {
      await aiService.generateFlashcards(documentId);
      toast.success(t("manager.generated"));
      await refetch();
      invalidateRelated();
    } catch (error) {
      toast.error(error?.message || t("manager.generateFailed"));
    } finally {
      setGenerating(false);
      queryClient.invalidateQueries({ queryKey: queryKeys.usage });
    }
  };

  const handleConfirmDelete = async () => {
    if (!setToDelete) return;
    setDeleting(true);
    try {
      await flashcardService.deleteFlashcardSet(setToDelete._id);
      toast.success(t("delete.success"));
      queryClient.setQueryData(setsKey, (old = []) => old.filter((s) => s._id !== setToDelete._id));
      invalidateRelated();
      setSetToDelete(null);
    } catch (error) {
      toast.error(error?.message || t("common:errors.generic"));
    } finally {
      setDeleting(false);
    }
  };

  let content;
  if (isLoading) {
    content = (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label={t("manager.loading")}>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-56" />
        ))}
      </div>
    );
  } else if (isError) {
    content = <ErrorState title={t("manager.loadError")} onRetry={refetch} />;
  } else if (sets.length === 0) {
    content = (
      <EmptyState
        icon={Brain}
        title={t("manager.emptyTitle")}
        description={t("manager.emptyDescription")}
        action={
          <Button leftIcon={Sparkles} loading={generating} onClick={handleGenerateFlashcards}>
            {generating ? t("manager.generating") : t("manager.generate")}
          </Button>
        }
      />
    );
  } else {
    content = (
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="text-lg font-semibold text-fg">{t("manager.title")}</h3>
            <p className="mt-0.5 text-sm text-muted">{t("manager.count", { count: sets.length })}</p>
          </div>
          <Button leftIcon={Plus} loading={generating} onClick={handleGenerateFlashcards}>
            {generating ? t("manager.generating") : t("manager.generateNew")}
          </Button>
        </div>

        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sets.map((set, index) => (
            <li key={set._id}>
              <DeckCard
                deck={set}
                title={names[index]}
                subtitle={t("set.created", { time: timeAgo(set.createdAt) })}
                documentId={documentId}
                onEdit={(deck) => setEditingId(deck._id)}
                onDelete={setSetToDelete}
              />
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <>
      {content}

      <DeckEditorDialog
        open={Boolean(editingDeck)}
        onClose={() => setEditingId(null)}
        deck={editingDeck}
        title={editingDeck ? names[sets.indexOf(editingDeck)] : ""}
      />

      <ConfirmDialog
        open={Boolean(setToDelete)}
        onClose={() => setSetToDelete(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title={t("manager.deleteTitle")}
        description={t("manager.deleteDescription")}
        confirmLabel={t("delete.confirm")}
      />
    </>
  );
};

export default FlashcardManager;
