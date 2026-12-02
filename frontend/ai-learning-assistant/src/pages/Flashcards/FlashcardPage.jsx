import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Star,
  Sparkles,
  BookOpen,
  Shuffle,
} from "lucide-react";
import toast from "react-hot-toast";
import moment from "moment";

import Flashcard from "../../components/flashcards/Flashcard";
import Spinner from "../../components/common/Spinner";
import flashcardService from "../../services/flashcardService";
import documentService from "../../services/documentService";
import aiService from "../../services/aiService";
import { getErrorMessage } from "../../utils/errorMessage";

const FlashcardPage = () => {
  const { id: documentId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedSetId = searchParams.get("set");

  const [documentTitle, setDocumentTitle] = useState("");
  const [sets, setSets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [starredOnly, setStarredOnly] = useState(false);
  const [order, setOrder] = useState(null); // shuffled card order (array of card ids) or null
  const [reviewing, setReviewing] = useState(false);

  const loadSets = useCallback(async () => {
    const res = await flashcardService.getFlashcardsForDocument(documentId);
    const list = Array.isArray(res?.data) ? res.data : [];
    setSets(list);
    const title = list[0]?.documentId?.title;
    if (title) setDocumentTitle(title);
    return list;
  }, [documentId]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [, doc] = await Promise.all([
          loadSets(),
          documentService.getDocumentById(documentId).catch(() => null),
        ]);
        if (!cancelled && doc?.title) setDocumentTitle(doc.title);
      } catch (error) {
        if (!cancelled) toast.error(getErrorMessage(error, "Failed to load flashcards."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [documentId, loadSets]);

  const selectedSet = useMemo(
    () => sets.find((s) => s._id === requestedSetId) || sets[0] || null,
    [sets, requestedSetId]
  );

  const visibleCards = useMemo(() => {
    if (!selectedSet) return [];
    let cards = selectedSet.cards || [];
    if (starredOnly) cards = cards.filter((c) => c.isStarred);
    if (order) {
      const pos = new Map(order.map((cardId, i) => [cardId, i]));
      cards = [...cards].sort((a, b) => (pos.get(a._id) ?? 0) - (pos.get(b._id) ?? 0));
    }
    return cards;
  }, [selectedSet, starredOnly, order]);

  const safeIndex = Math.min(currentIndex, Math.max(visibleCards.length - 1, 0));
  const currentCard = visibleCards[safeIndex];
  const total = visibleCards.length;

  const selectSet = (setId) => {
    setSearchParams(setId ? { set: setId } : {}, { replace: true });
    setCurrentIndex(0);
    setOrder(null);
    setStarredOnly(false);
  };

  const goNext = useCallback(() => {
    setCurrentIndex((i) => Math.min(i + 1, Math.max(total - 1, 0)));
  }, [total]);

  const goPrev = useCallback(() => {
    setCurrentIndex((i) => Math.max(i - 1, 0));
  }, []);

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e) => {
      if (e.target instanceof HTMLElement && ["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext, goPrev]);

  const updateCard = (cardId, patch) => {
    setSets((prev) =>
      prev.map((s) =>
        s._id !== selectedSet?._id
          ? s
          : { ...s, cards: s.cards.map((c) => (c._id === cardId ? { ...c, ...patch(c) } : c)) }
      )
    );
  };

  const handleToggleStar = async (cardId) => {
    try {
      await flashcardService.toggleStar(cardId);
      updateCard(cardId, (c) => ({ isStarred: !c.isStarred }));
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to update star."));
    }
  };

  const handleMarkReviewed = async () => {
    if (!currentCard || reviewing) return;
    setReviewing(true);
    try {
      await flashcardService.reviewFlashcard(currentCard._id);
      updateCard(currentCard._id, (c) => ({
        reviewCount: (c.reviewCount || 0) + 1,
        lastReviewed: new Date().toISOString(),
      }));
      if (safeIndex < total - 1) {
        goNext();
      } else {
        toast.success("Nice! You've reached the end of this set.");
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to mark as reviewed."));
    } finally {
      setReviewing(false);
    }
  };

  const handleShuffle = () => {
    const ids = (selectedSet?.cards || []).map((c) => c._id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setOrder(ids);
    setCurrentIndex(0);
  };

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await aiService.generateFlashcards(documentId);
      toast.success("Flashcards generated!");
      await loadSets();
      if (res?.data?._id) selectSet(res.data._id);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to generate flashcards."));
    } finally {
      setGenerating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Spinner />
      </div>
    );
  }

  const setCards = selectedSet?.cards || [];
  const reviewedCount = setCards.filter((c) => c.reviewCount > 0).length;
  const starredCount = setCards.filter((c) => c.isStarred).length;

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-4 flex items-center justify-between gap-3 flex-wrap">
        <Link
          to={`/documents/${documentId}`}
          className="group inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-700 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          Back to Document
        </Link>
        <Link
          to="/flashcards"
          className="text-sm font-medium text-indigo-600/80 hover:text-indigo-700 transition-colors"
        >
          All flashcard sets
        </Link>
      </div>

      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
          {documentTitle || "Flashcards"}
        </h1>
        <p className="text-sm text-indigo-600/70 mt-1">Study mode · use ← → to navigate</p>
      </div>

      {sets.length === 0 ? (
        <div className="bg-white/90 backdrop-blur-xl border border-indigo-100/60 rounded-2xl shadow-xl shadow-indigo-200/30 px-8 py-16 text-center">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-br from-cyan-100 to-cyan-200 mb-6">
            <BookOpen className="w-10 h-10 text-cyan-600" strokeWidth={2} />
          </div>
          <h3 className="text-xl font-bold text-slate-900 mb-2">No flashcards yet</h3>
          <p className="text-sm text-indigo-600/70 mb-8 max-w-sm mx-auto">
            Generate a set of AI flashcards from this document to start studying.
          </p>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating}
            className="inline-flex items-center gap-2 px-8 h-12 bg-gradient-to-r from-cyan-400 to-cyan-600 hover:from-cyan-500 hover:to-cyan-700 text-white text-sm font-semibold rounded-xl shadow-lg shadow-cyan-500/30 transition-all duration-200 disabled:opacity-60 disabled:cursor-wait"
          >
            {generating ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" /> Generate Flashcards
              </>
            )}
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Set picker */}
          {sets.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {sets.map((s, i) => (
                <button
                  key={s._id}
                  type="button"
                  onClick={() => selectSet(s._id)}
                  className={`px-4 py-2 rounded-xl text-sm font-semibold border transition-all duration-200 ${
                    s._id === selectedSet?._id
                      ? "bg-gradient-to-r from-cyan-400 to-cyan-600 text-white border-transparent shadow-lg shadow-cyan-500/30"
                      : "bg-white text-cyan-700 border-cyan-200 hover:bg-cyan-50"
                  }`}
                  title={`Created ${moment(s.createdAt).format("MMM D, YYYY h:mm A")}`}
                >
                  Set {sets.length - i} · {s.cards?.length || 0} cards
                </button>
              ))}
            </div>
          )}

          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-green-50 border border-green-200 rounded-lg font-semibold text-green-700">
                <CheckCircle2 className="w-3.5 h-3.5" /> {reviewedCount}/{setCards.length} reviewed
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-50 border border-amber-200 rounded-lg font-semibold text-amber-700">
                <Star className="w-3.5 h-3.5" /> {starredCount} starred
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setStarredOnly((v) => !v);
                  setCurrentIndex(0);
                }}
                disabled={starredCount === 0 && !starredOnly}
                className={`inline-flex items-center gap-1.5 px-3 h-9 rounded-xl text-xs font-semibold border transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed ${
                  starredOnly
                    ? "bg-amber-500 text-white border-transparent"
                    : "bg-white text-amber-700 border-amber-200 hover:bg-amber-50"
                }`}
              >
                <Star className="w-3.5 h-3.5" /> Starred only
              </button>
              <button
                type="button"
                onClick={handleShuffle}
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl text-xs font-semibold border bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50 transition-all duration-200"
              >
                <Shuffle className="w-3.5 h-3.5" /> Shuffle
              </button>
            </div>
          </div>

          {/* Card */}
          {currentCard ? (
            <>
              <Flashcard
                key={currentCard._id}
                flashcard={currentCard}
                onToggleStar={handleToggleStar}
              />

              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={goPrev}
                  disabled={safeIndex === 0}
                  className="group inline-flex items-center gap-2 px-5 h-12 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-all duration-200 shadow-md shadow-indigo-200/30 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-5 h-5" />
                  Previous
                </button>

                <div className="px-5 h-12 inline-flex items-center rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 text-white font-semibold shadow-lg shadow-indigo-500/30 text-sm">
                  {safeIndex + 1} / {total}
                </div>

                <button
                  type="button"
                  onClick={goNext}
                  disabled={safeIndex >= total - 1}
                  className="group inline-flex items-center gap-2 px-5 h-12 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-all duration-200 shadow-md shadow-indigo-200/30 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Next
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>

              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={handleMarkReviewed}
                  disabled={reviewing}
                  className="inline-flex items-center gap-2 px-6 h-11 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white text-sm font-semibold rounded-xl shadow-lg shadow-green-500/30 transition-all duration-200 disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {reviewing ? "Saving..." : "Got it — mark reviewed"}
                </button>
                <p className="text-xs text-indigo-600/70">
                  {currentCard.reviewCount > 0
                    ? `Reviewed ${currentCard.reviewCount}× · last ${moment(currentCard.lastReviewed).fromNow()}`
                    : "Not reviewed yet"}
                </p>
              </div>
            </>
          ) : (
            <div className="bg-white/90 border border-indigo-100/60 rounded-2xl p-10 text-center text-sm text-indigo-600/80">
              {starredOnly ? "No starred cards in this set." : "This set has no cards."}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default FlashcardPage;
