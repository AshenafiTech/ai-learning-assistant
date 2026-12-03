import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ArrowRight, Library } from "lucide-react";
import libraryService from "../../services/libraryService";
import { queryKeys } from "../../lib/queryClient";
import { Button, Skeleton } from "../ui";
import TopicCard from "./TopicCard";
import useAddedTopics from "../../hooks/useAddedTopics";

// One pick per level first, then the rest, so suggestions feel varied
const diversify = (topics, count) => {
  const firsts = ["high-school", "university", "general"]
    .map((audience) => topics.find((topic) => topic.audience === audience))
    .filter(Boolean);
  const rest = topics.filter((topic) => !firsts.includes(topic));
  return [...firsts, ...rest].slice(0, count);
};

/** A few ready-made topics (ones the user hasn't added yet) with a link to the full library. */
const SuggestedTopics = ({ count = 3, className }) => {
  const { t, i18n } = useTranslation("library");
  const params = { lang: i18n.language };
  const added = useAddedTopics();
  const { data: all, isPending, isError } = useQuery({
    queryKey: queryKeys.library(params),
    queryFn: () => libraryService.listTopics(params),
    select: (body) => body?.data || [],
    staleTime: 10 * 60 * 1000,
  });
  const topics = useMemo(
    () => diversify((all || []).filter((topic) => !added.has(topic.slug)), count),
    [all, added, count]
  );

  if (isError || (!isPending && topics.length === 0)) return null;

  return (
    <section aria-labelledby="suggested-topics" className={className}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="suggested-topics" className="flex items-center gap-2 text-base font-semibold text-fg">
            <Library className="size-4 text-primary-text" aria-hidden="true" />
            {t("suggested.title")}
          </h2>
          <p className="mt-0.5 text-sm text-muted">{t("suggested.description")}</p>
        </div>
        <Button as={Link} to="/library" variant="ghost" size="sm" rightIcon={ArrowRight}>
          {t("suggested.browse")}
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {isPending
          ? Array.from({ length: count }, (_, i) => <Skeleton key={i} className="h-36" />)
          : topics.map((topic) => <TopicCard key={topic.slug} topic={topic} />)}
      </div>
    </section>
  );
};

export default SuggestedTopics;
