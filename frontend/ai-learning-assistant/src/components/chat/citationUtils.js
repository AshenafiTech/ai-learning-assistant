import { createContext } from "react";
import { useTranslation } from "react-i18next";

// The model cites excerpts as [S1], [S2][S3] or [S1, S4]
const CITATION_GROUP = /\[(S\d+(?:\s*[,;]\s*S\d+)*)\]/g;

/** Turn citation markers into Markdown links (#cite-S1) that render as chips. */
export const linkCitations = (text = "") =>
  text.replace(CITATION_GROUP, (_, ids) =>
    ids
      .split(/\s*[,;]\s*/)
      .map((id) => `[${id}](#cite-${id})`)
      .join("")
  );

/** Plain text for copying: citation markers removed. */
export const withoutCitations = (text = "") => text.replace(CITATION_GROUP, "").replace(/[ \t]+([.,;:!?])/g, "$1");

/** { sources: Map<id, source>, active, onSelect } for the message being rendered. */
export const CitationContext = createContext(null);

/** Short label for a source: its page ("p. 4") or, without pages, its number ("3"). */
export const useSourceLabel = () => {
  const { t } = useTranslation("chat");
  return (source, id) => (source?.page ? t("sources.page", { page: source.page }) : id.replace(/^S/, ""));
};
