import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { ArrowRight, Check } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import authService from "../../services/authService";
import { Button } from "../../components/ui";
import { cn } from "../../lib/cn";
import { DrivingArt, ExitArt, LibraryArt, NotesArt } from "../../components/prep/GoalArt";

const GOALS = [
  { id: "driving", tint: "bg-accent-soft", Art: DrivingArt, to: "/prep/driving" },
  { id: "exit", tint: "bg-primary-soft", Art: ExitArt, to: "/prep/exit" },
  { id: "notes", tint: "bg-info-soft", Art: NotesArt, to: "/documents?upload=1" },
  { id: "library", tint: "bg-success-soft", Art: LibraryArt, to: "/library" },
];

/** "What are you preparing for?" — new students land here after signing up. */
const StartPage = () => {
  const { t } = useTranslation("prep");
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();
  const [picked, setPicked] = useState(user?.studyGoal || "driving");
  const goal = GOALS.find((g) => g.id === picked);

  const save = useMutation({
    mutationFn: (studyGoal) => authService.updateProfile({ studyGoal }),
    onSuccess: (body) => body?.data && updateUser({ studyGoal: body.data.studyGoal }),
    // Saving is a convenience: carry on to the chosen place either way
    onError: () => toast.error(t("start.saveFailed")),
    onSettled: () => navigate(goal.to),
  });

  return (
    <div className="mx-auto max-w-4xl">
      <div className="max-w-2xl">
        <p className="text-sm font-semibold uppercase tracking-wide text-accent-text">
          {t("start.eyebrow", { name: user?.username || "" })}
        </p>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-fg text-balance sm:text-4xl">
          {t("start.title")}
        </h1>
        <p className="mt-2 text-base text-muted">{t("start.subtitle")}</p>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {GOALS.map(({ id, tint, Art }) => {
          const selected = picked === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={selected}
              onClick={() => setPicked(id)}
              className={cn(
                "relative flex flex-col gap-2.5 rounded-2xl border-2 bg-surface p-2.5 pb-4 text-left transition-[border-color,box-shadow,transform] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/40 motion-safe:active:scale-[0.98]",
                selected ? "border-primary shadow-sm" : "border-border hover:border-border-strong"
              )}
            >
              <span className={cn("block h-28 overflow-hidden rounded-xl", tint)}>
                <Art />
              </span>
              <span className="px-1 font-display text-base font-extrabold leading-snug text-fg sm:text-lg">
                {t(`start.goals.${id}.title`)}
              </span>
              <span className="px-1 text-sm leading-snug text-muted">{t(`start.goals.${id}.body`)}</span>
              {selected && (
                <span className="absolute right-4 top-4 flex size-7 items-center justify-center rounded-full bg-primary text-primary-fg">
                  <Check className="size-4" strokeWidth={3} aria-hidden="true" />
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-8 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
        <Button
          size="lg"
          rightIcon={ArrowRight}
          loading={save.isPending}
          onClick={() => save.mutate(picked)}
          className="sm:min-w-64"
        >
          {t(`start.continue.${picked}`)}
        </Button>
        <Button as={Link} to="/dashboard" variant="ghost" size="lg">
          {t("start.skip")}
        </Button>
      </div>
    </div>
  );
};

export default StartPage;
