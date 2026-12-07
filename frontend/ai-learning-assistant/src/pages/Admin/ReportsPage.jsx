import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Check, CheckCircle2, Flag, RotateCcw, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import adminService from "../../services/adminService";
import { queryKeys } from "../../lib/queryClient";
import { timeAgo } from "../../lib/format";
import { cn } from "../../lib/cn";
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton } from "../../components/ui";
import { QuestionImage } from "../../components/prep/RoadSign";
import NotFoundPage from "../NotFoundPage";

const STATUSES = ["open", "fixed", "dismissed"];
const REASONS = ["wrong_answer", "unclear", "translation", "other"];
const REASON_TONE = { wrong_answer: "danger", unclear: "warning", translation: "info", other: "neutral" };

/** One row of filter buttons (like the department picker's fields). */
const Pills = ({ label, value, options, onChange }) => (
  <div role="group" aria-label={label} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 custom-scrollbar">
    {options.map((option) => (
      <button
        key={option.value || "all"}
        type="button"
        aria-pressed={value === option.value}
        onClick={() => onChange(option.value)}
        className={cn(
          "h-9 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/40",
          value === option.value ? "border-fg bg-fg text-bg" : "border-border bg-surface text-fg hover:border-border-strong"
        )}
      >
        {option.label}
      </button>
    ))}
  </div>
);

/** Text in every language it's written in, each labelled. */
const Texts = ({ value, className }) => (
  <div className={cn("space-y-1", className)}>
    {["en", "am"]
      .filter((lang) => value?.[lang])
      .map((lang) => (
        <p key={lang} lang={lang} className="flex gap-2">
          <span className="mt-0.5 w-6 shrink-0 text-[11px] font-bold uppercase text-subtle">{lang}</span>
          <span className="min-w-0 whitespace-pre-line">{value[lang]}</span>
        </p>
      ))}
  </div>
);

