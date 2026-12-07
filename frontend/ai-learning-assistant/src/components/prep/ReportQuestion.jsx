import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Check, Flag } from "lucide-react";
import prepService from "../../services/prepService";
import { Button, Menu } from "../ui";
import { cn } from "../../lib/cn";

const REASONS = ["wrong_answer", "unclear", "translation", "other"];

/** "Report a problem" for an exam prep question: goes to the content reviewers. */
const ReportQuestion = ({ track, languages, quizId, questionIndex, className }) => {
  const { t } = useTranslation("prep");
  const [sent, setSent] = useState(false);
  const report = useMutation({
    mutationFn: (reason) => prepService.reportQuestion(track, { quizId, questionIndex, reason }),
    onSuccess: () => {
      setSent(true);
      toast.success(t("player.reported"));
    },
    onError: () => toast.error(t("player.reportFailed")),
  });

  if (sent) {
    return (
      <p className={cn("inline-flex items-center gap-1.5 text-sm text-muted", className)}>
        <Check className="size-4 text-success" aria-hidden="true" />
        {t("player.reported")}
      </p>
    );
  }

  return (
    <Menu
      className={className}
      align="start"
      items={REASONS.filter((reason) => reason !== "translation" || !languages || languages.includes("am")).map((reason) => ({ label: t(`player.reportReasons.${reason}`), onClick: () => report.mutate(reason) }))}
      trigger={(props) => (
        <Button variant="ghost" size="sm" leftIcon={Flag} loading={report.isPending} {...props}>
          {t("player.report")}
        </Button>
      )}
    />
  );
};

export default ReportQuestion;
