import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import toast from "react-hot-toast";
import { ArrowUp, Check, Copy, Eraser, Lightbulb, ListChecks, MessageSquare, RotateCcw, Sparkles, Square, Tags } from "lucide-react";
import aiService from "../../services/aiService";
import documentService from "../../services/documentService";
import { useAuth } from "../../context/AuthContext";
import { queryKeys } from "../../lib/queryClient";
import { API_PATHS, BASE_URL } from "../../utils/apiPaths";
import useMediaQuery from "../../hooks/useMediaQuery";
import { Avatar, Button, ConfirmDialog, ErrorState, Skeleton } from "../ui";
import { CitationChip, SourceCard, SourceList } from "./Citations";
import { CitationContext, linkCitations, withoutCitations } from "./citationUtils";

const Markdown = lazy(() => import("../ui/Markdown"));

const SPLIT_QUERY = "(min-width: 1280px)"; // the document page shows the PDF beside the chat from here

const textOf = (message) =>
  message.parts
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("");

const sourcesOf = (message) =>
  message.parts.findLast?.((p) => p.type === "data-sources")?.data?.sources ??
  [...message.parts].reverse().find((p) => p.type === "data-sources")?.data?.sources ??
  [];

/** Saved history -> AI SDK UI messages. */
const toUIMessages = (history = []) =>
  history.map((m) => ({
    id: m.id,
    role: m.role,
    parts: [
      { type: "text", text: m.content },
      ...(m.sources?.length ? [{ type: "data-sources", id: "sources", data: { sources: m.sources } }] : []),
    ],
  }));

/** AI SDK UI messages -> the saved-history shape (kept in the query cache between visits). */
const toHistory = (messages) =>
  messages.map((m) => ({ id: m.id, role: m.role, content: textOf(m), sources: m.role === "assistant" ? sourcesOf(m) : [] }));

/** A user-presentable message from a transport or stream error. */
const errorMessage = (error, t) => {
  if (!error) return "";
  if (error.name === "TypeError" || /failed to fetch|network/i.test(error.message)) return t("common:errors.network");
  try {
    const body = JSON.parse(error.responseBody ?? error.message);
    return body.error || body.message || t("error");
  } catch {
    return error.message || t("error");
  }
};

const PlainText = ({ children }) => <p className="whitespace-pre-wrap text-sm leading-relaxed">{children}</p>;

const CopyButton = ({ text }) => {
  const { t } = useTranslation("chat");
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable (e.g. insecure context); nothing to do
    }
  };
  return (
    <Button variant="ghost" size="icon-sm" aria-label={copied ? t("copied") : t("copy")} onClick={copy}>
      {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
    </Button>
  );
};

const GobezAvatar = () => (
  <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-text">
    <Sparkles className="size-4" aria-hidden="true" />
  </div>
);

// Citation markers become links to #cite-S2; render those as chips
const MARKDOWN_COMPONENTS = {
  a: ({ node, href, children, ...props }) =>
    href?.startsWith("#cite-") ? (
      <CitationChip id={href.slice(6)} />
    ) : (
      <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
        {children}
      </a>
    ),
};

