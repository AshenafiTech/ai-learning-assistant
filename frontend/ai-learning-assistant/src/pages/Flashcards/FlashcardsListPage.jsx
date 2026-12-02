import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { Layers, Star, CheckCircle2, ArrowRight, FileText, Trash2 } from "lucide-react";

import flashcardService from "../../services/flashcardService";
import { queryKeys } from "../../lib/queryClient";
import { timeAgo } from "../../lib/format";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Menu,
  PageHeader,
  Progress,
  Skeleton,
} from "../../components/ui";

const documentOf = (set) => (set.documentId && typeof set.documentId === "object" ? set.documentId : null);

const SetCard = ({ set, onDelete }) => {
  const { t } = useTranslation("flashcards");
  const doc = documentOf(set);
  const cards = set.cards || [];
  const reviewed = cards.filter((c) => c.reviewCount > 0).length;
  const starred = cards.filter((c) => c.isStarred).length;
  const percent = cards.length ? Math.round((reviewed / cards.length) * 100) : 0;
  const title = doc?.title || t("set.deletedDocument");

  return (
    <Card as="article" className="relative flex h-full flex-col p-4">
      <div className="flex items-start gap-3 pr-8">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-info-soft text-info">
          <Layers className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-fg" title={title}>
            {title}
          </h3>
          <p className="mt-0.5 text-xs text-subtle">{t("set.created", { time: timeAgo(set.createdAt) })}</p>
        </div>
      </div>

      <div className="absolute right-2 top-2">
        <Menu
          label={t("set.menuLabel", { title })}
          items={[{ label: t("common:actions.delete"), icon: Trash2, tone: "danger", onClick: () => onDelete(set) }]}
        />
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        <Badge>{t("set.cards", { count: cards.length })}</Badge>
        <Badge tone="success" icon={CheckCircle2}>
          {t("set.reviewed", { count: reviewed })}
        </Badge>
        {starred > 0 && (
          <Badge tone="warning" icon={Star}>
            {t("set.starred", { count: starred })}
          </Badge>
        )}
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex justify-between text-xs text-muted">
          <span>{t("set.progress")}</span>
          <span className="tabular-nums">{percent}%</span>
        </div>
        <Progress value={percent} tone="success" label={t("set.progressLabel", { percent })} />
      </div>

      <div className="mt-auto pt-4">
        {doc ? (
          <Button
            as={Link}
            to={`/documents/${doc._id}/flashcards?set=${set._id}`}
            variant="soft"
            fullWidth
            rightIcon={ArrowRight}
          >
            {t("set.study")}
          </Button>
        ) : (
          <p className="text-center text-xs text-subtle">{t("set.documentGone")}</p>
        )}
      </div>
    </Card>
  );
};

const FlashcardsListPage = () => {
  const { t } = useTranslation("flashcards");
  const queryClient = useQueryClient();
  const [toDelete, setToDelete] = useState(null);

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
      for (const key of [queryKeys.flashcardSets, queryKeys.dashboard, queryKeys.documents]) {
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
        {sets.map((set) => (
          <li key={set._id}>
            <SetCard set={set} onDelete={setToDelete} />
          </li>
        ))}
      </ul>
    );
  }

  const deleteCount = toDelete?.cards?.length || 0;

  return (
    <div>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          !isPending && sets.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              <Badge>{t("summary.sets", { count: sets.length })}</Badge>
              <Badge tone="info">{t("summary.cards", { count: totalCards })}</Badge>
              <Badge tone="success">{t("summary.reviewed", { count: reviewedCards })}</Badge>
            </div>
          ) : null
        }
      />
      {content}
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
