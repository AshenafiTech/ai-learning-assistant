import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { Brain, FileText, Layers } from "lucide-react";

import flashcardService from "../../services/flashcardService";
import reviewService from "../../services/reviewService";
import { queryKeys } from "../../lib/queryClient";
import { formatDate } from "../../lib/format";
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from "../../components/ui";
import DeckCard from "../../components/flashcards/DeckCard";
import DeckEditorDialog from "../../components/flashcards/DeckEditorDialog";

const documentOf = (set) => (set.documentId && typeof set.documentId === "object" ? set.documentId : null);

// The card already shows the document's title, so a library deck named "<document> — Flashcards"
// only needs "Flashcards · <date>" underneath (decks made from a quiz keep their full name)
const deckSubtitle = (set, documentTitle, t) => {
  const date = formatDate(set.createdAt);
  if (!set.title) return t("deck.name", { date });
  const prefix = documentTitle ? `${documentTitle} — ` : null;
  const name = prefix && !set.sourceQuizId && set.title.startsWith(prefix) ? set.title.slice(prefix.length) : set.title;
  return `${name} · ${date}`;
};

const FlashcardsListPage = () => {
  const { t } = useTranslation("flashcards");
  const queryClient = useQueryClient();
  const [toDelete, setToDelete] = useState(null);
  const [editingId, setEditingId] = useState(null);

  // Total due + new cards (within today's new-card allowance) for "Review all"
  const { data: stats } = useQuery({ queryKey: queryKeys.reviewStats, queryFn: reviewService.getStats });

  const { data: sets = [], isPending, isError, error, refetch } = useQuery({
    queryKey: queryKeys.flashcardSets,
    queryFn: flashcardService.getAllFlashcardSets,
    select: (body) => (Array.isArray(body?.data) ? body.data : []),
  });

  const deleteMutation = useMutation({
    mutationFn: (set) => flashcardService.deleteFlashcardSet(set._id),
    onSuccess: () => {
      toast.success(t("delete.success"));
      setToDelete(null);
      for (const key of [queryKeys.flashcardSets, queryKeys.dashboard, queryKeys.documents, ["review"]]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
    },
    onError: (err) => toast.error(err?.message || t("common:errors.generic")),
  });

  const totalCards = sets.reduce((sum, s) => sum + (s.cards?.length || 0), 0);
  const reviewedCards = sets.reduce((sum, s) => sum + (s.cards || []).filter((c) => c.reviewCount > 0).length, 0);

  let content;
  if (isPending) {
    content = (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-56" />
        ))}
      </div>
    );
  } else if (isError) {
    content = <ErrorState title={t("error")} message={error?.message} onRetry={() => refetch()} />;
  } else if (sets.length === 0) {
    content = (
      <EmptyState
        icon={Layers}
        title={t("empty.title")}
        description={t("empty.description")}
        action={
          <Button as={Link} to="/documents" leftIcon={FileText}>
            {t("empty.action")}
          </Button>
        }
      />
    );
  } else {
    content = (
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sets.map((set) => {
          const doc = documentOf(set);
          return (
            <li key={set._id}>
              <DeckCard
                deck={set}
                title={doc?.title || t("set.deletedDocument")}
                subtitle={deckSubtitle(set, doc?.title, t)}
                documentId={doc?._id}
                onEdit={(deck) => setEditingId(deck._id)}
                onDelete={setToDelete}
              />
            </li>
          );
        })}
      </ul>
    );
  }

  const deleteCount = toDelete?.cards?.length || 0;
  const editingDeck = sets.find((set) => set._id === editingId) || null;

  return (
    <div>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          !isPending && sets.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-1.5">
                <Badge>{t("summary.sets", { count: sets.length })}</Badge>
                <Badge tone="info">{t("summary.cards", { count: totalCards })}</Badge>
                <Badge tone="success">{t("summary.reviewed", { count: reviewedCards })}</Badge>
              </div>
              {stats?.toStudyNow > 0 && (
                <Button as={Link} to="/review" leftIcon={Brain}>
                  {t("list.reviewAll", { count: stats.toStudyNow })}
                </Button>
              )}
            </div>
          ) : null
        }
      />
      {content}
      <DeckEditorDialog
        open={Boolean(editingDeck)}
        onClose={() => setEditingId(null)}
        deck={editingDeck}
        title={documentOf(editingDeck || {})?.title || t("set.deletedDocument")}
      />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => !deleteMutation.isPending && setToDelete(null)}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete)}
        loading={deleteMutation.isPending}
        title={t("delete.title")}
        description={t("delete.description", {
          count: deleteCount,
          title: documentOf(toDelete || {})?.title || t("set.deletedDocument"),
        })}
        confirmLabel={t("delete.confirm")}
      />
    </div>
  );
};

export default FlashcardsListPage;