const QuestionReports = ({ item, status, lang }) => {
  const { t } = useTranslation("admin");
  const queryClient = useQueryClient();
  const q = item.question;
  const update = useMutation({
    mutationFn: (next) => adminService.setQuestionStatus({ track: item.track, questionId: item.questionId, from: status, status: next }),
    onSuccess: (result, next) => {
      toast.success(t(`done.${next}`, { count: result.updated }));
      queryClient.invalidateQueries({ queryKey: queryKeys.adminReports() });
    },
    onError: (error) => toast.error(error?.message || t("updateFailed")),
  });
  const pick = (value) => value?.[lang] || value?.en || "";

  return (
    <Card as="article" className="p-5" aria-labelledby={`q-${item.track}-${item.questionId}`}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-subtle">
        <span className="font-semibold text-muted">{pick(item.trackTitle) || item.track}</span>
        {q?.unit && <span>· {pick(q.unit.title)}</span>}
        {q?.skill && <span>· {pick(q.skill.title)}</span>}
        <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-muted">{item.questionId}</code>
        <Badge tone="primary" className="ml-auto">
          {t("reportCount", { count: item.count })}
        </Badge>
      </div>

      {q ? (
        <>
          {q.image && <QuestionImage name={q.image} size={100} className="mt-3 py-3" />}
          <h2 id={`q-${item.track}-${item.questionId}`} className="mt-3 font-semibold leading-snug text-fg">
            <Texts value={q.question} />
          </h2>
          <ul className="mt-3 space-y-1.5" aria-label={t("options")}>
            {q.options.map((option, i) => (
              <li
                key={i}
                className={cn(
                  "flex gap-2 rounded-lg border px-3 py-2 text-sm",
                  option.correct ? "border-success/40 bg-success-soft" : "border-border"
                )}
              >
                {option.correct ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-label={t("correct")} />
                ) : (
                  <span className="size-4 shrink-0" aria-hidden="true" />
                )}
                <Texts value={option.text} className="min-w-0 flex-1" />
              </li>
            ))}
          </ul>
          <div className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-subtle">{t("explanation")}</p>
            <Texts value={q.explanation} />
          </div>
        </>
      ) : (
        <p id={`q-${item.track}-${item.questionId}`} className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-sm text-fg">
          {t("removed")}
        </p>
      )}

      <h3 className="mt-4 text-sm font-semibold text-fg">{t("whatStudentsSaid")}</h3>
      <ul className="mt-2 divide-y divide-border">
        {item.reports.map((report) => (
          <li key={report.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2 text-sm">
            <Badge tone={REASON_TONE[report.reason] || "neutral"}>{t(`prep:player.reportReasons.${report.reason}`)}</Badge>
            <span className="min-w-0 flex-1 text-fg">{report.note ? `“${report.note}”` : <span className="text-subtle">{t("noNote")}</span>}</span>
            <span className="text-xs text-subtle">
              {t("reportMeta", { language: t(`languages.${report.language}`), when: timeAgo(report.updatedAt) })}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-4 flex flex-wrap gap-2">
        {status === "open" ? (
          <>
            <Button size="sm" leftIcon={Check} loading={update.isPending && update.variables === "fixed"} disabled={update.isPending} onClick={() => update.mutate("fixed")}>
              {t("markFixed")}
            </Button>
            <Button size="sm" variant="secondary" leftIcon={X} loading={update.isPending && update.variables === "dismissed"} disabled={update.isPending} onClick={() => update.mutate("dismissed")}>
              {t("dismiss")}
            </Button>
          </>
        ) : (
          <Button size="sm" variant="secondary" leftIcon={RotateCcw} loading={update.isPending} onClick={() => update.mutate("open")}>
            {t("reopen")}
          </Button>
        )}
      </div>
    </Card>
  );
};

/** /admin/reports — what students reported about exam prep questions, grouped by question. */
const ReportsPage = () => {
  const { t, i18n } = useTranslation("admin");
  const lang = i18n.language === "am" ? "am" : "en";
  const { user } = useAuth();
  const [status, setStatus] = useState("open");
  const [track, setTrack] = useState(null);
  const [reason, setReason] = useState(null);
  const filters = { status, track, reason };
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: queryKeys.adminReports(filters),
    queryFn: () => adminService.listReports(filters),
    enabled: Boolean(user?.isAdmin),
    placeholderData: keepPreviousData,
  });

  // The API refuses everyone else too; this just avoids showing an empty admin page
  if (!user?.isAdmin) return <NotFoundPage />;

  const tracks = data?.tracks || [];
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("title")} description={t("subtitle")} />

      <div className="space-y-2">
        <Pills
          label={t("filters.status")}
          value={status}
          onChange={setStatus}
          options={STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))}
        />
        <Pills
          label={t("filters.track")}
          value={track}
          onChange={setTrack}
          options={[
            { value: null, label: t("filters.allTracks") },
            ...tracks.map((tr) => ({ value: tr.id, label: tr.open ? `${tr.title[lang] || tr.title.en} (${tr.open})` : tr.title[lang] || tr.title.en })),
          ]}
        />
        <Pills
          label={t("filters.reason")}
          value={reason}
          onChange={setReason}
          options={[{ value: null, label: t("filters.allReasons") }, ...REASONS.map((r) => ({ value: r, label: t(`prep:player.reportReasons.${r}`) }))]}
        />
      </div>

      <div className="mt-5">
        {isPending ? (
          <div className="space-y-3" aria-busy="true">
            <Skeleton className="h-64" />
            <Skeleton className="h-64" />
          </div>
        ) : isError ? (
          <ErrorState title={t("error")} onRetry={refetch} />
        ) : data.questions.length === 0 ? (
          <EmptyState icon={Flag} title={t(`empty.${status}`)} description={t("emptyHint")} />
        ) : (
          <>
            <p className="mb-3 text-sm text-muted">{t("questionCount", { count: data.questions.length })}</p>
            <div className="space-y-4">
              {data.questions.map((item) => (
                <QuestionReports key={`${item.track}:${item.questionId}`} item={item} status={status} lang={lang} />
              ))}
            </div>
            {data.truncated && <p className="mt-4 text-center text-sm text-muted">{t("truncated")}</p>}
          </>
        )}
      </div>
    </div>
  );
};

export default ReportsPage;
