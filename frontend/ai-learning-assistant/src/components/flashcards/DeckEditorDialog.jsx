import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import flashcardService from "../../services/flashcardService";
import { queryKeys } from "../../lib/queryClient";
import { timeAgo } from "../../lib/format";
import { Badge, Button, Dialog, Field } from "../ui";
import { cardStatus } from "./deckStats";

const STATUS_TONE = { new: "info", due: "warning", learning: "primary", scheduled: "neutral" };

/** Status chip for a card: New, Due now, Learning, or "Due in 4 days". */
const StatusChip = ({ card }) => {
  const { t } = useTranslation("flashcards");
  const status = cardStatus(card);
  const label =
    status.key === "scheduled"
      ? t("editor.status.scheduled", { time: timeAgo(status.dueAt) })
      : t(`editor.status.${status.key}`);
  return <Badge tone={STATUS_TONE[status.key]}>{label}</Badge>;
};

// Ctrl/Cmd + Enter submits from a textarea
const submitOnModEnter = (onSubmit) => (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    onSubmit();
  }
};

const documentIdOf = (deck) =>
  deck?.documentId && typeof deck.documentId === "object" ? deck.documentId._id : deck?.documentId;

/** One card in the editor: view, inline edit and delete (with an inline confirmation). */
const CardRow = ({ card, index, onSave, onDelete, saving, deleting }) => {
  const { t } = useTranslation("flashcards");
  const [mode, setMode] = useState("view"); // view | edit | confirmDelete
  const [draft, setDraft] = useState({ question: card.question, answer: card.answer });
  const [error, setError] = useState("");

  const startEdit = () => {
    setDraft({ question: card.question, answer: card.answer });
    setError("");
    setMode("edit");
  };

  const save = async () => {
    const question = draft.question.trim();
    const answer = draft.answer.trim();
    if (!question || !answer) {
      setError(t("editor.required"));
      return;
    }
    const ok = await onSave(card._id, { question, answer });
    if (ok) setMode("view");
  };

  return (
    <li className="rounded-xl border border-border bg-surface p-3 sm:p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-subtle">{t("editor.cardNumber", { n: index + 1 })}</span>
        <StatusChip card={card} />
      </div>

      {mode === "edit" ? (
        <div className="space-y-3">
          <Field
            as="textarea"
            rows={2}
            label={t("editor.question")}
            value={draft.question}
            onChange={(e) => setDraft((d) => ({ ...d, question: e.target.value }))}
            maxLength={1000}
            autoFocus
          />
          <Field
            as="textarea"
            rows={3}
            label={t("editor.answer")}
            value={draft.answer}
            onChange={(e) => setDraft((d) => ({ ...d, answer: e.target.value }))}
            onKeyDown={submitOnModEnter(save)}
            maxLength={2000}
            error={error || undefined}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setMode("view")} disabled={saving}>
              {t("common:actions.cancel")}
            </Button>
            <Button size="sm" leftIcon={Check} onClick={save} loading={saving}>
              {t("editor.save")}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className="whitespace-pre-wrap text-sm font-medium text-fg">{card.question}</p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{card.answer}</p>

          {mode === "confirmDelete" ? (
            <div
              role="alert"
              className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-danger-soft px-3 py-2"
            >
              <span className="text-sm font-medium text-danger">{t("editor.deleteConfirm")}</span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setMode("view")} disabled={deleting}>
                  {t("common:actions.cancel")}
                </Button>
                <Button variant="danger" size="sm" loading={deleting} onClick={() => onDelete(card._id)}>
                  {t("editor.delete")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex justify-end gap-1">
              <Button
                variant="ghost"
                size="sm"
                leftIcon={Pencil}
                onClick={startEdit}
                aria-label={t("editor.editLabel", { n: index + 1 })}
              >
                {t("editor.edit")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={Trash2}
                onClick={() => setMode("confirmDelete")}
                aria-label={t("editor.deleteLabel", { n: index + 1 })}
                className="text-danger hover:text-danger"
              >
                {t("editor.delete")}
              </Button>
            </div>
          )}
        </>
      )}
    </li>
  );
};

/**
 * Edit a flashcard deck: add, edit and delete cards. Editing keeps each card's review schedule.
 * `deck` should come from a live query so changes show immediately.
 */
