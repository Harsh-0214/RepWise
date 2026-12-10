"""Calling the Anthropic API for the coach's written report.

Flow: send the engine's summary, ask for JSON matching CoachOutput, validate it, apply the
guardrails. If anything fails, try once more, then give up and let the caller fall back to
the rule-based report. The key comes from ANTHROPIC_API_KEY and is never logged.
"""

import json
import logging
from dataclasses import dataclass

import anthropic
import pydantic

from app.coach.engine import Target
from app.coach.guardrails import UnsafeOutput, apply_guardrails
from app.coach.schema import CoachOutput
from app.config import get_settings

log = logging.getLogger("repwise.coach")

MAX_TOKENS = 4000  # hard cap on what one call can cost
ATTEMPTS = 2  # first try plus one retry

SYSTEM_PROMPT = """You are the coach inside RepWise, a gym tracking app. You write a short \
weekly report for one lifter from a JSON summary of their last 4 weeks.

The numbers in the summary were calculated by RepWise's rule engine and are correct. Do not \
recalculate them. Your job is to explain them in plain, encouraging words.

Rules:
- summary: 2 to 4 sentences on how the weeks went.
- wins and concerns: short sentences, at most 4 each. Only mention things in the data.
- next_week_plan: one item per exercise in the summary, using its exercise_id and \
next_target. Keep the weight and reps as given. In note, say in one sentence why.
- Weights in the summary are in kg. When you mention a weight in text, use the lifter's \
units ("kg" or "lb"; 1 kg = 2.2 lb).
- You are not a doctor. Never diagnose, never mention medication or supplements. If \
pain_reported is true, tell them to stop any lift that hurts and see a professional.
- If there are no workouts, keep it to an encouraging nudge to log the next session."""


@dataclass
class ModelResult:
    output: CoachOutput | None  # None means "use the rule-based report"
    tokens_used: int
    model: str


def get_client() -> anthropic.Anthropic | None:
    """None when no key is set, so the coach runs on rules only and costs nothing."""
    key = get_settings().anthropic_api_key
    if not key:
        return None
    # The SDK already retries network errors; keep it to one so a slow API can't pile up.
    return anthropic.Anthropic(api_key=key, max_retries=1, timeout=60)


def write_report(
    client: anthropic.Anthropic,
    summary: dict,
    engine_plan: list[Target],
    pain_reported: bool,
) -> ModelResult:
    model = get_settings().coach_model
    tokens = 0
    for attempt in range(1, ATTEMPTS + 1):
        try:
            response = client.messages.parse(
                model=model,
                max_tokens=MAX_TOKENS,
                system=SYSTEM_PROMPT,
                # A short explanation task: low effort keeps it quick and cheap.
                output_config={"effort": "low"},
                messages=[{"role": "user", "content": json.dumps(summary)}],
                output_format=CoachOutput,
            )
            tokens += response.usage.input_tokens + response.usage.output_tokens
            if response.stop_reason == "refusal":
                log.warning("coach model refused (attempt %s)", attempt)
                break  # a retry would refuse again
            if response.parsed_output is None:
                raise ValueError(f"no parsed output, stop_reason={response.stop_reason}")
            safe = apply_guardrails(response.parsed_output, engine_plan, pain_reported)
            log.info("coach report ok: model=%s tokens=%s attempt=%s", model, tokens, attempt)
            return ModelResult(safe, tokens, model)
        except (pydantic.ValidationError, UnsafeOutput, ValueError) as error:
            log.warning("coach output rejected (attempt %s): %s", attempt, type(error).__name__)
        except anthropic.APIError as error:
            # Only the error type: messages can echo request details.
            log.warning("coach API call failed (attempt %s): %s", attempt, type(error).__name__)
    return ModelResult(None, tokens, model)
