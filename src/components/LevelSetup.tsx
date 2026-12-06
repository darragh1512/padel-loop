"use client";

// Setting a starting level: six short questions, or a level from Playtomic.
// Used on the welcome screen and on your own profile until your first counted
// match (after that, only results move a level). It doesn't save anything
// itself: it tells the screen around it what's been chosen, and that screen
// saves it with setStartingLevel().

import { useEffect, useMemo, useState } from "react";
import Icon from "@/components/ios/Icon";
import { formatLevel, levelBand, levelFromAnswers, parsePlaytomicLevel, QUESTIONS } from "@/lib/level";

export type LevelChoice = { level: number; source: "questionnaire" | "playtomic" };

export default function LevelSetup({ onChange }: { onChange: (choice: LevelChoice | null) => void }) {
  const [mode, setMode] = useState<"questions" | "playtomic">("questions");
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [typed, setTyped] = useState("");
  const [touched, setTouched] = useState(false);

  const answeredAll = QUESTIONS.every((q) => answers[q.id] != null);
  const parsed = useMemo(() => parsePlaytomicLevel(typed), [typed]);

  const choice: LevelChoice | null =
    mode === "questions"
      ? answeredAll ? { level: levelFromAnswers(answers), source: "questionnaire" } : null
      : "value" in parsed ? { level: parsed.value, source: "playtomic" } : null;

  useEffect(() => {
    onChange(choice);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice?.level, choice?.source]);

  const answered = Object.keys(answers).length;

  return (
    <div>
      <div style={{ display: "flex", padding: "0 16px" }}>
        <div className="ios-seg" style={{ flex: 1, height: 36 }} role="group" aria-label="How to set your level">
          <button type="button" aria-pressed={mode === "questions"} style={{ flex: 1 }} onClick={() => setMode("questions")}>
            Answer 6 Questions
          </button>
          <button type="button" aria-pressed={mode === "playtomic"} style={{ flex: 1 }} onClick={() => setMode("playtomic")}>
            I Have a Playtomic Level
          </button>
        </div>
      </div>

      {mode === "questions" ? (
        <>
          {QUESTIONS.map((q, qi) => (
            <fieldset key={q.id} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
              <legend style={{ display: "block", width: "100%", margin: "18px 0 0", padding: "0 20px 8px" }}>
                <span className="ios-fn ios-sec" style={{ display: "block" }}>
                  {qi + 1} of {QUESTIONS.length}
                </span>
                <span className="ios-hl" style={{ display: "block" }}>{q.question}</span>
              </legend>
              <div className="ios-list" role="radiogroup" aria-label={q.question}>
                {q.options.map((option, oi) => {
                  const on = answers[q.id] === oi;
                  return (
                    <button
                      key={option}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      className="ios-row ios-toggle-row"
                      style={{ padding: "11px 16px", minHeight: 44 }}
                      onClick={() => setAnswers((a) => ({ ...a, [q.id]: oi }))}
                    >
                      <span className="ios-grow ios-bd">{option}</span>
                      <span className="ios-acc" style={{ width: 18, flex: "none" }}>
                        {on && <Icon name="check" size={18} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
          <LevelResult
            level={choice?.level ?? null}
            waiting={`${answered} of ${QUESTIONS.length} answered. Answer them all to see your starting level.`}
            note="Your level then moves with your results in competitive games."
          />
        </>
      ) : (
        <>
          <div className="ios-list" style={{ marginTop: 18 }}>
            <label className="ios-row ios-form-row" style={{ "--ios-label-w": "120px" } as React.CSSProperties}>
              <span className="ios-bd">Playtomic level</span>
              <input
                className="ios-input"
                type="text"
                inputMode="decimal"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onBlur={() => setTouched(true)}
                placeholder="For example 3.5"
                aria-invalid={touched && typed !== "" && "error" in parsed}
                aria-describedby="playtomic-help"
                autoComplete="off"
              />
            </label>
          </div>
          <div id="playtomic-help" className="ios-fn ios-sec" style={{ padding: "8px 32px 0" }}>
            {touched && typed !== "" && "error" in parsed ? (
              <span className="ios-destructive" role="alert">{parsed.error}</span>
            ) : (
              "Find it on your Playtomic profile. We use the same 0 to 7 scale."
            )}
          </div>
          <LevelResult
            level={choice?.level ?? null}
            waiting="Type your level to use it here."
            note="It starts as your level here, then moves with your results."
          />
        </>
      )}
    </div>
  );
}

function LevelResult({ level, waiting, note }: { level: number | null; waiting: string; note: string }) {
  return (
    <div className="ios-card ios-level-result" style={{ margin: "18px 16px 0" }} aria-live="polite">
      {level == null ? (
        <p className="ios-fn ios-sec" style={{ margin: 0 }}>{waiting}</p>
      ) : (
        <>
          <span className="ios-fn ios-sec">Your starting level</span>
          <span className="ios-level-big">{formatLevel(level)}</span>
          <span className="ios-sh">{levelBand(level)}</span>
          <p className="ios-fn ios-sec" style={{ margin: "6px 0 0" }}>{note}</p>
        </>
      )}
    </div>
  );
}
