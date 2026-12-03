import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Library, Search } from "lucide-react";
import libraryService from "../../services/libraryService";
import { queryKeys } from "../../lib/queryClient";
import { cn } from "../../lib/cn";
import { EmptyState, ErrorState, Field, PageHeader, Skeleton } from "../../components/ui";
import TopicCard from "../../components/library/TopicCard";
import useAddedTopics from "../../hooks/useAddedTopics";

const AUDIENCES = ["all", "high-school", "university", "general"];

/** Browse ready-made topics by level, subject and search (works signed in or out). */
const LibraryPage = () => {
  const { t, i18n } = useTranslation("library");
  const [searchParams, setSearchParams] = useSearchParams();

  // Filters live in local state (instant, no lost keystrokes) and are mirrored into the URL
  // so a filtered view can be shared or reloaded.
  const [filters, setFilters] = useState(() => ({
    audience: AUDIENCES.includes(searchParams.get("level")) ? searchParams.get("level") : "all",
    subject: searchParams.get("subject") || "",
    query: searchParams.get("q") || "",
  }));
  const { audience, subject, query } = filters;

  useEffect(() => {
    const next = new URLSearchParams();
    if (audience !== "all") next.set("level", audience);
    if (subject) next.set("subject", subject);
    if (query) next.set("q", query);
    setSearchParams(next, { replace: true });
  }, [audience, subject, query, setSearchParams]);

  const setAudience = (value) => setFilters((f) => ({ ...f, audience: value, subject: "" }));
  const setSubject = (value) => setFilters((f) => ({ ...f, subject: value }));
  const setQuery = (value) => setFilters((f) => ({ ...f, query: value }));

  // Fetch the whole (small) catalogue once per language; filter on the client for instant results
  const params = { lang: i18n.language };
  const added = useAddedTopics();
  const { data: topics = [], isPending, isError, error, refetch } = useQuery({
    queryKey: queryKeys.library(params),
    queryFn: () => libraryService.listTopics(params),
    select: (body) => body?.data || [],
    staleTime: 10 * 60 * 1000,
  });

  const byAudience = useMemo(
    () => (audience === "all" ? topics : topics.filter((topic) => topic.audience === audience)),
    [topics, audience]
  );
  const subjects = useMemo(() => [...new Set(byAudience.map((topic) => topic.subject))], [byAudience]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return byAudience
      .filter((topic) => !subject || topic.subject === subject)
      .filter((topic) => !q || [topic.title, topic.subject, topic.summary].some((s) => s?.toLowerCase().includes(q)));
  }, [byAudience, subject, query]);

  return (
    <div>
      <PageHeader title={t("title")} description={t("description")} />

      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div role="group" aria-label={t("audiences.label")} className="-mx-1 overflow-x-auto px-1 custom-scrollbar">
          <div className="inline-flex w-max rounded-lg border border-border bg-surface-2 p-1">
          {AUDIENCES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={audience === value}
              onClick={() => setAudience(value)}
              className={cn(
                "whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors pointer-coarse:py-2",
                audience === value ? "bg-surface text-fg shadow-xs" : "text-muted hover:text-fg"
              )}
            >
              {t(`audiences.${value}`)}
            </button>
          ))}
          </div>
        </div>
        <Field
          label={t("searchLabel")}
          labelHidden
          icon={Search}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("searchPlaceholder")}
          className="w-full lg:w-80"
        />
      </div>

      {subjects.length > 1 && (
        // One scrollable row on phones, wrapping on larger screens
        <div
          role="group"
          aria-label={t("subjects.label")}
          className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 custom-scrollbar sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
        >
          {["", ...subjects].map((value) => (
            <button
              key={value || "all"}
              type="button"
              aria-pressed={subject === value}
              onClick={() => setSubject(value)}
              className={cn(
                "shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-sm transition-colors pointer-coarse:py-1.5",
                subject === value
                  ? "border-primary bg-primary-soft text-primary-text"
                  : "border-border bg-surface text-muted hover:border-border-strong hover:text-fg"
              )}
            >
              {value || t("subjects.all")}
            </button>
          ))}
        </div>
      )}

      {isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-44" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState title={t("error")} message={error?.message} onRetry={() => refetch()} />
      ) : visible.length === 0 ? (
        <EmptyState icon={Library} title={t("empty.title")} description={t("empty.description")} />
      ) : (
        <>
          <p className="mb-3 text-sm text-subtle" aria-live="polite">
            {t("count", { count: visible.length })}
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((topic) => (
              <TopicCard key={topic.slug} topic={topic} added={added.has(topic.slug)} />
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default LibraryPage;
