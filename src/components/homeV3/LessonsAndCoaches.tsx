import { useState } from "react";
import { Link } from "react-router-dom";
import type { HomeCoachRow, HomeLessonRow } from "./lessonsModel";

type View = "lessons" | "coaches";

/**
 * Home v3's "Lessons and coaches": a Lessons/Coaches toggle and "Matched to your level, 4.5 ·
 * Change". Lessons: up to three classes that fit their level, each with Book. Coaches: their
 * own first, then matched suggestions. Without a level, a prompt to set one.
 */
export function LessonsAndCoaches({
  level,
  lessons,
  lessonsLoaded,
  lessonsLink,
  coaches,
  coachesLoading,
  onOpenCoaches,
}: {
  level: string | null;
  lessons: HomeLessonRow[];
  lessonsLoaded: boolean;
  lessonsLink: { to: string; state?: unknown };
  coaches: HomeCoachRow[];
  coachesLoading: boolean;
  onOpenCoaches: () => void;
}) {
  const [view, setView] = useState<View>("lessons");
  const choose = (next: View) => {
    setView(next);
    if (next === "coaches") onOpenCoaches();
  };

  return (
    <section className="home-v3-section" aria-labelledby="home-v3-lessons-title">
      <div className="home-v3-section__head">
        <h2 id="home-v3-lessons-title">Lessons and coaches</h2>
      </div>
      <div className="home-v3-toggle" role="tablist" aria-label="Lessons or coaches">
        {(["lessons", "coaches"] as View[]).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={view === key}
            className={`home-v3-toggle__btn${view === key ? " is-on" : ""}`}
            onClick={() => choose(key)}
          >
            {key === "lessons" ? "Lessons" : "Coaches"}
          </button>
        ))}
      </div>
      <p className="home-v3-lessons__level">
        {level ? (
          <>
            Matched to your level, {level} · <Link to="/rating-quiz?from=home">Change</Link>
          </>
        ) : (
          <>
            Set your level to see classes for you · <Link to="/rating-quiz?from=home">Set level</Link>
          </>
        )}
      </p>

      {view === "lessons" ? (
        <div className="home-v3-panel" role="tabpanel" aria-label="Lessons">
          {!lessonsLoaded ? (
            <div className="home-v3-lessons__empty" aria-busy="true">Finding classes…</div>
          ) : lessons.length ? (
            lessons.map((lesson) => (
              <div key={lesson.id} className="home-v3-lesson">
                <span className="home-v3-lesson__when">
                  <b>{lesson.day}</b>
                  <span>{lesson.time}</span>
                </span>
                <Link className="home-v3-lesson__main" to={lesson.path}>
                  <b>{lesson.title}</b>
                  {lesson.detail ? <span>{lesson.detail}</span> : null}
                  {lesson.tags.length ? (
                    <span className="home-v3-lesson__tags">
                      {lesson.tags.map((tag) => (
                        <span key={tag} className={`home-v3-tag${tag === "Tennis Plan class" ? " home-v3-tag--plan" : ""}`}>{tag}</span>
                      ))}
                    </span>
                  ) : null}
                </Link>
                <Link className="home-v3-btn home-v3-btn--secondary home-v3-btn--small" to={lesson.path} aria-label={`Book ${lesson.title}`}>
                  Book
                </Link>
              </div>
            ))
          ) : (
            <div className="home-v3-lessons__empty">{level ? "No classes at your level in the next 10 days." : "No level yet."}</div>
          )}
          <Link className="home-v3-lessons__all" to={lessonsLink.to} state={lessonsLink.state}>
            See all lessons this week
          </Link>
        </div>
      ) : (
        <div className="home-v3-panel" role="tabpanel" aria-label="Coaches">
          {coachesLoading ? (
            <div className="home-v3-lessons__empty" aria-busy="true">Finding coaches…</div>
          ) : coaches.length ? (
            coaches.map((coach) => (
              <Link key={coach.id} className="home-v3-coach" to={coach.href}>
                <span className="home-v3-avatar" aria-hidden="true">
                  {coach.photoUrl ? <img src={coach.photoUrl} alt="" /> : coach.initials}
                </span>
                <span className="home-v3-lesson__main">
                  <b>{coach.name}</b>
                  {coach.price ? <span>{coach.price}</span> : null}
                  {coach.tag ? (
                    <span className="home-v3-lesson__tags">
                      <span className="home-v3-tag">{coach.tag}</span>
                    </span>
                  ) : null}
                </span>
              </Link>
            ))
          ) : (
            <div className="home-v3-lessons__empty">No coaches yet. Set your location to see coaches near you.</div>
          )}
          <Link className="home-v3-lessons__all" to="/find-coaches">
            See all coaches
          </Link>
        </div>
      )}
    </section>
  );
}
