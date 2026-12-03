import React, { lazy, Suspense, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { ArrowLeft, BookOpenCheck, Clock, ExternalLink, Layers, ListChecks, MessageSquare, Sparkles } from "lucide-react";
import libraryService from "../../services/libraryService";
import { useAuth } from "../../context/AuthContext";
import useAddedTopics from "../../hooks/useAddedTopics";
import { queryKeys } from "../../lib/queryClient";
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton } from "../../components/ui";

const Markdown = lazy(() => import("../../components/ui/Markdown"));

const AUDIENCE_TONE = { "high-school": "info", university: "primary", general: "success" };

/** A flashcard preview that reveals its answer on click. */
const SampleCard = ({ card }) => {
  const { t } = useTranslation("library");
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-border bg-surface-2/60 p-4">
      <p className="text-sm font-medium text-fg">{card.question}</p>
      {open ? (
        <p className="mt-2 text-sm text-muted">{card.answer}</p>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="mt-2 text-sm font-medium text-primary-text hover:underline">
          {t("topic.showAnswer")}
        </button>
      )}
    </div>
  );
};

const LibraryTopicPage = () => {
  const { slug } = useParams();
  const { t, i18n } = useTranslation("library");
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: topic, isPending, isError, error, refetch } = useQuery({
    queryKey: queryKeys.libraryTopic(slug, i18n.language),
    queryFn: () => libraryService.getTopic(slug, i18n.language),
    staleTime: 10 * 60 * 1000,
    retry: (count, err) => err?.status !== 404 && count < 2,
  });

  const start = useMutation({
    mutationFn: () => libraryService.addTopic(slug),
    onSuccess: ({ documentId, created }) => {
      toast.success(created ? t("topic.added") : t("topic.opened"));
      for (const key of [queryKeys.documents, queryKeys.dashboard, queryKeys.flashcardSets, queryKeys.quizzes]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
      navigate(`/documents/${documentId}?tab=content`);
    },
    onError: (err) => toast.error(err?.message || t("common:errors.generic")),
  });

  // Already in the user's documents: go straight to it
  const addedDocumentId = useAddedTopics().get(slug);
  const onStart = () => {
    if (addedDocumentId) navigate(`/documents/${addedDocumentId}?tab=content`);
    else if (isAuthenticated) start.mutate();
    else navigate("/register", { state: { from: `/library/${slug}` } });
  };

  if (isPending) {
    return (
      <div className="mx-auto max-w-3xl space-y-4" aria-hidden="true">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-24" />
        <Skeleton className="h-96" />
      </div>
    );
  }
  if (isError) {
    return error?.status === 404 ? (
      <EmptyState
        title={t("topic.notFound")}
        action={<Button as={Link} to="/library" variant="secondary">{t("topic.back")}</Button>}
      />
    ) : (
      <ErrorState title={t("topic.error")} message={error?.message} onRetry={() => refetch()} />
    );
  }

  const startButton = (
    <Button size="lg" onClick={onStart} loading={start.isPending} leftIcon={Sparkles} className="w-full sm:w-auto">
      {addedDocumentId
        ? t("topic.continue")
        : isAuthenticated
          ? start.isPending
            ? t("topic.starting")
            : t("topic.start")
          : t("topic.signUpToStart")}
    </Button>
  );

  return (
    <article className="mx-auto max-w-3xl">
      <Link to="/library" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("topic.back")}
      </Link>

      <header>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={AUDIENCE_TONE[topic.audience]}>{t(`audiences.${topic.audience}`)}</Badge>
          <span className="text-sm text-subtle">{topic.subject}</span>
          <span className="inline-flex items-center gap-1 text-sm text-subtle">
            <Clock className="size-3.5" aria-hidden="true" />
            {t("minutes", { count: topic.estimatedMinutes })}
          </span>
        </div>
        <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-fg sm:text-4xl">{topic.title}</h1>
        <p className="mt-3 text-base leading-relaxed text-muted">{topic.summary}</p>
        <div className="mt-6">{startButton}</div>
      </header>

      <Card className="mt-8 p-5">
        <h2 className="text-sm font-semibold text-fg">{t("topic.includesTitle")}</h2>
        <ul className="mt-3 grid gap-2.5 text-sm text-muted sm:grid-cols-2">
          <li className="flex items-center gap-2"><BookOpenCheck className="size-4 text-primary-text" aria-hidden="true" />{t("topic.includeNotes")}</li>
          <li className="flex items-center gap-2"><Layers className="size-4 text-primary-text" aria-hidden="true" />{t("topic.includeCards", { count: topic.cardCount })}</li>
          <li className="flex items-center gap-2"><ListChecks className="size-4 text-primary-text" aria-hidden="true" />{t("topic.includeQuiz", { count: topic.questionCount })}</li>
          <li className="flex items-center gap-2"><MessageSquare className="size-4 text-primary-text" aria-hidden="true" />{t("topic.includeAi")}</li>
        </ul>
      </Card>

      {topic.sampleCards?.length > 0 && (
        <section aria-labelledby="sample-cards" className="mt-8">
          <h2 id="sample-cards" className="mb-3 text-base font-semibold text-fg">{t("topic.sampleCardsTitle")}</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {topic.sampleCards.map((card) => (
              <SampleCard key={card.question} card={card} />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="notes" className="mt-8">
        <h2 id="notes" className="mb-3 text-base font-semibold text-fg">{t("topic.notesTitle")}</h2>
        <Card className="p-5 sm:p-7">
          <Suspense fallback={<Skeleton className="h-64" />}>
            <Markdown className="prose-base">{topic.notes}</Markdown>
          </Suspense>
        </Card>
      </section>

      <div className="mt-8 flex justify-center">{startButton}</div>

      <footer className="mt-10 border-t border-border pt-5 text-xs leading-relaxed text-subtle">
        <h2 className="mb-1 font-semibold text-muted">{t("topic.sourceTitle")}</h2>
        <p>
          {t("topic.source", { title: topic.source.title, publisher: topic.source.publisher, license: topic.source.license })}{" "}
          <a href={topic.source.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 underline underline-offset-2 hover:text-fg">
            {topic.source.publisher}
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
          {" · "}
          <a href={topic.source.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-fg">
            {topic.source.license}
          </a>
        </p>
      </footer>
    </article>
  );
};

export default LibraryTopicPage;
