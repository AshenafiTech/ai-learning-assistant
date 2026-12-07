import React from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { FileText, Layers, ListChecks, Flame, Upload, ArrowRight, ChevronRight } from "lucide-react";

import progressService from "../../services/progressService";
import { queryKeys } from "../../lib/queryClient";
import { timeAgo } from "../../lib/format";
import { useAuth } from "../../context/AuthContext";
import { Badge, Button, Card, CardHeader, ErrorState, PageHeader, Skeleton } from "../../components/ui";
import StatCard from "../../components/dashboard/StatCard";
import Onboarding from "../../components/dashboard/Onboarding";
import PrepDashboardCard from "../../components/prep/PrepDashboardCard";
import SuggestedTopics from "../../components/library/SuggestedTopics";
import TodayReviewCard from "../../components/dashboard/TodayReviewCard";

const greetingKey = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "greeting.morning";
  if (hour < 18) return "greeting.afternoon";
  return "greeting.evening";
};

const DashboardSkeleton = () => (
  <div className="space-y-6" aria-hidden="true">
    <Skeleton className="h-28 w-full" />
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-32" />
      ))}
    </div>
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Skeleton className="h-64" />
      <Skeleton className="h-64" />
    </div>
  </div>
);

/** Card highlighting the most recently opened document. */
const ContinueCard = ({ document }) => {
  const { t } = useTranslation("dashboard");
  return (
    <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="flex min-w-0 items-start gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-text">
          <FileText className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-subtle">{t("continue.eyebrow")}</p>
          <h2 className="mt-0.5 truncate text-lg font-semibold text-fg" title={document.title}>
            {document.title}
          </h2>
          {document.lastAccessed && (
            <p className="text-sm text-muted">{t("continue.lastOpened", { time: timeAgo(document.lastAccessed) })}</p>
          )}
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button as={Link} to="/documents" variant="secondary">
          {t("continue.browse")}
        </Button>
        <Button as={Link} to={`/documents/${document._id}`} rightIcon={ArrowRight}>
          {t("continue.action")}
        </Button>
      </div>
    </Card>
  );
};

const ListRow = ({ to, title, meta, trailing }) => (
  <li>
    <Link
      to={to}
      className="flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-surface-2"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-fg">{title}</p>
        {meta && <p className="truncate text-xs text-subtle">{meta}</p>}
      </div>
      {trailing}
      <ChevronRight className="size-4 shrink-0 text-subtle" aria-hidden="true" />
    </Link>
  </li>
);