const AssistantMessage = ({ message, streaming, onRegenerate, canShowPage, onShowPage }) => {
  const { t } = useTranslation("chat");
  const [active, setActive] = useState(null);
  const text = textOf(message);
  const sources = sourcesOf(message);
  const byId = useMemo(() => new Map(sources.map((s) => [s.id, s])), [sources]);
  // Sources the answer actually cites, in order (the server sends only these once it's done)
  const cited = useMemo(() => {
    const ids = [...text.matchAll(/S\d+/g)].map((m) => m[0]).filter((id) => byId.has(id));
    return [...new Set(ids)];
  }, [text, byId]);
  const context = useMemo(() => ({ sources: byId, active, onSelect: setActive }), [byId, active]);
  const activeSource = active && byId.get(active);

  return (
    <div className="flex items-start gap-3">
      <GobezAvatar />
      <div className="min-w-0 max-w-[92%] rounded-2xl rounded-bl-md border border-border bg-surface px-4 py-3 text-fg sm:max-w-[85%]">
        <span className="sr-only">{t("gobez")}</span>
        <CitationContext.Provider value={context}>
          <Suspense fallback={<PlainText>{withoutCitations(text)}</PlainText>}>
            <Markdown components={MARKDOWN_COMPONENTS}>{linkCitations(text)}</Markdown>
          </Suspense>
          {streaming && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-primary/60 align-middle" aria-hidden="true" />}
          {!streaming && <SourceList ids={cited} />}
        </CitationContext.Provider>
        {activeSource && (
          <SourceCard
            id={active}
            source={activeSource}
            onClose={() => setActive(null)}
            canShowPage={canShowPage}
            onShowPage={onShowPage}
          />
        )}
        {!streaming && text && (
          <div className="-mb-1 mt-1 flex justify-end gap-0.5">
            {onRegenerate && (
              <Button variant="ghost" size="icon-sm" aria-label={t("regenerate")} onClick={onRegenerate}>
                <RotateCcw className="size-3.5" aria-hidden="true" />
              </Button>
            )}
            <CopyButton text={withoutCitations(text)} />
          </div>
        )}
      </div>
    </div>
  );
};

const UserMessage = ({ message, username }) => {
  const { t } = useTranslation("chat");
  return (
    <div className="flex items-start justify-end gap-3">
      <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-3 text-primary-fg sm:max-w-[75%]">
        <span className="sr-only">{t("you")}</span>
        <PlainText>{textOf(message)}</PlainText>
      </div>
      <Avatar name={username} size="sm" />
    </div>
  );
};

const Thinking = () => {
  const { t } = useTranslation("chat");
  return (
    <div className="flex items-center gap-3" role="status">
      <GobezAvatar />
      <div className="flex items-center gap-1 rounded-2xl rounded-bl-md border border-border bg-surface px-4 py-3.5">
        {[0, 150, 300].map((delay) => (
          <span key={delay} className="size-1.5 animate-bounce rounded-full bg-subtle" style={{ animationDelay: `${delay}ms` }} />
        ))}
      </div>
      <span className="sr-only">{t("thinking")}</span>
    </div>
  );
};

const SUGGESTIONS = [
  { key: "summary", icon: ListChecks },
  { key: "terms", icon: Tags },
  { key: "quiz", icon: MessageSquare },
  { key: "simple", icon: Lightbulb },
];

const EmptyChat = ({ onAsk, notes }) => {
  const { t } = useTranslation("chat");
  return (
    <div className="flex min-h-full flex-col items-center justify-center py-6 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary-text">
        <MessageSquare className="size-6" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-fg">{t("empty.title")}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{t(notes ? "empty.descriptionNotes" : "empty.description")}</p>
      <p className="mb-2 mt-6 text-xs font-medium uppercase tracking-wide text-subtle">{t("suggestions.label")}</p>
      <div className="grid w-full max-w-md gap-2 sm:grid-cols-2">
        {SUGGESTIONS.map(({ key, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => onAsk(t(`suggestions.${key}`))}
            className="flex min-h-11 items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-left text-sm text-fg transition-colors hover:border-primary/40 hover:bg-primary-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          >
            <Icon className="size-4 shrink-0 text-primary-text" aria-hidden="true" />
            {t(`suggestions.${key}`)}
          </button>
        ))}
      </div>
    </div>
  );
};

const ChatSession = ({ documentId, initialMessages, draft, onDraftConsumed }) => {
  const { t } = useTranslation("chat");
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const historyKey = useMemo(() => queryKeys.chatHistory(documentId), [documentId]);
  const [, setSearchParams] = useSearchParams();
  const split = useMediaQuery(SPLIT_QUERY);
  const [input, setInput] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const stickToBottom = useRef(true);

  const { data: document } = useQuery({
    queryKey: queryKeys.document(documentId),
    queryFn: () => documentService.getDocumentById(documentId),
  });
  const canShowPage = Boolean(document) && document.sourceType !== "library" && document.fileAvailable !== false;

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: `${BASE_URL.replace(/\/$/, "")}${API_PATHS.AI.CHAT_STREAM}`,
        headers: () => ({ Authorization: `Bearer ${localStorage.getItem("token") || ""}` }),
        // The server keeps the conversation: send only the newest message
        prepareSendMessagesRequest: ({ messages, trigger, messageId }) => ({
          body: { documentId, message: messages.at(-1), trigger, messageId },
        }),
      }),
    [documentId]
  );

  const { messages, sendMessage, status, stop, error, regenerate, setMessages, clearError } = useChat({
    id: `document-${documentId}`,
    messages: initialMessages,
    transport,
    onError: (err) => {
      if (err?.statusCode === 401) window.dispatchEvent(new Event("auth:unauthorized"));
    },
    onFinish: () => queryClient.invalidateQueries({ queryKey: queryKeys.usage }),
  });

  const busy = status === "submitted" || status === "streaming";

  // When an answer finishes, keep the conversation in the query cache so coming back to this
  // document shows it instantly (only on that transition: writing the cache re-renders the parent)
  const previousStatus = useRef(status);
  useEffect(() => {
    const finished = previousStatus.current !== "ready" && status === "ready";
    previousStatus.current = status;
    if (finished) queryClient.setQueryData(historyKey, toHistory(messages));
  }, [status, messages, queryClient, historyKey]);

  // Follow new text while the reader is at the bottom; don't yank them down while reading back.
  // With no messages yet, stay at the top so the whole welcome (title first) is visible on phones.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom.current && messages.length > 0) el.scrollTop = el.scrollHeight;
  }, [messages, status]);

  const ask = (text) => {
    const question = text.trim();
    if (!question || busy) return;
    clearError?.();
    stickToBottom.current = true;
    sendMessage({ text: question });
    setInput("");
    if (inputRef.current) inputRef.current.style.height = "auto";
  };

  // Text chosen in the PDF viewer ("Ask Gobez" / "Explain")
  useEffect(() => {
    if (!draft) return;
    if (draft.autoSend && !busy) {
      ask(draft.text);
    } else {
      setInput(draft.text);
      requestAnimationFrame(() => {
        const el = inputRef.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
        el.style.height = "auto";
        el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
      });
    }
    onDraftConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per draft
  }, [draft]);

  const showPage = (page) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("page", String(page));
        if (!split) next.set("tab", "content");
        return next;
      },
      // Beside the chat the viewer just scrolls; on small screens Back returns to the chat
      { replace: split }
    );
  };

  const clear = async () => {
    setClearing(true);
    try {
      await aiService.clearChatHistory(documentId);
      stop();
      setMessages([]);
      queryClient.setQueryData(historyKey, []);
      setConfirmClear(false);
      toast.success(t("cleared"));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setClearing(false);
    }
  };

  const onKeyDown = (e) => {
    // Enter sends, Shift+Enter adds a new line; ignore Enter while an IME is composing (e.g. Amharic input)
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      ask(input);
    }
  };

  const lastAssistant = messages.findLastIndex?.((m) => m.role === "assistant") ?? -1;
  const showThinking = status === "submitted" || (status === "streaming" && messages.at(-1)?.role !== "assistant");

  return (
    <section
      aria-label={t("label")}
      className="flex h-[70dvh] min-h-[26rem] flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-xs xl:h-full xl:min-h-0"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-fg">
            <Sparkles className="size-4 text-primary-text" aria-hidden="true" />
            {t("title")}
          </p>
          <p className="line-clamp-2 text-xs text-subtle">{t(canShowPage || !document ? "subtitle" : "subtitleNotes")}</p>
        </div>
        {messages.length > 0 && (
          <Button variant="ghost" size="sm" leftIcon={Eraser} onClick={() => setConfirmClear(true)} disabled={busy}>
            <span className="hidden sm:inline">{t("clear")}</span>
            <span className="sr-only sm:hidden">{t("clear")}</span>
          </Button>
        )}
      </div>

      <div
        ref={scrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="flex-1 space-y-5 overflow-y-auto bg-bg/50 p-4 custom-scrollbar sm:p-5"
        aria-live="polite"
        aria-busy={busy}
      >
        {messages.length === 0 && !busy ? (
          <EmptyChat onAsk={ask} notes={Boolean(document) && !canShowPage} />
        ) : (
          messages.map((message, index) =>
            message.role === "user" ? (
              <UserMessage key={message.id} message={message} username={user?.username} />
            ) : (
              <AssistantMessage
                key={message.id}
                message={message}
                streaming={status === "streaming" && index === messages.length - 1}
                onRegenerate={index === lastAssistant && status === "ready" ? () => regenerate() : undefined}
                canShowPage={canShowPage}
                onShowPage={showPage}
              />
            )
          )
        )}
        {showThinking && <Thinking />}
        {status === "error" && (
          <div className="flex items-start gap-3" role="alert">
            <GobezAvatar />
            <div className="max-w-[85%] rounded-2xl rounded-bl-md border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-fg">
              <p>{errorMessage(error, t)}</p>
              <Button variant="secondary" size="sm" className="mt-3" leftIcon={RotateCcw} onClick={() => regenerate()}>
                {t("retry")}
              </Button>
            </div>
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="border-t border-border bg-surface p-3 sm:p-4"
      >
        <div className="flex items-end gap-2">
          <label htmlFor="chat-input" className="sr-only">
            {t("input.label")}
          </label>
          <textarea
            id="chat-input"
            ref={inputRef}
            rows={1}
            value={input}
            maxLength={4000}
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
            }}
            onKeyDown={onKeyDown}
            placeholder={t("input.placeholder")}
            className="min-h-11 flex-1 resize-none rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-fg shadow-xs transition-[border-color,box-shadow] placeholder:text-subtle hover:border-border-strong focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/20"
          />
          {busy ? (
            <Button type="button" size="icon" variant="secondary" aria-label={t("stop")} onClick={() => stop()}>
              <Square className="size-3.5 fill-current" aria-hidden="true" />
            </Button>
          ) : (
            <Button type="submit" size="icon" aria-label={t("send")} disabled={!input.trim()}>
              <ArrowUp className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>
        <p className="mt-1.5 hidden text-[11px] text-subtle sm:block">{t("input.hint")}</p>
      </form>

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={clear}
        loading={clearing}
        title={t("clearTitle")}
        description={t("clearDescription")}
        confirmLabel={t("clear")}
      />
    </section>
  );
};

/** Chat about the current document: streamed answers that cite the pages they come from. */
const ChatInterface = ({ draft, onDraftConsumed }) => {
  const { t } = useTranslation("chat");
  const { id: documentId } = useParams();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.chatHistory(documentId),
    queryFn: () => aiService.getChatHistory(documentId).then((res) => (Array.isArray(res) ? res : [])),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  // useChat only reads its initial messages once, but keep them stable anyway
  const initialMessages = useMemo(() => toUIMessages(data), [data]);

  if (isError) return <ErrorState title={t("loadError")} onRetry={refetch} />;
  if (isLoading) {
    return (
      <div className="space-y-4 rounded-xl border border-border bg-surface p-5" aria-label={t("loading")}>
        <Skeleton className="h-16 w-2/3" />
        <Skeleton className="ml-auto h-10 w-1/2" />
        <Skeleton className="h-24 w-3/4" />
      </div>
    );
  }
  return (
    <ChatSession
      key={documentId}
      documentId={documentId}
      initialMessages={initialMessages}
      draft={draft}
      onDraftConsumed={onDraftConsumed}
    />
  );
};

export default ChatInterface;
