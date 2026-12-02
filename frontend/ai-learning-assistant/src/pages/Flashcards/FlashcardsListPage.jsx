import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Trash2, Star, CheckCircle2, ArrowRight, FileText, Layers } from "lucide-react";
import toast from "react-hot-toast";
import moment from "moment";

import flashcardService from "../../services/flashcardService";
import Spinner from "../../components/common/Spinner";
import Modal from "../../components/common/Modal";
import { getErrorMessage } from "../../utils/errorMessage";

const FlashcardsListPage = () => {
  const [sets, setSets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [setToDelete, setSetToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchSets = async () => {
    try {
      const res = await flashcardService.getAllFlashcardSets();
      setSets(Array.isArray(res?.data) ? res.data : []);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to load flashcard sets."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSets();
  }, []);

  const handleConfirmDelete = async () => {
    if (!setToDelete) return;
    setDeleting(true);
    try {
      await flashcardService.deleteFlashcardSet(setToDelete._id);
      setSets((prev) => prev.filter((s) => s._id !== setToDelete._id));
      toast.success("Flashcard set deleted.");
      setSetToDelete(null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to delete flashcard set."));
    } finally {
      setDeleting(false);
    }
  };

  const totalCards = sets.reduce((sum, s) => sum + (s.cards?.length || 0), 0);
  const reviewedCards = sets.reduce(
    (sum, s) => sum + (s.cards || []).filter((c) => c.reviewCount > 0).length,
    0
  );

  const renderContent = () => {
    if (loading) {
      return (
        <div className="flex items-center justify-center min-h-[400px]">
          <Spinner />
        </div>
      );
    }

    if (sets.length === 0) {
      return (
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center max-w-md">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-br from-cyan-100 to-cyan-200 shadow-lg shadow-cyan-200/30 mb-6">
              <BookOpen className="w-10 h-10 text-cyan-600" strokeWidth={1.75} />
            </div>
            <h3 className="text-xl font-medium text-slate-900 tracking-tight mb-2">
              No Flashcard Sets Yet
            </h3>
            <p className="text-sm text-indigo-600/70 mb-6">
              Open one of your documents and generate flashcards from its Flashcards tab.
            </p>
            <Link
              to="/documents"
              className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white text-sm font-semibold rounded-xl transition-all duration-200 shadow-lg shadow-indigo-500/30"
            >
              <FileText className="w-4 h-4" strokeWidth={2.5} />
              Go to Documents
            </Link>
          </div>
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {sets.map((set) => {
          const doc = set.documentId && typeof set.documentId === "object" ? set.documentId : null;
          const docId = doc?._id || (typeof set.documentId === "string" ? set.documentId : null);
          const cards = set.cards || [];
          const reviewed = cards.filter((c) => c.reviewCount > 0).length;
          const starred = cards.filter((c) => c.isStarred).length;
          const pct = cards.length ? Math.round((reviewed / cards.length) * 100) : 0;

          return (
            <div
              key={set._id}
              className="group relative bg-gradient-to-br from-white to-cyan-50/20 backdrop-blur-xl border-2 border-cyan-100/70 rounded-2xl shadow-md shadow-cyan-200/20 p-6 hover:border-cyan-200 hover:shadow-xl hover:shadow-cyan-200/30 hover:-translate-y-1 transition-all duration-300 flex flex-col"
            >
              <button
                type="button"
                onClick={() => setSetToDelete(set)}
                className="absolute top-4 right-4 p-2 text-indigo-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all duration-200 sm:opacity-0 sm:group-hover:opacity-100 z-10"
                aria-label="Delete flashcard set"
              >
                <Trash2 className="w-4 h-4" strokeWidth={2.5} />
              </button>

              <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-400 to-cyan-600 shadow-lg shadow-cyan-500/30 mb-4">
                <BookOpen className="w-6 h-6 text-white" strokeWidth={2.5} />
              </div>

              <h3
                className="text-base font-semibold text-slate-900 truncate pr-8"
                title={doc?.title || "Deleted document"}
              >
                {doc?.title || "Deleted document"}
              </h3>
              <p className="text-xs font-medium text-indigo-600/70 uppercase tracking-wide mt-1">
                Created {moment(set.createdAt).fromNow()}
              </p>

              <div className="flex flex-wrap items-center gap-2 mt-4 text-xs">
                <span className="px-2.5 py-1.5 bg-cyan-50 border border-cyan-200 rounded-lg font-semibold text-cyan-700">
                  {cards.length} {cards.length === 1 ? "card" : "cards"}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-green-50 border border-green-200 rounded-lg font-semibold text-green-700">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {reviewed} reviewed
                </span>
                {starred > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-50 border border-amber-200 rounded-lg font-semibold text-amber-700">
                    <Star className="w-3.5 h-3.5" /> {starred}
                  </span>
                )}
              </div>

              <div className="mt-4">
                <div className="h-1.5 bg-cyan-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-cyan-600 rounded-full transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="text-[11px] text-indigo-600/70 mt-1.5">{pct}% reviewed</p>
              </div>

              <div className="mt-5 pt-4 border-t border-cyan-100">
                {docId && doc ? (
                  <Link
                    to={`/documents/${docId}/flashcards?set=${set._id}`}
                    className="group/btn w-full inline-flex items-center justify-center gap-2 h-11 px-4 bg-gradient-to-r from-cyan-400 to-cyan-600 hover:from-cyan-500 hover:to-cyan-700 text-white text-sm font-semibold rounded-xl shadow-lg shadow-cyan-500/30 transition-all duration-200"
                  >
                    Study Set
                    <ArrowRight className="w-4 h-4 group-hover/btn:translate-x-0.5 transition-transform" />
                  </Link>
                ) : (
                  <p className="text-xs text-center text-slate-500">
                    The source document was deleted.
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="relative max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
        <div>
          <h1 className="text-2xl font-medium text-slate-900 tracking-tight mb-2">
            Flashcards
          </h1>
          <p className="text-indigo-600/80 text-sm">
            All your flashcard sets across documents.
          </p>
        </div>
        {!loading && sets.length > 0 && (
          <div className="flex items-center gap-3 text-sm">
            <span className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-indigo-100 rounded-xl text-indigo-700 font-medium">
              <Layers className="w-4 h-4" /> {sets.length} {sets.length === 1 ? "set" : "sets"}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-indigo-100 rounded-xl text-indigo-700 font-medium">
              <CheckCircle2 className="w-4 h-4" /> {reviewedCards}/{totalCards} reviewed
            </span>
          </div>
        )}
      </div>

      {renderContent()}

      <Modal
        isOpen={Boolean(setToDelete)}
        onClose={() => !deleting && setSetToDelete(null)}
        title="Delete Flashcard Set?"
        centered
        size="md"
      >
        <div className="space-y-6">
          <p className="text-sm text-indigo-600/80 leading-relaxed">
            This permanently deletes the {setToDelete?.cards?.length || 0} cards in this set
            {setToDelete?.documentId?.title ? ` for "${setToDelete.documentId.title}"` : ""}.
          </p>
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setSetToDelete(null)}
              disabled={deleting}
              className="px-6 h-11 border-2 border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-700 text-sm font-semibold rounded-xl transition-all duration-200 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="px-6 h-11 bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white text-sm font-semibold rounded-xl transition-all duration-200 shadow-lg shadow-pink-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {deleting ? "Deleting..." : "Delete Set"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default FlashcardsListPage;