const DashboardPage = () => {
  const { t } = useTranslation("dashboard");
  const { user } = useAuth();
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: progressService.getDashboardData,
  });

  const name = user?.username || "";

  if (isPending) {
    return (
      <>
        <PageHeader title={t(greetingKey(), { name })} description={t("subtitle")} />
        <DashboardSkeleton />
      </>
    );
  }

  if (isError) {
    return (
      <>
        <PageHeader title={t(greetingKey(), { name })} />
        <ErrorState title={t("error")} message={error?.message} onRetry={() => refetch()} />
      </>
    );
  }

  const overview = data?.overview || {};
  const recentDocuments = data?.recentActivities?.documents || [];
  const recentQuizzes = data?.recentActivities?.quizzes || [];

  if (!overview.totalDocuments) {
    return (
      <div className="space-y-6">
        <PrepDashboardCard />
        <Onboarding name={name} />
      </div>
    );
  }

  const lastOpened = [...recentDocuments]
    .filter((d) => d.status !== "failed")
    .sort((a, b) => new Date(b.lastAccessed || 0) - new Date(a.lastAccessed || 0))[0];

  const streak = overview.studyStreak || 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t(greetingKey(), { name })}
        description={t("subtitle")}
        actions={
          <Button as={Link} to="/documents?upload=1" leftIcon={Upload}>
            {t("uploadPdf")}
          </Button>
        }
      />

      <PrepDashboardCard />
      <TodayReviewCard review={data?.review} />
      {lastOpened && <ContinueCard document={lastOpened} />}

      <section aria-label={t("stats.documents")} className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          to="/documents"
          icon={FileText}
          label={t("stats.documents")}
          value={overview.totalDocuments}
          hint={t("stats.documentsHint")}
        />
        <StatCard
          to="/flashcards"
          icon={Layers}
          tone="info"
          label={t("stats.flashcards")}
          value={overview.totalFlashcards || 0}
          hint={
            overview.totalFlashcards
              ? t("stats.flashcardsHint", { reviewed: overview.reviewedFlashcards || 0, total: overview.totalFlashcards })
              : t("stats.flashcardsHintEmpty")
          }
        />
        <StatCard
          to="/quizzes"
          icon={ListChecks}
          tone="success"
          label={t("stats.quizzes")}
          value={t("stats.quizzesValue", { completed: overview.completedQuizzes || 0, total: overview.totalQuizzes || 0 })}
          hint={
            overview.completedQuizzes
              ? t("stats.quizzesHint", { score: overview.averageScore || 0 })
              : t("stats.quizzesHintEmpty")
          }
        />
        <StatCard
          to={lastOpened ? `/documents/${lastOpened._id}` : "/documents"}
          icon={Flame}
          tone="warning"
          label={t("stats.streak")}
          value={t("stats.streakValue", { count: streak })}
          hint={streak ? t("stats.streakHintActive") : t("stats.streakHintNone")}
        />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-4 sm:p-5">
          <CardHeader
            title={t("recentDocuments.title")}
            action={
              <Button as={Link} to="/documents" variant="ghost" size="sm">
                {t("viewAll")}
              </Button>
            }
            className="mb-2 px-1"
          />
          {recentDocuments.length ? (
            <ul className="-mx-1">
              {recentDocuments.map((doc) => (
                <ListRow
                  key={doc._id}
                  to={`/documents/${doc._id}`}
                  title={doc.title}
                  meta={doc.lastAccessed ? t("recentDocuments.opened", { time: timeAgo(doc.lastAccessed) }) : doc.fileName}
                  trailing={
                    doc.status === "failed" ? <Badge tone="danger">{t("recentDocuments.failed")}</Badge> : null
                  }
                />
              ))}
            </ul>
          ) : (
            <p className="px-1 py-6 text-sm text-muted">{t("recentDocuments.empty")}</p>
          )}
        </Card>

        <Card className="p-4 sm:p-5">
          <CardHeader
            title={t("recentQuizzes.title")}
            action={
              <Button as={Link} to="/quizzes" variant="ghost" size="sm">
                {t("viewAll")}
              </Button>
            }
            className="mb-2 px-1"
          />
          {recentQuizzes.length ? (
            <ul className="-mx-1">
              {recentQuizzes.map((quiz) => {
                const done = Boolean(quiz.completedAt);
                const questions = t("recentQuizzes.questions", { count: quiz.totalQuestions || 0 });
                const when = done
                  ? t("recentQuizzes.completedOn", { time: timeAgo(quiz.completedAt) })
                  : t("recentQuizzes.createdOn", { time: timeAgo(quiz.createdAt) });
                return (
                  <ListRow
                    key={quiz._id}
                    to={done ? `/quizzes/${quiz._id}/results` : `/quizzes/${quiz._id}`}
                    title={quiz.title}
                    meta={`${questions} · ${when}`}
                    trailing={
                      done ? (
                        <Badge tone={quiz.score >= 70 ? "success" : quiz.score >= 40 ? "warning" : "danger"}>
                          {t("recentQuizzes.score", { score: quiz.score })}
                        </Badge>
                      ) : (
                        <Badge>{t("recentQuizzes.notStarted")}</Badge>
                      )
                    }
                  />
                );
              })}
            </ul>
          ) : (
            <p className="px-1 py-6 text-sm text-muted">{t("recentQuizzes.empty")}</p>
          )}
        </Card>
      </div>

      <SuggestedTopics className="mt-8" />
    </div>
  );
};

export default DashboardPage;
