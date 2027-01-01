import { examSections, performanceCount, questionCount } from './messer-pdf.mjs';

export const examStorageKey = 'secplus.701.exams.v1';
export const examMinutes = 90;
const minute = 60 * 1000;
export const multipleChoiceCount = questionCount - performanceCount;

export function freshExams() {
  return Object.fromEntries(Object.keys(examSections).map((id) => [id, { active: null, history: [] }]));
}

export function loadExams(storage) {
  const raw = storage.getItem(examStorageKey);
  return raw ? { ...freshExams(), ...JSON.parse(raw) } : freshExams();
}

export function startAttempt(now) {
  return {
    id: String(now), started: now, deadline: now + examMinutes * minute, number: 1,
    responses: {}, flags: {}, grades: {}, finished: null,
  };
}

export function selectAnswer(attempt, number, letter, count) {
  const chosen = attempt.responses[number] || '';
  if (count === 1) {
    if (chosen === letter) delete attempt.responses[number];
    else attempt.responses[number] = letter;
  } else if (chosen.includes(letter)) {
    const remaining = chosen.replace(letter, '');
    if (remaining) attempt.responses[number] = remaining;
    else delete attempt.responses[number];
  } else if (chosen.length < count) {
    attempt.responses[number] = [...chosen, letter].sort().join('');
  }
}

export function finishAttempt(record, key, now) {
  if (!record.active) return null;
  const attempt = record.active;
  attempt.finished = Math.min(now, attempt.deadline);
  attempt.timedOut = now >= attempt.deadline;
  attempt.correct = Object.fromEntries(Object.entries(key)
    .map(([number, letters]) => [number, attempt.responses[number] === letters.join('')]));
  record.history.unshift(attempt);
  record.active = null;
  return attempt;
}

export function scoreAttempt(attempt) {
  const mc = Object.values(attempt.correct).filter(Boolean).length;
  const pbq = Object.values(attempt.grades);
  const full = pbq.length === performanceCount ? mc + pbq.reduce((sum, value) => sum + value, 0) : null;
  return { mc, pbq: pbq.length, full };
}

export const percent = (right, total) => Math.round(100 * right / total);

export function isAnswered(attempt, number, key = {}) {
  const response = attempt.responses[number]?.trim();
  return Boolean(response && (!key[number] || response.length === key[number].length));
}

export function countAnswered(attempt, key) {
  return Object.keys(attempt.responses).filter((number) => isAnswered(attempt, number, key)).length;
}

export function objectiveResults(attempt, details, knownObjectives) {
  const stats = new Map();
  for (const [number, right] of Object.entries(attempt.correct)) {
    for (const objective of details[number].objectives.filter((key) => Object.hasOwn(knownObjectives, key))) {
      if (!stats.has(objective)) stats.set(objective, { objective, right: 0, total: 0 });
      const stat = stats.get(objective);
      stat.right += Number(right);
      stat.total++;
    }
  }
  return [...stats.values()].map((stat) => ({ ...stat, missed: stat.total - stat.right }))
    .sort((a, b) => b.missed - a.missed || a.right / a.total - b.right / b.total ||
      a.objective.localeCompare(b.objective));
}

export function nextExamDate(previousAttempts) {
  if (!previousAttempts.length) return null;
  const first = new Date(previousAttempts.at(-1).finished);
  first.setDate(first.getDate() + 7);
  return first;
}
