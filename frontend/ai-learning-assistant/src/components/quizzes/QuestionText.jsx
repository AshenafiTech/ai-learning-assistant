import React from "react";
import { cn } from "../../lib/cn";

// A paragraph is code (or a small text table) when it spans several lines or is one statement
const isCode = (block) => block.includes("\n") || /[;{}]\s*$/.test(block);

/**
 * Question text that may contain code or a table after a blank line (exam prep questions do,
 * e.g. "What does this print?\n\nconsole.log(...)"). Prose stays prose; code keeps its line breaks
 * and indentation in a monospace box that scrolls sideways on narrow screens. Renders spans only,
 * so it can sit inside a heading or paragraph.
 */
const QuestionText = ({ text = "", codeClassName }) => {
  const blocks = String(text).split(/\n\s*\n/).filter((block) => block.trim());
  if (blocks.length <= 1 && !isCode(text)) return text;
  return blocks.map((block, i) =>
    isCode(block) ? (
      <span
        key={i}
        dir="ltr"
        className={cn(
          "my-3 block overflow-x-auto whitespace-pre rounded-lg border border-border bg-surface-2 px-3.5 py-3 text-left font-mono text-sm font-normal leading-relaxed text-fg",
          codeClassName
        )}
      >
        {block.replace(/^\n+|\s+$/g, "")}
      </span>
    ) : (
      <span key={i} className={cn("block", i > 0 && "mt-3")}>
        {block.trim()}
      </span>
    )
  );
};

export default QuestionText;
