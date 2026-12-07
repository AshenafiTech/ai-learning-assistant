import React, { useState } from "react";
import { Star, RotateCcw } from "lucide-react";
import { cn } from "../../lib/cn";
import { Badge } from "../ui";
import { QuestionImage } from "../prep/RoadSign";
import QuestionText from "../quizzes/QuestionText";

const DIFFICULTY_TONE = { easy: "success", medium: "warning", hard: "danger" };

const StarButton = ({ starred, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={starred ? "Unstar flashcard" : "Star flashcard"}
    aria-pressed={starred}
    className={cn(
      "relative z-10 flex size-9 items-center justify-center rounded-lg transition-colors",
      starred ? "bg-warning-soft text-warning" : "text-subtle hover:bg-surface-2 hover:text-fg"
    )}
  >
    <Star className={cn("size-4", starred && "fill-current")} aria-hidden="true" />
  </button>
);

/**
 * Flip card. The whole card is a button that flips it (Space/Enter work too); the star
 * button sits above it so there are no nested buttons. Both faces share one grid cell,
 * so the card grows to fit long text instead of clipping it.
 */
const Flashcard = ({ flashcard, onToggleStar }) => {
  const [isFlipped, setIsFlipped] = useState(false);
  const starred = Boolean(flashcard?.isStarred);
  const toggleStar = (e) => {
    e.stopPropagation();
    onToggleStar?.(flashcard?._id ?? flashcard?.id);
  };

  const face = (side) => {
    const back = side === "back";
    return (
      <div
        className={cn(
          "relative flex min-h-72 flex-col rounded-2xl border p-5 shadow-sm backface-hidden [grid-area:1/1] sm:p-6",
          back ? "border-primary/30 bg-primary-soft" : "border-border bg-surface"
        )}
        style={back ? { transform: "rotateY(180deg)" } : undefined}
        aria-hidden={back ? !isFlipped : isFlipped}
      >
        {/* Full-card flip target, under the text and the star button */}
        <button
          type="button"
          onClick={() => setIsFlipped((v) => !v)}
          tabIndex={back === isFlipped ? 0 : -1}
          aria-label={back ? "Show question" : "Show answer"}
          className="absolute inset-0 rounded-2xl"
        />
        <div className="pointer-events-none flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Badge tone={back ? "primary" : "neutral"}>{back ? "Answer" : "Question"}</Badge>
            {flashcard?.difficulty && (
              <Badge tone={DIFFICULTY_TONE[flashcard.difficulty] || "neutral"} className="capitalize">
                {flashcard.difficulty}
              </Badge>
            )}
          </div>
          <span className="pointer-events-auto">
            <StarButton starred={starred} onClick={toggleStar} />
          </span>
        </div>
        <div className="pointer-events-none flex flex-1 flex-col items-center justify-center gap-4 px-2 py-6">
          {!back && flashcard?.image && <QuestionImage name={flashcard.image} size={110} className="w-full py-4" />}
          <p className={cn("text-center leading-relaxed text-fg", back ? "whitespace-pre-line text-base" : "text-lg font-semibold")}>
            {back ? flashcard?.answer : <QuestionText text={flashcard?.question} codeClassName="pointer-events-auto" />}
          </p>
        </div>
        <div className="pointer-events-none flex items-center justify-center gap-1.5 text-xs text-subtle">
          <RotateCcw className="size-3.5" aria-hidden="true" />
          <span>{back ? "Click to go back" : "Click to reveal answer"}</span>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full [perspective:1200px]">
      <div
        className="grid transition-transform duration-500 preserve-3d motion-reduce:transition-none"
        style={{ transform: isFlipped ? "rotateY(180deg)" : "rotateY(0deg)" }}
      >
        {face("front")}
        {face("back")}
      </div>
    </div>
  );
};

export default Flashcard;
