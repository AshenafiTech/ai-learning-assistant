import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Send, MessageSquare, Sparkles, Copy, Check, RotateCcw } from "lucide-react";
import aiService from "../../services/aiService";
import { useAuth } from "../../context/AuthContext";
import { queryKeys } from "../../lib/queryClient";
import { cn } from "../../lib/cn";
import { Avatar, Button, ErrorState, Skeleton } from "../ui";

const Markdown = lazy(() => import("../ui/Markdown"));

const PlainText = ({ children }) => <p className="whitespace-pre-wrap text-sm leading-relaxed">{children}</p>;

const CopyButton = ({ text }) => {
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
    <Button variant="ghost" size="icon-sm" aria-label={copied ? "Copied" : "Copy answer"} onClick={copy}>
      {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
    </Button>
  );
};

const Message = ({ msg, username, onRetry }) => {
  const isUser = msg.role === "user";
  return (
    <div className={cn("flex items-start gap-3", isUser && "justify-end")}>
      {!isUser && (
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-text">
          <Sparkles className="size-4" aria-hidden="true" />
        </div>
      )}
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-4 py-3 sm:max-w-[75%]",
          isUser && "rounded-br-md bg-primary text-primary-fg",
          !isUser && !msg.failed && "rounded-bl-md border border-border bg-surface text-fg",
          msg.failed && "rounded-bl-md border border-danger/30 bg-danger-soft text-fg"
        )}
      >
        <span className="sr-only">{isUser ? "You said:" : "Gobez answered:"}</span>
        {isUser || msg.failed ? (
          <PlainText>{msg.content}</PlainText>
        ) : (
          <Suspense fallback={<PlainText>{msg.content}</PlainText>}>
            <Markdown>{msg.content}</Markdown>
          </Suspense>
        )}
        {!isUser && !msg.failed && (
          <div className="-mb-1 mt-1 flex justify-end">
            <CopyButton text={msg.content} />
          </div>
        )}
        {msg.failed && onRetry && (
          <Button variant="secondary" size="sm" className="mt-3" leftIcon={RotateCcw} onClick={onRetry}>
            Try again
          </Button>
        )}
      </div>
      {isUser && <Avatar name={username} size="sm" />}
    </div>
  );
};

const ChatInterface = () => {
  const { id: documentId } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const historyKey = queryKeys.chatHistory(documentId);

  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [failedQuestion, setFailedQuestion] = useState(null);
  const endRef = useRef(null);
  const inputRef = useRef(null);

  const {
    data: history = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: historyKey,
    queryFn: () => aiService.getChatHistory(documentId).then((res) => (Array.isArray(res) ? res : [])),
  });

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [history, sending]);

  const append = (...messages) =>
    queryClient.setQueryData(historyKey, (old = []) => [...old.filter((m) => !m.failed), ...messages]);

  const send = async (text) => {
    const question = text.trim();
    if (!question || sending) return;

    setFailedQuestion(null);
    append({ role: "user", content: question, timestamp: new Date().toISOString() });
    setMessage("");
    setSending(true);

    try {
      const response = await aiService.sendMessage(documentId, question);
      append({
        role: "assistant",
        content: response?.answer || "No response",
        timestamp: new Date().toISOString(),
        relevantChunks: response?.relevantChunks || [],
      });
    } catch (error) {
      setFailedQuestion(question);
      // Remove the unanswered question and show the error in its place
      queryClient.setQueryData(historyKey, (old = []) => [
        ...old.slice(0, -1),
        { role: "user", content: question, timestamp: new Date().toISOString() },
        {
          role: "assistant",
          failed: true,
          content: error?.message || "Sorry, something went wrong. Please try again.",
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
      queryClient.invalidateQueries({ queryKey: queryKeys.usage });
      inputRef.current?.focus();
    }
  };

  const retry = () => {
    if (!failedQuestion) return;
    // Drop the failed exchange, then ask again
    queryClient.setQueryData(historyKey, (old = []) => old.slice(0, -2));
    send(failedQuestion);
  };

  const onKeyDown = (e) => {
    // Enter sends, Shift+Enter adds a new line; ignore Enter while an IME is composing (e.g. Amharic input)
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(message);
    }
  };

  const autoGrow = (el) => {
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  };

  if (isError) {
    return <ErrorState title="Couldn't load this chat" onRetry={refetch} />;
  }

  return (
    <section
      aria-label="Chat about this document"
      className="flex h-[70vh] min-h-[26rem] flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-xs"
    >
      <div className="flex-1 space-y-5 overflow-y-auto bg-bg/50 p-4 custom-scrollbar sm:p-6" aria-live="polite" aria-busy={sending}>
        {isLoading ? (
          <div className="space-y-4" aria-label="Loading chat history">
            <Skeleton className="h-16 w-2/3" />
            <Skeleton className="ml-auto h-10 w-1/2" />
            <Skeleton className="h-24 w-3/4" />
          </div>
        ) : history.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary-text">
              <MessageSquare className="size-6" aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-fg">Start a conversation</h3>
            <p className="mt-1 max-w-xs text-sm text-muted">Ask anything about this document and get answers based on its content.</p>
          </div>
        ) : (
          history.map((msg, index) => (
            <Message
              key={`${index}-${msg.timestamp}`}
              msg={msg}
              username={user?.username}
              onRetry={msg.failed && index === history.length - 1 ? retry : undefined}
            />
          ))
        )}
        {sending && (
          <div className="flex items-center gap-3" role="status">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-text">
              <Sparkles className="size-4" aria-hidden="true" />
            </div>
            <div className="flex gap-1 rounded-2xl rounded-bl-md border border-border bg-surface px-4 py-3.5">
              {[0, 150, 300].map((delay) => (
                <span
                  key={delay}
                  className="size-1.5 animate-bounce rounded-full bg-subtle"
                  style={{ animationDelay: `${delay}ms` }}
                />
              ))}
            </div>
            <span className="sr-only">Gobez is writing an answer</span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(message);
        }}
        className="flex items-end gap-2 border-t border-border bg-surface p-3 sm:p-4"
      >
        <label htmlFor="chat-input" className="sr-only">
          Ask a question about this document
        </label>
        <textarea
          id="chat-input"
          ref={inputRef}
          rows={1}
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            autoGrow(e.target);
          }}
          onKeyDown={onKeyDown}
          placeholder="Ask a follow up question..."
          disabled={sending}
          className="min-h-10 flex-1 resize-none rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg placeholder:text-subtle shadow-xs transition-[border-color,box-shadow] hover:border-border-strong focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/20 disabled:opacity-60"
        />
        <Button type="submit" size="icon" aria-label="Send message" disabled={sending || !message.trim()}>
          <Send className="size-4" aria-hidden="true" />
        </Button>
      </form>
    </section>
  );
};

export default ChatInterface;
