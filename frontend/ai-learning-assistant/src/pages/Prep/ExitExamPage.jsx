import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Briefcase,
  Check,
  FlaskConical,
  HardHat,
  HeartPulse,
  Library,
  Scale,
  Search,
  Sprout,
  Upload,
  Users,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import authService from "../../services/authService";
import { Button } from "../../components/ui";
import { cn } from "../../lib/cn";
import { DEPARTMENTS, FIELDS, departmentName } from "../../lib/departments";
import { exitTrackFor, usePrepTracks } from "../../components/prep/usePrepTracks";

const FIELD_LOOK = {
  health: { icon: HeartPulse, tile: "bg-danger-soft text-danger" },
  engineering: { icon: HardHat, tile: "bg-info-soft text-info" },
  business: { icon: Briefcase, tile: "bg-accent-soft text-accent-text" },
  natural: { icon: FlaskConical, tile: "bg-primary-soft text-primary-text" },
  social: { icon: Users, tile: "bg-success-soft text-success" },
  agriculture: { icon: Sprout, tile: "bg-success-soft text-success" },
  education: { icon: BookOpen, tile: "bg-warning-soft text-warning" },
  law: { icon: Scale, tile: "bg-primary-soft text-primary-text" },
};

/**
 * /prep/exit — pick your department for the national exit exam. Departments with a question bank
 * open their practice track; the others say practice is coming.
 */
const ExitExamPage = () => {
  const { t, i18n } = useTranslation("prep");
  const lang = i18n.language === "am" ? "am" : "en";
  const { user, updateUser } = useAuth();
  const [field, setField] = useState("all");
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const chosen = user?.examDepartment || null;
  const { data: tracks } = usePrepTracks();
  const ready = useMemo(() => new Set((tracks || []).filter((tr) => tr.exam === "exit").map((tr) => tr.department)), [tracks]);

  const save = useMutation({
    mutationFn: (examDepartment) => authService.updateProfile({ examDepartment, studyGoal: "exit" }),
    onSuccess: (body, examDepartment) => {
      if (body?.data) updateUser({ examDepartment: body.data.examDepartment, studyGoal: body.data.studyGoal });
      // A department with practice opens it; otherwise stay and show what's coming
      const track = exitTrackFor(tracks, examDepartment);
      if (track) return navigate(`/prep/${track.id}`);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    onError: () => toast.error(t("exit.saveFailed")),
  });

  // Departments with practice first, then the rest in the list's order
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = DEPARTMENTS.filter((d) => field === "all" || d.field === field).filter(
      (d) => !q || d.en.toLowerCase().includes(q) || d.am.includes(query.trim())
    );
    return [...matches.filter((d) => ready.has(d.key)), ...matches.filter((d) => !ready.has(d.key))];
  }, [field, query, ready]);

  const chosenName = chosen ? departmentName(chosen, lang) : null;
  const chosenTrack = exitTrackFor(tracks, chosen);

  return (
    <div className="mx-auto max-w-4xl">
      <Link to="/start" className="inline-flex min-h-10 items-center gap-1.5 rounded text-sm font-medium text-muted hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("exit.back")}
      </Link>
      <p className="mt-1 text-sm font-semibold uppercase tracking-wide text-primary-text">{t("exit.eyebrow")}</p>
      <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-fg">{t("exit.title")}</h1>
      <p className="mt-2 max-w-2xl text-muted">{t("exit.subtitle")}</p>

      {chosenName && (
        <section aria-live="polite" className="mt-5 rounded-2xl border border-primary/30 bg-primary-soft p-4 sm:p-5">
          <p className="flex items-center gap-2 font-semibold text-fg">
            <Check className="size-5 text-primary-text" aria-hidden="true" />
            {t("exit.savedTitle", { name: chosenName })}
          </p>
          {chosenTrack ? (
            <>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                {t("exit.readyBody", { name: chosenName, count: chosenTrack.questionCount })}
              </p>
              <div className="mt-3">
                <Button as={Link} to={`/prep/${chosenTrack.id}`} size="sm" rightIcon={ArrowRight}>
                  {t("exit.startPractice")}
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{t("exit.savedBody", { name: chosenName })}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button as={Link} to="/documents?upload=1" size="sm" leftIcon={Upload}>
                  {t("exit.uploadNotes")}
                </Button>
                <Button as={Link} to="/library" size="sm" variant="secondary" leftIcon={Library}>
                  {t("exit.browseLibrary")}
                </Button>
              </div>
            </>
          )}
        </section>
      )}

      <div className="relative mt-6">
        <label htmlFor="department-search" className="sr-only">
          {t("exit.search")}
        </label>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-subtle" aria-hidden="true" />
        <input
          id="department-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("exit.searchPlaceholder")}
          className="h-12 w-full rounded-xl border border-border bg-surface pl-11 pr-4 text-fg shadow-xs placeholder:text-subtle hover:border-border-strong focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/20"
        />
      </div>

      <div role="group" aria-label={t("exit.fieldsLabel")} className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1 custom-scrollbar">
        {["all", ...FIELDS].map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={field === f}
            onClick={() => setField(f)}
            className={cn(
              "h-9 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/40",
              field === f ? "border-fg bg-fg text-bg" : "border-border bg-surface text-fg hover:border-border-strong"
            )}
          >
            {t(`exit.fields.${f}`)}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-border-strong p-6 text-center text-muted">{t("exit.empty", { query })}</p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((d) => {
            const { icon: Icon, tile } = FIELD_LOOK[d.field];
            const selected = chosen === d.key;
            return (
              <li key={d.key}>
                <button
                  type="button"
                  aria-pressed={selected}
                  disabled={save.isPending}
                  onClick={() => save.mutate(d.key)}
                  className={cn(
                    "flex h-full w-full flex-col gap-2 rounded-2xl border bg-surface p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/40",
                    selected ? "border-2 border-primary" : "border-border hover:border-border-strong"
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className={cn("flex size-9 items-center justify-center rounded-xl", tile)}>
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    {selected ? (
                      <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-fg">{t("exit.selected")}</span>
                    ) : ready.has(d.key) ? (
                      <span className="rounded-full bg-success-soft px-2 py-0.5 text-xs font-semibold text-success">{t("exit.ready")}</span>
                    ) : (
                      <span className="rounded-full bg-surface-3 px-2 py-0.5 text-xs font-semibold text-muted">{t("exit.comingSoon")}</span>
                    )}
                  </span>
                  <span className="font-semibold leading-snug text-fg">{lang === "am" ? d.am : d.en}</span>
                  <span className="text-xs text-subtle">{t(`exit.fields.${d.field}`)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-5 text-center text-sm text-muted">{t("exit.missing")}</p>
    </div>
  );
};

export default ExitExamPage;
