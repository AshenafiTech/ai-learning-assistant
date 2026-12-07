import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronDown } from "lucide-react";

/** "p. 3": opens the document at that page (Document tab). */
export const PageLink = ({ page }) => {
  const { t } = useTranslation("tools");
  if (!page) return null;
  return (
    <Link
      to={{ search: `?tab=content&page=${page}` }}
      className="ml-1.5 inline-flex shrink-0 rounded bg-surface-2 px-1.5 text-xs font-medium text-primary-text tabular-nums hover:underline"
      aria-label={t("pageLink", { page })}
    >
      {t("pageShort", { page })}
    </Link>
  );
};

const Section = ({ title, children }) => (
  <section className="mt-5 first:mt-0">
    <h4 className="mb-2 text-sm font-semibold uppercase tracking-wide text-subtle">{title}</h4>
    {children}
  </section>
);

/**
 * Study guide: overview, key terms, main ideas and likely exam questions (answers hidden until
 * opened, so students can test themselves first).
 */
const StudyGuide = ({ guide }) => {
  const { t } = useTranslation("tools");
  return (
    <div className="text-sm leading-relaxed text-fg">
      {guide.overview && <p className="mb-5 text-base">{guide.overview}</p>}

      {guide.keyTerms?.length > 0 && (
        <Section title={t("guide.keyTerms")}>
          <dl className="divide-y divide-border rounded-lg border border-border">
            {guide.keyTerms.map((k, i) => (
              <div key={i} className="grid gap-1 px-3.5 py-2.5 sm:grid-cols-[minmax(8rem,12rem)_1fr] sm:gap-4">
                <dt className="font-semibold">{k.term}</dt>
                <dd className="text-muted">
                  {k.definition}
                  <PageLink page={k.page} />
                </dd>
              </div>
            ))}
          </dl>
        </Section>
      )}

      {guide.mainIdeas?.length > 0 && (
        <Section title={t("guide.mainIdeas")}>
          <ol className="grid gap-3 sm:grid-cols-2">
            {guide.mainIdeas.map((idea, i) => (
              <li key={i} className="rounded-lg border border-border p-3.5">
                <p className="font-semibold">
                  {idea.title}
                  <PageLink page={idea.page} />
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted marker:text-subtle">
                  {idea.points.map((point, j) => (
                    <li key={j}>{point}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </Section>
      )}

      {guide.examQuestions?.length > 0 && (
        <Section title={t("guide.examQuestions")}>
          <p className="mb-2 text-muted">{t("guide.examHint")}</p>
          <ol className="space-y-2">
            {guide.examQuestions.map((q, i) => (
              <li key={i}>
                <details className="group rounded-lg border border-border">
                  <summary className="flex cursor-pointer list-none items-start gap-2 px-3.5 py-2.5 font-medium [&::-webkit-details-marker]:hidden">
                    <span className="tabular-nums text-subtle">{i + 1}.</span>
                    <span className="flex-1">{q.question}</span>
                    <ChevronDown className="mt-0.5 size-4 shrink-0 text-subtle transition-transform group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <p className="border-t border-border bg-surface-2/60 px-3.5 py-2.5 text-muted">
                    {q.answer}
                    <PageLink page={q.page} />
                  </p>
                </details>
              </li>
            ))}
          </ol>
        </Section>
      )}
    </div>
  );
};

export default StudyGuide;
