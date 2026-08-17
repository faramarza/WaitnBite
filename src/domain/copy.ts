import { describeDayDelta, formatLongDateWithYear } from './date';
import type { Forecast, MealImpact, TrackStatus } from './forecast';
import type { StatusTone } from '../theme/tokens';
import { formatKcal } from './units';

/**
 * The app's voice.
 *
 * Wait 'n Bite is a decision assistant, not a diet scold. Every string here is
 * neutral and actionable: it states the number, states the consequence, and
 * leaves the choice with the user. No "you failed", no "you were bad today".
 */

export interface StatusCopy {
  label: string;
  tone: StatusTone;
  headline: string;
  detail?: string;
}

const STATUS_LABEL: Record<TrackStatus, string> = {
  ahead: 'AHEAD OF PLAN',
  'on-track': 'ON TRACK',
  'slightly-off': 'SLIGHTLY OFF TRACK',
  'off-track': 'NEW PROJECTION',
  unreachable: 'PACE REVIEW',
};

const STATUS_TONE: Record<TrackStatus, StatusTone> = {
  ahead: 'good',
  'on-track': 'good',
  'slightly-off': 'caution',
  'off-track': 'over',
  unreachable: 'over',
};

export function forecastStatusCopy(forecast: Forecast, goalWeightLabel: string): StatusCopy {
  const label = STATUS_LABEL[forecast.status];
  const tone = STATUS_TONE[forecast.status];

  if (forecast.status === 'unreachable') {
    const settling = forecast.settlingWeightLb;
    return {
      label,
      tone,
      headline: settling
        ? `At your recent pace you'd settle around ${Math.round(settling)} lb rather than reaching ${goalWeightLabel}.`
        : `Your recent intake isn't moving you toward ${goalWeightLabel} yet.`,
      detail: 'Lowering your daily average, even a little, puts the goal back in reach.',
    };
  }

  const dateText = forecast.goalDay ? formatLongDateWithYear(forecast.goalDay, forecast.today) : null;
  if (!dateText) {
    return { label, tone, headline: `Keep logging and we'll project your ${goalWeightLabel} date.` };
  }

  const planText = forecast.planGoalDay
    ? formatLongDateWithYear(forecast.planGoalDay, forecast.today)
    : null;

  if (forecast.status === 'ahead') {
    return {
      label,
      tone,
      headline: `At your current pace, you're projected to reach ${goalWeightLabel} around ${dateText}.`,
      detail:
        planText && forecast.driftDays !== null
          ? `That's ${describeDayDelta(forecast.driftDays)} earlier than your plan's ${planText}.`
          : undefined,
    };
  }

  if (forecast.status === 'on-track') {
    return {
      label,
      tone,
      headline: `At your current pace, you're projected to reach ${goalWeightLabel} around ${dateText}.`,
    };
  }

  if (forecast.status === 'slightly-off') {
    return {
      label,
      tone,
      headline: `At your current pace, you're projected to reach ${goalWeightLabel} around ${dateText}.`,
      detail:
        planText && forecast.driftDays !== null
          ? `That's ${describeDayDelta(forecast.driftDays)} later than your plan's ${planText}.`
          : undefined,
    };
  }

  return {
    label,
    tone,
    headline: planText
      ? `Your original target was ${planText}. Based on your recent intake, your current projection is ${dateText}.`
      : `Based on your recent intake, your current projection is ${dateText}.`,
    detail: 'Nothing here is fixed — a few days back on target pulls this in again.',
  };
}

/** The one-line answer to "can I afford this meal?". */
export function mealVerdictCopy(impact: MealImpact, dailyTargetKcal: number): StatusCopy {
  const over = Math.round(impact.overBy);

  if (impact.fitsInBudget) {
    const remaining = Math.abs(over);
    return {
      label: 'FITS YOUR DAY',
      tone: remaining < dailyTargetKcal * 0.1 ? 'caution' : 'good',
      headline: `You can afford this. You'd finish the day with about ${formatKcal(remaining)} calories to spare.`,
      detail: shiftDetail(impact),
    };
  }

  const tone: StatusTone = over > dailyTargetKcal * 0.2 ? 'over' : 'caution';
  return {
    label: 'OVER TODAY’S TARGET',
    tone,
    headline: `You can eat this, but you'll finish approximately ${formatKcal(over)} calories above today's target.`,
    detail: shiftDetail(impact),
  };
}

function shiftDetail(impact: MealImpact): string | undefined {
  const shift = impact.goalDayShiftDays;
  if (shift === null) return undefined;
  if (shift === 0) {
    return 'On its own, this meal does not move your projected goal date.';
  }
  const direction = shift > 0 ? 'later' : 'earlier';
  return `If this becomes today's pattern, your projected goal date moves about ${describeDayDelta(
    shift,
  )} ${direction}.`;
}

/** Dashboard sub-line under the ring. */
export function budgetSummaryCopy(consumed: number, target: number): string {
  const remaining = Math.round(target - consumed);
  if (remaining >= 0) return `${formatKcal(remaining)} calories left today.`;
  return `${formatKcal(Math.abs(remaining))} calories above today's target. Your overall goal is still achievable.`;
}

// ---------------------------------------------------------------------------
// Notification copy — informative, never shaming.
// ---------------------------------------------------------------------------

export interface NotificationCopy {
  id: string;
  title: string;
  body: string;
}

export function beforeDinnerNotification(remainingKcal: number): NotificationCopy {
  return {
    id: 'before-dinner',
    title: 'Planning dinner?',
    body:
      remainingKcal > 0
        ? `You have ${formatKcal(remainingKcal)} calories available today.`
        : `You're at today's target already. Anything now goes above it — still your call.`,
  };
}

export function nearBudgetNotification(percent: number, remainingKcal: number): NotificationCopy {
  return {
    id: 'near-budget',
    title: `You're at ${Math.round(percent)}% of today's calorie budget`,
    body: `${formatKcal(Math.max(0, remainingKcal))} calories left. Tap to check a meal before you eat it.`,
  };
}

export function driftNotification(driftDays: number): NotificationCopy {
  return {
    id: 'projection-drift',
    title: 'Your projection moved',
    body: `Your current eating pattern has shifted your projected goal date by about ${describeDayDelta(
      driftDays,
    )}.`,
  };
}

export function onTargetStreakNotification(daysOnTarget: number, ofDays: number): NotificationCopy {
  return {
    id: 'on-target-streak',
    title: 'Steady week',
    body: `You've been on target ${daysOnTarget} of the last ${ofDays} days.`,
  };
}

export function weighInNotification(): NotificationCopy {
  return {
    id: 'weigh-in',
    title: 'Quick weigh-in?',
    body: 'A reading every few days keeps your projection honest. Day-to-day swings are normal.',
  };
}

/**
 * Confidence phrasing for AI estimates. Kept to a chip-sized phrase — the
 * "check the portions" advice lives in the surrounding copy, not in here.
 */
export function confidenceCopy(level: 'high' | 'medium' | 'low' | undefined): string {
  if (level === 'high') return 'Good confidence';
  if (level === 'medium') return 'Rough estimate';
  if (level === 'low') return 'Low confidence';
  return 'Estimate';
}
