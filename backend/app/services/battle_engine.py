"""Pure four-round debate prompts and extractive summaries."""

import re
from dataclasses import dataclass
from typing import Sequence


@dataclass(frozen=True)
class Stage:
    round: int
    key: str
    label: str
    instruction: str


STAGES: dict[int, Stage] = {
    1: Stage(
        1,
        "opening",
        "Opening Arguments",
        (
            "Open your case. State your position in the first sentence, then give two or three "
            "concrete reasons or pieces of evidence. Do not respond to an opponent yet: this is "
            "your opening statement."
        ),
    ),
    2: Stage(
        2,
        "counter",
        "Counterarguments & Challenges",
        (
            "Attack the strongest specific claim your opponent just made. Name the claim you are "
            "challenging, explain precisely why it fails or is incomplete, and defend your own "
            "position against the most obvious objection."
        ),
    ),
    3: Stage(
        3,
        "rebuttal",
        "Rebuttals & Concessions",
        (
            "Answer your opponent's strongest challenge directly. Concede any point that is genuinely "
            "correct, then explain how your position survives or has been refined. Sharpen the "
            "remaining disagreement instead of repeating your opening."
        ),
    ),
    4: Stage(
        4,
        "final",
        "Final Positions",
        (
            "State your final position and the single strongest reason for it. Identify honestly what "
            "you and your opponent now agree on and what remains genuinely unresolved. Do not introduce "
            "a brand-new line of argument."
        ),
    ),
}


def build_turn_prompt(question: str, context: str | None, stage: Stage) -> str:
    return (
        f"Question: {question.strip()}\nContext: {(context or '').strip() or 'None provided'}\n"
        f"Round {stage.round}: {stage.label}. {stage.instruction}"
    )


def build_synthesis_prompt(question: str, context: str | None, transcript: Sequence[str]) -> str:
    """Use the complete exchange so concessions in earlier rounds remain attributable."""
    return (
        f"Question: {question.strip()}\nContext: {(context or '').strip() or 'None provided'}\n\n"
        "Transcript:\n" + "\n\n".join(transcript) + "\n\n"
        "Lead with a recommendation. Explain the decisive trade-off and the strongest points "
        "from both speakers. Preserve unresolved disagreement and say what evidence would "
        "change the decision. Finish with a concrete next step."
    )


def first_sentence(text: str, limit: int = 220) -> str:
    """Extract an excerpt without inferring agreement or disagreement."""
    cleaned = " ".join(text.split())
    value = re.split(r"(?<=[.!?।。！？])\s+", cleaned, maxsplit=1)[0]
    return value if len(value) <= limit else value[:limit - 1].rstrip() + "…"


def summarize_round(stage: Stage, names: Sequence[str], turns: Sequence[str]) -> str:
    return stage.label + "\n" + "\n".join(
        f"{name}: {first_sentence(turn)}" for name, turn in zip(names, turns, strict=True)
    )
