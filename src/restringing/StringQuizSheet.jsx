import { useEffect, useRef, useState } from "react";
import { ChevronLeft, X } from "lucide-react";

import { QUIZ_QUESTIONS } from "./quizV2.js";

// "Help me choose": the same five questions as the app and the coach app, as a modal (a
// bottom sheet on phones). The answers go to the shared recommendation engine.
export default function StringQuizSheet({ onClose, onFinish }) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const sheetRef = useRef(null);
  const question = QUIZ_QUESTIONS[index];

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  useEffect(() => {
    sheetRef.current?.querySelector(".vp-quiz-option")?.focus();
  }, [index]);

  const answer = (value) => {
    const next = { ...answers, [question.key]: value };
    setAnswers(next);
    if (index + 1 < QUIZ_QUESTIONS.length) {
      setIndex(index + 1);
      return;
    }
    onFinish(next);
  };

  return (
    <div className="vp-quiz-backdrop" role="presentation" onClick={onClose}>
      <div
        ref={sheetRef}
        className="vp-quiz-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="vp-quiz-question"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="vp-quiz-top">
          {index > 0 ? (
            <button type="button" className="vp-quiz-icon" aria-label="Previous question" onClick={() => setIndex(index - 1)}><ChevronLeft size={20} /></button>
          ) : <span />}
          <span className="vp-quiz-count">Question {index + 1} of {QUIZ_QUESTIONS.length}</span>
          <button type="button" className="vp-quiz-icon" aria-label="Close" onClick={onClose}><X size={20} /></button>
        </div>
        <div className="vp-quiz-progress"><span style={{ width: `${((index + 1) / QUIZ_QUESTIONS.length) * 100}%` }} /></div>
        <h2 id="vp-quiz-question">{question.label}</h2>
        <div className="vp-quiz-options">
          {question.options.map((option) => (
            <button
              key={option.value}
              type="button"
              className="vp-opt vp-quiz-option"
              aria-pressed={answers[question.key] === option.value}
              onClick={() => answer(option.value)}
            >
              <span className="vp-radio" />
              <span className="vp-opt-text"><b>{option.label}</b>{option.hint ? <small>{option.hint}</small> : null}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
