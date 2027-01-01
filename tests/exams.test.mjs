import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  countAnswered, examMinutes, examStorageKey, finishAttempt, freshExams, loadExams,
  nextExamDate, objectiveResults, scoreAttempt, selectAnswer, startAttempt,
} from '../dist/exam-attempts.mjs';

test('multi-select uses the exact answer set and counts a complete response', () => {
  const key = { 6: ['B'], 7: ['A', 'D'], 8: ['C'] };
  const state = freshExams();
  const now = 1000;
  const attempt = state.A.active = startAttempt(now);
  selectAnswer(attempt, 6, 'B', 1);
  selectAnswer(attempt, 7, 'D', 2);
  assert.equal(countAnswered(attempt, key), 1);
  selectAnswer(attempt, 7, 'A', 2);
  selectAnswer(attempt, 7, 'C', 2);
  assert.equal(attempt.responses[7], 'AD');
  assert.equal(countAnswered(attempt, key), 2);
  const result = finishAttempt(state.A, key, now + 100);
  assert.deepEqual(result.correct, { 6: true, 7: true, 8: false });
  assert.equal(result.timedOut, false);
  assert.equal(state.A.active, null);
  assert.equal(state.A.history.length, 1);
  assert.equal(finishAttempt(state.A, key, now + 200), null);
  assert.equal(state.B.history.length, 0);
});

test('a saved attempt resumes independently and keeps its original deadline', () => {
  const state = freshExams();
  const now = 1000;
  const attempt = state.B.active = startAttempt(now);
  attempt.number = 12;
  attempt.flags[12] = true;
  attempt.responses[1] = 'My performance-based response';
  const stored = JSON.stringify(state);
  const restored = loadExams({ getItem(key) {
    assert.equal(key, examStorageKey);
    return stored;
  } });
  assert.deepEqual(restored.B.active, attempt);
  const finished = finishAttempt(restored.B, { 6: ['A'] }, now + (examMinutes + 7) * 60000);
  assert.equal(finished.finished, now + examMinutes * 60000);
  assert.equal(finished.timedOut, true);
  assert.equal(restored.A.active, null);
});

test('self-graded questions complete the total and the week is based on the first attempt', () => {
  const first = new Date(2026, 11, 22, 17);
  const second = new Date(2026, 11, 24, 17);
  const next = nextExamDate([{ finished: second.getTime() }, { finished: first.getTime() }]);
  assert.equal(next.getDate(), 29);
  assert.equal(next.getHours(), first.getHours());
  assert.equal(nextExamDate([]), null);
  const attempt = { correct: { 6: true, 7: false }, grades: { 1: 1, 2: 0.5 } };
  assert.deepEqual(scoreAttempt(attempt), { mc: 1, pbq: 2, full: null });
  Object.assign(attempt.grades, { 3: 0, 4: 0.5, 5: 1 });
  assert.deepEqual(scoreAttempt(attempt), { mc: 1, pbq: 5, full: 4 });
});

test('weaknesses rank by misses, then by accuracy', () => {
  const attempt = { correct: { 6: true, 7: false, 8: false, 9: false, 10: true } };
  const details = {
    6: { objectives: ['1.1'] }, 7: { objectives: ['1.1', '5.6'] },
    8: { objectives: ['5.6'] }, 9: { objectives: ['2.3'] }, 10: { objectives: ['4.9'] },
  };
  const known = { '1.1': 'Controls', '2.3': 'Vulnerabilities', '4.9': 'Sources', '5.6': 'Awareness' };
  assert.deepEqual(objectiveResults(attempt, details, known).map(({ objective, missed }) => [objective, missed]), [
    ['5.6', 2], ['2.3', 1], ['1.1', 1], ['4.9', 0],
  ]);
});
