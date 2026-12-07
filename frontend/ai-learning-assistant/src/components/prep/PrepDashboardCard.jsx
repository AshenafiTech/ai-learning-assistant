import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import prepService from "../../services/prepService";
import { queryKeys } from "../../lib/queryClient";
import { departmentName } from "../../lib/departments";
import { Button, Skeleton } from "../ui";
import { DrivingArt, ExitArt } from "./GoalArt";
import { exitTrackFor, usePrepTracks } from "./usePrepTracks";

const Shell = ({ art: Art, tint, title, body, action }) => (
  <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-4 sm:flex-row sm:items-center">
    <span className={`hidden h-20 w-28 shrink-0 overflow-hidden rounded-xl sm:block ${tint}`}>
      <Art />
    </span>
    <div className="min-w-0 flex-1">
      <h2 className="font-display text-lg font-extrabold text-fg">{title}</h2>
      <p className="mt-0.5 text-sm text-muted">{body}</p>
    </div>
    {action}
  </section>
);

/** Dashboard card for what the student is preparing for (or a prompt to choose). */
const PrepDashboardCard = () => {
  const { t, i18n } = useTranslation("prep");
  const { user } = useAuth();
  const goal = user?.studyGoal || null;
  const { data: tracks, isPending: tracksPending } = usePrepTracks({ enabled: goal === "exit" });
  const exitTrack = goal === "exit" ? exitTrackFor(tracks, user?.examDepartment) : null;
  const trackId = goal === "driving" ? "driving" : exitTrack?.id || null;
  const { data: track, isPending } = useQuery({
    queryKey: queryKeys.prepTrack(trackId),
    queryFn: () => prepService.getTrack(trackId),
    enabled: Boolean(trackId),
    // Progress changes in the quiz player: always refresh
    staleTime: 0,
  });

  if (goal === "exit" && tracksPending) return <Skeleton className="h-28" />;
  if (trackId) {
    if (isPending) return <Skeleton className="h-28" />;
    if (!track) return null;
    return (
      <Shell
        art={goal === "exit" ? ExitArt : DrivingArt}
        tint={goal === "exit" ? "bg-primary-soft" : "bg-accent-soft"}
        title={track.title}
        body={t("dashboard.trackSummary", {
          readiness: track.readiness,
          done: Math.min(track.answeredToday, track.dailyGoal),
          goal: track.dailyGoal,
        })}
        action={
          <Button as={Link} to={`/prep/${trackId}`} rightIcon={ArrowRight}>
            {t("dashboard.open")}
          </Button>
        }
      />
    );
  }

  if (goal === "exit") {
    const department = departmentName(user?.examDepartment, i18n.language === "am" ? "am" : "en");
    return (
      <Shell
        art={ExitArt}
        tint="bg-primary-soft"
        title={t("start.goals.exit.title")}
        body={department ? t("dashboard.exitSummary", { department }) : t("dashboard.exitNoDepartment")}
        action={
          <Button as={Link} to="/prep/exit" variant="secondary" rightIcon={ArrowRight}>
            {t("dashboard.view")}
          </Button>
        }
      />
    );
  }

  if (!goal) {
    return (
      <Shell
        art={DrivingArt}
        tint="bg-accent-soft"
        title={t("dashboard.chooseTitle")}
        body={t("dashboard.chooseBody")}
        action={
          <Button as={Link} to="/start" rightIcon={ArrowRight}>
            {t("dashboard.choose")}
          </Button>
        }
      />
    );
  }

  return null;
};

export default PrepDashboardCard;
