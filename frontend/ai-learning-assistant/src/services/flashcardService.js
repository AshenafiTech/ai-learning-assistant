import { api } from "../lib/api";
import { API_PATHS } from "../utils/apiPaths";

// { success, count, data: sets[] } (each set's documentId is populated with { _id, title, fileName })
const getAllFlashcardSets = () => api.get(API_PATHS.FLASHCARDS.GET_ALL_FLASHCARD_SETS);

const getFlashcardsForDocument = (documentId) => api.get(API_PATHS.FLASHCARDS.GET_FLASHCARDS_FOR_DOC(documentId));

const reviewFlashcard = (cardId, cardIndex) =>
    api.post(API_PATHS.FLASHCARDS.REVIEW_FLASHCARDS(cardId), { cardIndex });

const toggleStar = (cardId) => api.put(API_PATHS.FLASHCARDS.TOGGLE_STAR(cardId));

const deleteFlashcardSet = (setId) => api.delete(API_PATHS.FLASHCARDS.DELETE_FLASHCARD_SET(setId));

// Card editing (keeps each card's review schedule). Each resolves to { data: updatedSet }
const addCard = (setId, card) => api.post(`/api/flashcards/${setId}/cards`, card);
const updateCard = (cardId, changes) => api.put(`/api/flashcards/cards/${cardId}`, changes);
const deleteCard = (cardId) => api.delete(`/api/flashcards/cards/${cardId}`);

const flashcardService = {
    addCard,
    updateCard,
    deleteCard, getAllFlashcardSets, getFlashcardsForDocument, reviewFlashcard, toggleStar, deleteFlashcardSet };

export default flashcardService;