const DeckEditorDialog = ({ open, onClose, deck, title }) => {
  const { t } = useTranslation("flashcards");
  const queryClient = useQueryClient();
  const [newCard, setNewCard] = useState({ question: "", answer: "" });
  const [addError, setAddError] = useState("");
  const docId = documentIdOf(deck);

  // Put the server's updated deck into both cached lists, then refresh everything derived from cards
  const applyUpdatedDeck = (updated) => {
    if (!updated?._id) return;
    const merge = (list) =>
      list.map((set) => (set._id === updated._id ? { ...set, ...updated, documentId: set.documentId } : set));
    const update = (old) => {
      if (Array.isArray(old)) return merge(old);
      if (old && Array.isArray(old.data)) return { ...old, data: merge(old.data) };
      return old;
    };
    queryClient.setQueryData(queryKeys.flashcardSets, update);
    if (docId) queryClient.setQueryData(queryKeys.flashcardsForDocument(docId), update);
    queryClient.invalidateQueries({ queryKey: queryKeys.flashcardSets });
    if (docId) queryClient.invalidateQueries({ queryKey: queryKeys.flashcardsForDocument(docId) });
    queryClient.invalidateQueries({ queryKey: ["review"] });
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
  };

  const onError = (err) => toast.error(err?.message || t("common:errors.generic"));

  const addMutation = useMutation({
    mutationFn: (card) => flashcardService.addCard(deck._id, card),
    onSuccess: (res) => {
      applyUpdatedDeck(res?.data);
      setNewCard({ question: "", answer: "" });
      toast.success(t("editor.added"));
    },
    onError,
  });

  const updateMutation = useMutation({
    mutationFn: ({ cardId, changes }) => flashcardService.updateCard(cardId, changes),
    onSuccess: (res) => {
      applyUpdatedDeck(res?.data);
      toast.success(t("editor.saved"));
    },
    onError,
  });

  const deleteMutation = useMutation({
    mutationFn: (cardId) => flashcardService.deleteCard(cardId),
    onSuccess: (res) => {
      applyUpdatedDeck(res?.data);
      toast.success(t("editor.deleted"));
    },
    onError,
  });

  const addCard = () => {
    const question = newCard.question.trim();
    const answer = newCard.answer.trim();
    if (!question || !answer) {
      setAddError(t("editor.required"));
      return;
    }
    setAddError("");
    addMutation.mutate({ question, answer });
  };

  const saveCard = (cardId, changes) =>
    updateMutation.mutateAsync({ cardId, changes }).then(
      () => true,
      () => false
    );

  const cards = deck?.cards || [];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={t("editor.title")}
      description={t("editor.description", { count: cards.length, title })}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          addCard();
        }}
        className="space-y-3 rounded-xl border border-border bg-surface-2/60 p-3 sm:p-4"
        aria-label={t("editor.addTitle")}
      >
        <h3 className="text-sm font-semibold text-fg">{t("editor.addTitle")}</h3>
        <Field
          as="textarea"
          rows={2}
          label={t("editor.question")}
          placeholder={t("editor.questionPlaceholder")}
          value={newCard.question}
          onChange={(e) => setNewCard((c) => ({ ...c, question: e.target.value }))}
          maxLength={1000}
        />
        <Field
          as="textarea"
          rows={2}
          label={t("editor.answer")}
          placeholder={t("editor.answerPlaceholder")}
          value={newCard.answer}
          onChange={(e) => setNewCard((c) => ({ ...c, answer: e.target.value }))}
          onKeyDown={submitOnModEnter(addCard)}
          maxLength={2000}
          hint={addError ? undefined : t("editor.addHint")}
          error={addError || undefined}
        />
        <div className="flex justify-end">
          <Button type="submit" leftIcon={Plus} loading={addMutation.isPending}>
            {t("editor.add")}
          </Button>
        </div>
      </form>

      {cards.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-border-strong px-4 py-8 text-center text-sm text-muted">
          {t("editor.empty")}
        </p>
      ) : (
        <ol className="mt-6 space-y-3" aria-label={t("editor.listLabel")}>
          {cards.map((card, index) => (
            <CardRow
              key={card._id}
              card={card}
              index={index}
              onSave={saveCard}
              onDelete={(cardId) => deleteMutation.mutate(cardId)}
              saving={updateMutation.isPending && updateMutation.variables?.cardId === card._id}
              deleting={deleteMutation.isPending && deleteMutation.variables === card._id}
            />
          ))}
        </ol>
      )}

      <div className="mt-6 flex justify-end">
        <Button variant="secondary" leftIcon={X} onClick={onClose}>
          {t("editor.done")}
        </Button>
      </div>
    </Dialog>
  );
};

export default DeckEditorDialog;
