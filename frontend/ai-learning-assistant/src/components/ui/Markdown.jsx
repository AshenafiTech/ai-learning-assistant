import React, { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import createAsyncLoadingHighlighter from "react-syntax-highlighter/dist/esm/async-syntax-highlighter";
import createLanguageAsyncLoader from "react-syntax-highlighter/dist/esm/async-languages/create-language-async-loader";
import oneDark from "react-syntax-highlighter/dist/esm/styles/prism/one-dark";
import oneLight from "react-syntax-highlighter/dist/esm/styles/prism/one-light";
import { cn } from "../../lib/cn";

/*
 * Prism highlighter that only knows a handful of languages, each loaded on demand.
 * (The stock PrismAsyncLight ships loaders for ~300 languages.) This whole module is
 * meant to be imported lazily (React.lazy) so none of it lands in the main bundle.
 */
const LANGUAGE_LOADERS = {
  javascript: createLanguageAsyncLoader("javascript", () => import("react-syntax-highlighter/dist/esm/languages/prism/javascript")),
  typescript: createLanguageAsyncLoader("typescript", () => import("react-syntax-highlighter/dist/esm/languages/prism/typescript")),
  jsx: createLanguageAsyncLoader("jsx", () => import("react-syntax-highlighter/dist/esm/languages/prism/jsx")),
  python: createLanguageAsyncLoader("python", () => import("react-syntax-highlighter/dist/esm/languages/prism/python")),
  java: createLanguageAsyncLoader("java", () => import("react-syntax-highlighter/dist/esm/languages/prism/java")),
  c: createLanguageAsyncLoader("c", () => import("react-syntax-highlighter/dist/esm/languages/prism/c")),
  cpp: createLanguageAsyncLoader("cpp", () => import("react-syntax-highlighter/dist/esm/languages/prism/cpp")),
  bash: createLanguageAsyncLoader("bash", () => import("react-syntax-highlighter/dist/esm/languages/prism/bash")),
  json: createLanguageAsyncLoader("json", () => import("react-syntax-highlighter/dist/esm/languages/prism/json")),
  sql: createLanguageAsyncLoader("sql", () => import("react-syntax-highlighter/dist/esm/languages/prism/sql")),
};

const ALIASES = {
  js: "javascript",
  mjs: "javascript",
  ts: "typescript",
  tsx: "jsx",
  py: "python",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  "c++": "cpp",
  cc: "cpp",
  h: "c",
};

const SyntaxHighlighter = createAsyncLoadingHighlighter({
  loader: () => import("refractor/core").then((module) => module.refractor),
  isLanguageRegistered: (instance, language) => instance.registered(language),
  languageLoaders: LANGUAGE_LOADERS,
  registerLanguage: (instance, name, language) => instance.register(language),
});

/** True while <html> has the "dark" class (covers the "system" theme too). */
const useIsDark = () => {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => setDark(root.classList.contains("dark")));
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return dark;
};

// Plain text of a hast node (react-markdown passes the parsed tree as `node`)
const textOf = (node) =>
  node?.type === "text" ? node.value : (node?.children || []).map(textOf).join("");

const CodeBlock = ({ language, code }) => {
  const dark = useIsDark();
  const lang = ALIASES[language] || language;
  return (
    <div className="not-prose my-4 overflow-hidden rounded-lg border border-border">
      {language && (
        <div className="border-b border-border bg-surface-2 px-3 py-1.5 font-mono text-xs text-subtle">{language}</div>
      )}
      <SyntaxHighlighter
        language={LANGUAGE_LOADERS[lang] ? lang : "text"}
        style={dark ? oneDark : oneLight}
        PreTag="div"
        customStyle={{ margin: 0, borderRadius: 0, padding: "0.875rem 1rem", fontSize: "0.8125rem", background: "var(--surface-2)" }}
        codeTagProps={{ style: { background: "transparent" } }}
      >
        {code.replace(/\n$/, "")}
      </SyntaxHighlighter>
    </div>
  );
};

// Map the typography plugin's colors onto the design tokens (light and dark)
const PROSE_TOKENS = [
  "[--tw-prose-body:var(--fg)] [--tw-prose-headings:var(--fg)] [--tw-prose-lead:var(--muted)]",
  "[--tw-prose-links:var(--primary-text)] [--tw-prose-bold:var(--fg)] [--tw-prose-counters:var(--subtle)]",
  "[--tw-prose-bullets:var(--border-strong)] [--tw-prose-hr:var(--border)] [--tw-prose-quotes:var(--muted)]",
  "[--tw-prose-quote-borders:var(--border-strong)] [--tw-prose-captions:var(--subtle)] [--tw-prose-code:var(--fg)]",
  "[--tw-prose-th-borders:var(--border-strong)] [--tw-prose-td-borders:var(--border)]",
  "[--tw-prose-invert-body:var(--fg)] [--tw-prose-invert-headings:var(--fg)] [--tw-prose-invert-links:var(--primary-text)]",
  "[--tw-prose-invert-bold:var(--fg)] [--tw-prose-invert-counters:var(--subtle)] [--tw-prose-invert-bullets:var(--border-strong)]",
  "[--tw-prose-invert-hr:var(--border)] [--tw-prose-invert-quotes:var(--muted)] [--tw-prose-invert-quote-borders:var(--border-strong)]",
  "[--tw-prose-invert-code:var(--fg)] [--tw-prose-invert-th-borders:var(--border-strong)] [--tw-prose-invert-td-borders:var(--border)]",
].join(" ");

const COMPONENTS = {
  // Fenced code blocks: <pre><code class="language-x">…</code></pre>
  pre: ({ node }) => {
    const code = node?.children?.[0];
    const className = code?.properties?.className || [];
    const language = className.find((c) => String(c).startsWith("language-"))?.slice(9);
    return <CodeBlock language={language} code={textOf(code)} />;
  },
  // Only inline code reaches here (blocks are handled by `pre`)
  code: ({ node, className, ...props }) => (
    <code
      className={cn("rounded-md bg-surface-3 px-1.5 py-0.5 font-mono text-[0.85em] text-fg", className)}
      {...props}
    />
  ),
  a: ({ node, ...props }) => <a target="_blank" rel="noopener noreferrer" {...props} />,
  table: ({ node, ...props }) => (
    <div className="overflow-x-auto">
      <table {...props} />
    </div>
  ),
};

/**
 * Render Markdown (from AI answers, summaries, explanations) with design-token typography.
 * `components` overrides individual elements (e.g. links used as citation chips).
 */
const Markdown = ({ children, className, components }) => (
  <div
    className={cn(
      "prose prose-sm dark:prose-invert max-w-none break-words",
      "prose-code:before:content-none prose-code:after:content-none prose-pre:p-0 prose-headings:font-semibold",
      PROSE_TOKENS,
      className
    )}
  >
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components ? { ...COMPONENTS, ...components } : COMPONENTS}>
      {children || ""}
    </ReactMarkdown>
  </div>
);

export default Markdown;
