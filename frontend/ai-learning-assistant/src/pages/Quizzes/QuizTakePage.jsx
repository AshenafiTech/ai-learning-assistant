import React from "react";
import { useParams, useSearchParams } from "react-router-dom";
import QuizStart from "../../components/quizzes/QuizStart";
import QuizPlayer from "../../components/quizzes/QuizPlayer";

/**
 * /quizzes/:quizId — the start screen (Practice or Exam, or resume), and with ?attempt=<id>
 * (&q=<question>) the attempt itself, so a refresh comes back to the same question.
 */
const QuizTakePage = () => {
  const { quizId } = useParams();
  const [searchParams] = useSearchParams();
  const attemptId = searchParams.get("attempt");

  return attemptId ? (
    <QuizPlayer key={attemptId} quizId={quizId} attemptId={attemptId} />
  ) : (
    <QuizStart quizId={quizId} />
  );
};

export default QuizTakePage;
