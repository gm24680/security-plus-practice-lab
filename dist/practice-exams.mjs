import {upload} from './sync.mjs';
import { domains, objectives } from './bank.mjs';
import { icon } from './icons.mjs';
import {
  examSections, getExcerpt, openExamBook, performanceCount, questionCount,
  readExplanations, readQuestions,
} from './messer-pdf.mjs';
import {
  countAnswered, examMinutes, finishAttempt,
  isAnswered, multipleChoiceCount, nextExamDate, objectiveResults, percent, scoreAttempt, selectAnswer,
  startAttempt,
} from './exam-attempts.mjs';

const ids = Object.keys(examSections);
const dateLabel = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const bookError = 'Choose the Professor Messer SY0-701 Practice Exams v1.8 PDF.';
const escape = (text) => String(text).replace(/[&<>"']/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const action = (name, label, cls = 'secondary', attrs = '') =>
  `<button type="button" class="${cls}" data-exam-action="${name}" ${attrs}>${label}</button>`;
const range = (first, last) => Array.from({ length: last - first + 1 }, (_, i) => first + i);
const examLabel = (id) => `Test ${id}`;
const emptyHome = () => ({ name: 'home', id: null, attempt: null, filter: 'review' });

export function setupPracticeExams({ screen, modal, isOpen, render, showDialog, drill, footer, state, saveState }) {


  let pdfSaved = false;
  let checkedCache = false;
  let loading = false;
  let message = '';
  let book;
  let view = emptyHome();
  let navigatorOpen = !window.matchMedia('(max-width: 760px)').matches;
  const exams = {};
  const explanations = {};
  const explanationErrors = new Set();
  const explanationJobs = new Map();

  function refresh(options) {
    if (isOpen()) render({ ...options, sync: true });
  }

  function write(change) {

    if (change() === false) return;
    saveState();
  }

  const working = () => state[view.id]?.active;
  const completed = () => state[view.id]?.history.find(({ id }) => id === view.attempt);
  const answeredCount = (attempt, id = view.id) => countAnswered(attempt, book?.keys[id]);

  function openResults(id, attempt) {
    view = { name: 'results', id, attempt: attempt.id, filter: 'review' };
    refresh();
    if (book) loadExplanationIndex(id);
  }

  async function loadExplanationIndex(id) {
    if (explanations[id] || explanationJobs.has(id)) return;
    const source = book;
    explanationErrors.delete(id);
    const job = readExplanations(source, id);
    explanationJobs.set(id, job);
    try {
      const contents = await job;
      if (book === source) explanations[id] = contents;
    } catch {
      if (book === source) explanationErrors.add(id);
    } finally {
      if (explanationJobs.get(id) === job) explanationJobs.delete(id);
      if (book === source && view.name === 'results' && view.id === id) refresh({ keep: true });
    }
  }

  function closeExam(id, timedOnly = false) {
    let finished;
    write(() => {
      const attempt = state[id].active;
      const now = Date.now();
      if (!attempt || (timedOnly && now < attempt.deadline)) return false;
      finished = finishAttempt(state[id], book.keys[id], now);
    });
    if (finished && view.name === 'taking' && view.id === id) {
      if (modal.open) modal.close();
      openResults(id, finished);
    } else if (finished && view.name === 'home') refresh({ keep: true });
  }

  function tick() {
    if (book) {
      for (const id of ids) {
        if (state[id].active && Date.now() >= state[id].active.deadline) closeExam(id, true);
      }
    }
    const timer = screen.querySelector('[data-exam-clock]');
    const attempt = working();
    if (!timer || !attempt) return;
    const seconds = Math.max(0, Math.ceil((attempt.deadline - Date.now()) / 1000));
    const time = [Math.floor(seconds / 60), seconds % 60].map((unit) => String(unit).padStart(2, '0')).join(':');
    if (timer.textContent !== time) timer.textContent = time;
    timer.classList.toggle('is-low', seconds <= 300);
  }

  async function attach(blob, fromCache) {
    if (!blob || loading) return;
    loading = true;
    message = '';
    refresh({ keep: true });
    try {
      const next = await openExamBook(blob);
      const old = book;
      book = next;
      for (const id of ids) {
        delete exams[id];
        delete explanations[id];
      }
      explanationJobs.clear();
      if (old) void old.pdf.destroy().catch(() => {});
      pdfSaved = fromCache;
      if (!fromCache) {
        try {
          await upload(blob);
          pdfSaved = true;
        } catch { /* The chosen file is usable for this session. */ }
      }
      tick();
      if (view.name === 'results') void loadExplanationIndex(view.id);
    } catch (error) {
      if (!fromCache) message = /^Choose|could not be read/.test(error.message) ? error.message : bookError;
    } finally {
      loading = false;
      refresh({ keep: true });
    }
  }

  async function restoreBook() {
    if (checkedCache) return;
    checkedCache = true;
    let file;
    try {
      const response = await fetch('/api/book');
      if (response.status === 404) return;
      if (!response.ok) throw Error();
      file = await response.blob();
    }
    catch { checkedCache = false; return; }
    if (!book && file) await attach(file, true);
  }

  function filePicker(label, cls = 'secondary') {
    return `<label class="${cls} exam-file-picker">
      ${icon('local', 18)} ${label}<input type="file" accept=".pdf,application/pdf" data-exam-file aria-label="${label}">
    </label>`;
  }

  function fileNotice() {
    if (book && !message && !loading) {
      return `<div class="panel exam-file">
        <div><strong>${icon('check', 18)} Messer PDF ready</strong>
        <p>${pdfSaved ? 'Saved on your private server.' : 'Open for this session. Choose the PDF again after closing the tab.'}</p></div>
        ${filePicker('Choose another PDF', 'secondary')}
      </div>`;
    }
    return `<div class="panel exam-file">
      <div><h2>${loading ? 'Opening your PDF…' : 'Choose your Messer PDF'}</h2>
      <p>Use the SY0-701 Practice Exams v1.8 file. The lab saves a copy in your local database.</p>
      ${message ? `<p role="alert" class="exam-message">${escape(message)}</p>` : ''}</div>
      ${loading ? '' : filePicker('Choose PDF', 'primary')}
    </div>`;
  }

  function card(id, index) {
    const { active, history } = state[id];
    const last = history[0];
    const schedule = index > 0 ? nextExamDate(state[ids[index - 1]].history) : null;
    const prompt = active ? `${answeredCount(active, id)} of ${questionCount} answered` :
      last ? `Last taken ${dateLabel.format(last.finished)}` :
      schedule ? `Suggested date ${dateLabel.format(schedule)}` :
      index === 0 ? 'Start here for your baseline' : `Suggested one week after ${examLabel(ids[index - 1])}`;
    return `<article class="panel exam-card">
      <span class="tile violet">${icon('book', 22)}</span><h2>${examLabel(id)}</h2>
      <p>${prompt}</p>
      <div class="actions">
        ${action(`prepare:${id}`, active ? 'Resume' : last ? 'Retake' : `Start ${examLabel(id)}`,
          active || !last ? 'primary' : 'secondary', !book || loading ? 'disabled' : '')}
        ${last ? action(`results:${id}:${last.id}`, 'View results', 'link') : ''}
      </div>
    </article>`;
  }

  function history() {
    const entries = ids.flatMap((id) => state[id].history.map((attempt) => ({ id, attempt })))
      .sort((a, b) => b.attempt.finished - a.attempt.finished);
    if (!entries.length) return '';
    return `<section class="exam-block"><h2>Attempt history</h2><div class="panel exam-history">
      ${entries.map(({ id, attempt }) => {
        const { mc, full } = scoreAttempt(attempt);
        return action(`results:${id}:${attempt.id}`,
          `<span><strong>${examLabel(id)}</strong><span>${dateLabel.format(attempt.finished)}</span></span>
          <span>${full === null ? `${mc}/${multipleChoiceCount} MCQ` : `${percent(full, questionCount)}%`}</span>
          ${icon('chev', 18)}`, 'exam-history-row');
      }).join('')}
    </div></section>`;
  }

  function home() {
    return `<div class="wrap exam-page">
      <header class="exams-intro"><h1>Practice exams</h1>
        <p>Professor Messer’s SY0-701 Tests A, B and C</p>
        <ul class="exam-facts"><li>${examMinutes} minutes</li><li>${questionCount} questions per test</li><li>${performanceCount} performance-based questions</li></ul>
      </header>
      ${fileNotice()}
      <section class="exam-cards" aria-label="Choose a practice exam">${ids.map(card).join('')}</section>
      ${history()}
      ${footer()}
    </div>`;
  }

  const figure = (page, bounds, text, title) => `<figure class="exam-figure">
    <figcaption><strong>${title}</strong>${action('zoom', 'Enlarge', 'link', 'aria-pressed="false"')}</figcaption>
    <div class="exam-canvas-scroll"><canvas data-exam-page="${page}" data-top="${bounds.top}" data-bottom="${bounds.bottom}"
      role="img" aria-label="${title}"></canvas><p class="exam-render-error" hidden>Preview unavailable. Open the text below.</p></div>
    <details class="exam-text"><summary>Read as text</summary><p>${escape(text)}</p></details>
  </figure>`;

  function navigator(attempt) {
    const buttons = (first, last) => range(first, last).map((number) => {
      const flag = Boolean(attempt.flags[number]);
      const answered = isAnswered(attempt, number, book?.keys[view.id]);
      return action(`jump:${number}`, String(number),
        `exam-jump${answered ? ' is-answered' : ''}${flag ? ' is-flagged' : ''}`,
        `data-exam-jump="${number}" ${number === attempt.number ? 'aria-current="step"' : ''}
         aria-label="Question ${number}${answered ? ', answered' : ', unanswered'}${flag ? ', flagged' : ''}"`);
    }).join('');
    return `<aside class="panel exam-nav"><details data-exam-nav ${navigatorOpen ? 'open' : ''}>
      <summary>Question navigator</summary>
      <p>Performance-based</p><div>${buttons(1, performanceCount)}</div>
      <p>Multiple choice</p><div>${buttons(performanceCount + 1, questionCount)}</div>
    </details></aside>`;
  }

  function taking() {
    const attempt = working();
    const { id } = view;
    if (!attempt || !exams[id]) return home();
    const question = exams[id][attempt.number - 1];
    const pbq = question.number <= performanceCount;
    const answer = attempt.responses[question.number] || '';
    const limit = pbq ? 0 : book.keys[id][question.number].length;
    const flag = Boolean(attempt.flags[question.number]);
    const prompt = question.excerpt ?
      figure(question.page, question.excerpt, question.prompt, pbq ? 'Performance-based question' : 'Question and exhibit') :
      `<p class="exam-prompt">${escape(question.prompt)}</p>`;
    return `<div class="wrap exam-page exam-taking">
      <div class="exam-toolbar">
        <div>${action('home', 'All exams', 'link')}<p>${examLabel(id)}</p></div>
        <div class="exam-clock" aria-label="Time remaining"><span>${icon('progress', 17)} Time left</span>
          <strong data-exam-clock role="timer"></strong></div>
      </div>
      <div class="exam-workspace">
        <section class="panel exam-question" aria-labelledby="exam-question-position">
          <div class="exam-question-head"><h1 id="exam-question-position" tabindex="-1">Question ${question.number} <span>of ${questionCount}</span></h1>
          ${action('flag', flag ? 'Flagged' : 'Flag for review', 'secondary exam-flag', `aria-pressed="${flag}"`)}</div>
          ${prompt}
          ${pbq ? `<label for="exam-response" class="exam-response-label">Your response</label>
            <textarea id="exam-response" rows="5" maxlength="5000" placeholder="Type your answers in the order shown.">${escape(answer)}</textarea>` :
            `<div class="exam-response-label" id="exam-select-instruction">${limit === 1 ? 'Select one answer' : `Select ${limit} answers`}</div>
            <div class="options exam-options" role="group" aria-labelledby="exam-select-instruction">
            ${question.choices.map(({ letter, label }) => action(`choice:${letter}`,
              `<span class="letter">${letter}</span><span class="exam-choice-label">${escape(label)}</span>`,
              `answer exam-choice${answer.includes(letter) ? ' selected' : ''}`,
              `data-exam-choice="${letter}" aria-pressed="${answer.includes(letter)}"`)).join('')}
            </div>`}
          <div class="exam-pager">
            ${action('previous', 'Previous', 'secondary', question.number === 1 ? 'disabled' : '')}
            ${question.number < questionCount ? action('next', 'Next question', 'primary') : action('submit', 'Submit test', 'primary')}
          </div>
        </section>
        <div class="exam-side">${navigator(attempt)}
          <div class="panel exam-submit"><p data-exam-answered>${answeredCount(attempt)} / ${questionCount} answered</p>
            ${action('submit', 'Submit test', 'secondary')}</div>
        </div>
      </div>
    </div>`;
  }

  function stats(attempt, details) {
    const weaknesses = objectiveResults(attempt, details, objectives).filter(({ missed }) => missed > 0).slice(0, 3);
    const totals = Object.fromEntries(Object.keys(domains).map((id) => [id, { right: 0, total: 0 }]));
    for (const [number, right] of Object.entries(attempt.correct)) {
      const domainsForQuestion = new Set(details[number].objectives.map((objective) => objective[0]));
      for (const id of domainsForQuestion) {
        if (!Object.hasOwn(totals, id)) continue;
        totals[id].right += Number(right);
        totals[id].total++;
      }
    }
    return `<div class="exam-results-grid">
      <section class="panel exam-results-panel"><h2>Study these objectives first</h2>
      ${weaknesses.length ? `<ul class="exam-weaknesses">${weaknesses.map(({ objective, missed, total }) => `<li>
        <div><strong>${objective} · ${objectives[objective]}</strong><span>${missed} of ${total} missed</span></div>
        ${action(`drill:${objective}`, `Practice ${objective}`, 'link')}</li>`).join('')}</ul>` :
        '<p>You answered all of the scored multiple-choice questions correctly.</p>'}
      <p class="help">Objectives are ranked by missed multiple-choice questions.</p>
      </section>
      <section class="panel exam-results-panel"><h2>Multiple choice by domain</h2>
        ${Object.entries(totals).map(([id, { right, total }]) => total ? `<div class="domainResult">
          <span>${domains[id].title}</span><strong>${right} / ${total}</strong>
          <div class="bar"><span style="width:${percent(right, total)}%"></span></div></div>` : '').join('')}
      </section>
    </div>`;
  }

  function reviewStatus(attempt, number) {
    if (number <= performanceCount) {
      const grade = attempt.grades[number];
      return grade === undefined ? 'Grade yourself' : `${grade} / 1 point`;
    }
    if (!attempt.responses[number]) return 'Unanswered';
    return attempt.correct[number] ? 'Correct' : 'Incorrect';
  }

  function reviewRows(attempt) {
    const numbers = range(1, questionCount).filter((number) => {
      if (view.filter === 'all') return true;
      if (view.filter === 'pbq') return number <= performanceCount;
      if (number <= performanceCount) return attempt.flags[number] || attempt.grades[number] !== 1;
      return attempt.flags[number] || !attempt.correct[number];
    });
    const dataReady = Boolean(explanations[view.id]);
    return `<section class="exam-block">
      <div class="exam-review-heading"><h2>Answer review</h2><div class="exam-filters" role="group" aria-label="Filter answer review">
        ${[['review', 'Needs review'], ['pbq', 'Performance-based'], ['all', 'All questions']].map(([key, label]) =>
          action(`filter:${key}`, label, 'secondary', `aria-pressed="${key === view.filter}"`)).join('')}
      </div></div>
      ${numbers.length ? `<div class="panel exam-history">${numbers.map((number) => action(`review:${number}`,
        `<span><strong>Question ${number}</strong><span>${attempt.flags[number] ? 'Flagged · ' : ''}${reviewStatus(attempt, number)}</span></span>
        ${icon('chev', 18)}`, 'exam-history-row', dataReady ? '' : 'disabled')).join('')}</div>` :
        '<p class="panel exam-results-panel">You have no missed, flagged or ungraded questions.</p>'}
    </section>`;
  }

  function results() {
    const attempt = completed();
    if (!attempt) return home();
    const { id } = view;
    const { mc, pbq, full } = scoreAttempt(attempt);
    const result = full === null ? percent(mc, multipleChoiceCount) : percent(full, questionCount);
    const next = ids[ids.indexOf(id) + 1];
    const suggestedDate = next && !state[next].history.length && nextExamDate(state[id].history);
    const details = explanations[id];
    return `<div class="wrap exam-page">
      ${action('home', 'All exams', 'link')}
      <section class="panel exam-score-card">
        <div class="ring" style="--p:${result}%"><strong>${result}%</strong></div>
        <div><h1>${examLabel(id)} results</h1>
          <p>${mc} of ${multipleChoiceCount} multiple-choice questions correct${attempt.timedOut ? ' · Time expired' : ''}</p>
          <p>${full === null ? `${pbq} of ${performanceCount} performance-based questions graded. Grade them to see your score out of 90.` :
            `${full} of ${questionCount} total points · Practice score`}</p>
          ${suggestedDate ? `<p class="exam-next"><strong>Next ${examLabel(next)}</strong> · ${dateLabel.format(suggestedDate)}</p>` : ''}
        </div>
      </section>
      ${book ? '' : fileNotice()}
      ${details ? stats(attempt, details) : book ? `<p class="panel exam-results-panel" role="status">${explanationErrors.has(id) ?
        `The explanation index couldn’t be opened. ${action('retry-explanations', 'Retry', 'link')}` : 'Loading your objective breakdown and explanations…'}</p>` : ''}
      ${reviewRows(attempt)}
    </div>`;
  }

  function updateResponse(attempt) {
    const current = attempt.responses[attempt.number] || '';
    for (const choice of screen.querySelectorAll('[data-exam-choice]')) {
      const pressed = current.includes(choice.dataset.examChoice);
      choice.setAttribute('aria-pressed', pressed);
      choice.classList.toggle('selected', pressed);
    }
    const status = screen.querySelector('[data-exam-answered]');
    if (status) status.textContent = `${answeredCount(attempt)} / ${questionCount} answered`;
    const jump = screen.querySelector(`[data-exam-jump="${attempt.number}"]`);
    if (jump) {
      const answered = isAnswered(attempt, attempt.number, book?.keys[view.id]);
      jump.classList.toggle('is-answered', answered);
      jump.setAttribute('aria-label', `Question ${attempt.number}, ${answered ? 'answered' : 'unanswered'}${attempt.flags[attempt.number] ? ', flagged' : ''}`);
    }

  }

  function paint(scope) {
    for (const canvas of scope.querySelectorAll('canvas[data-exam-page]')) {
      if (canvas.dataset.requested || !book) continue;
      canvas.dataset.requested = 'true';
      const { examPage, top, bottom } = canvas.dataset;
      void getExcerpt(book.pdf, Number(examPage), { top: Number(top), bottom: Number(bottom) }, canvas)
        .catch(() => {
          if (!canvas.isConnected) return;
          canvas.hidden = true;
          canvas.nextElementSibling.hidden = false;
          canvas.closest('figure').querySelector('.exam-text').open = true;
        });
    }
  }

  function explain(number) {
    const attempt = completed();
    const detail = explanations[view.id]?.[number];
    if (!detail || !attempt) return;
    const pbq = number <= performanceCount;
    const grade = attempt.grades[number];
    const text = attempt.responses[number];
    const figures = detail.pages.map((page, index) => figure(page.number, page, page.text,
      index ? 'Explanation continued' : 'Messer’s explanation')).join('');
    const gradeButtons = pbq ? `<div class="exam-self-grade"><p>Grade your response after comparing it with the explanation.</p>
      <div class="actions" role="group" aria-label="Performance-based question credit">
        ${[[0, 'No credit'], [0.5, 'Half credit'], [1, 'Full credit']].map(([value, label]) =>
          action(`self-grade:${number}:${value}`, label, 'secondary', `aria-pressed="${grade === value}"`)).join('')}</div></div>` : '';
    showDialog(`Test ${view.id} · Question ${number}`,
      `<div class="exam-dialog"><p><strong>Your response</strong></p>
      <p class="exam-your-answer">${text ? escape(text) : 'Unanswered'}</p>
      ${pbq ? '' : `<p><strong>Correct response</strong> · ${book.keys[view.id][number].join(', ')}</p>`}
      ${figures}${gradeButtons}</div>`, true);
    paint(modal);
  }

  function prepare(id) {
    if (state[id].active) {
      void enter(id, true);
      return;
    }
    showDialog(`Start ${examLabel(id)}?`,
      `<p>You have ${examMinutes} minutes for ${questionCount} questions. The clock continues if you leave the page and submits the test when time runs out.</p>
      <p>Flag questions to revisit. Explanations and scores appear after submission.</p>
      <div class="actions"><button type="button" class="secondary" data-act="close">Cancel</button>
      ${action(`start:${id}`, 'Start timer', 'primary')}</div>`);
  }

  async function enter(id, resume = false) {
    if (!book || loading) return;
    loading = true;
    message = '';
    if (modal.open) modal.close();
    refresh({ keep: true });
    try {
      exams[id] ??= await readQuestions(book, id);
      if (!isOpen()) return;
      tick();
      if (resume && !state[id].active) {
        const last = state[id].history[0];
        if (last) openResults(id, last);
        return;
      }
      write(() => {
        if (state[id].active) return false;
        state[id].active = startAttempt(Date.now());
      });
      view = { name: 'taking', id };
    } catch (error) { message = error.message || bookError; }
    finally {
      loading = false;
      refresh({ focus: '#exam-question-position' });
    }
  }

  function move(number) {
    const attempt = working();
    if (!attempt || number < 1 || number > questionCount) return;
    write(() => {
      const current = working();
      if (current?.id !== attempt.id) return false;
      current.number = number;
    });
    refresh({ focus: '#exam-question-position' });
  }

  function submitPrompt() {
    const attempt = working();
    if (!attempt) return;
    const blank = questionCount - answeredCount(attempt);
    showDialog(`Submit ${examLabel(view.id)}?`,
      `<p>${blank ? `You have ${blank} unanswered ${blank === 1 ? 'question' : 'questions'}.` : 'You answered every question.'}
      Submit to see your score and explanations.</p>
      <div class="actions"><button type="button" class="secondary" data-act="close">Keep working</button>
      ${action('finish', 'Submit test', 'primary')}</div>`);
  }

  function updateCurrent(update) {
    const shown = working();
    if (!shown) return;
    if (Date.now() >= shown.deadline) {
      tick();
      return;
    }
    write(() => {
      const attempt = working();
      if (!attempt || attempt.id !== shown.id) return false;
      attempt.number = shown.number;
      update(attempt);
    });
    if (working()) updateResponse(working());
  }

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-exam-action]');
    if (!trigger || !isOpen()) return;
    const [type, value, extra] = trigger.dataset.examAction.split(':');
    switch (type) {
      case 'home': view = emptyHome(); refresh(); break;
      case 'prepare': prepare(value); break;
      case 'start': void enter(value); break;
      case 'results': {
        const attempt = state[value].history.find(({ id }) => id === extra);
        if (attempt) openResults(value, attempt);
        break;
      }
      case 'retry-explanations': void loadExplanationIndex(view.id); refresh({ keep: true }); break;
      case 'flag': {
        updateCurrent((attempt) => {
          if (attempt.flags[attempt.number]) delete attempt.flags[attempt.number];
          else attempt.flags[attempt.number] = true;
        });
        refresh({ keep: true, focus: '.exam-flag' });
        break;
      }
      case 'choice': updateCurrent((attempt) => selectAnswer(attempt, attempt.number,
        value, book.keys[view.id][attempt.number].length)); break;
      case 'jump': move(Number(value)); break;
      case 'previous': move(working().number - 1); break;
      case 'next': move(working().number + 1); break;
      case 'submit': submitPrompt(); break;
      case 'finish': modal.close(); closeExam(view.id); break;
      case 'filter':
        view.filter = value;
        refresh({ keep: true, focus: `[data-exam-action="filter:${value}"]` });
        break;
      case 'review': explain(Number(value)); break;
      case 'self-grade':
        write(() => { completed().grades[value] = Number(extra); });
        for (const button of modal.querySelectorAll('[data-exam-action^="self-grade:"]')) {
          button.setAttribute('aria-pressed', button === trigger);
        }
        refresh({ keep: true });
        break;
      case 'zoom': {
        const expanded = trigger.closest('figure').classList.toggle('is-enlarged');
        trigger.textContent = expanded ? 'Fit width' : 'Enlarge';
        trigger.setAttribute('aria-pressed', expanded);
        break;
      }
      case 'drill': drill(value); break;
    }
  });

  screen.addEventListener('change', (event) => {
    const input = event.target;
    if (input.matches('[data-exam-file]') && input.files[0]) void attach(input.files[0], false);
  });
  screen.addEventListener('input', (event) => {
    const field = event.target;
    if (field.id !== 'exam-response') return;
    updateCurrent((attempt) => {
      if (field.value) attempt.responses[attempt.number] = field.value;
      else delete attempt.responses[attempt.number];
    });
  });
  screen.addEventListener('toggle', (event) => {
    if (event.target.matches?.('[data-exam-nav]')) navigatorOpen = event.target.open;
  }, true);

  window.addEventListener('focus', tick);
  window.setInterval(tick, 1000);

  return {
    page() {
      return (view.name === 'taking' ? taking() : view.name === 'results' ? results() : home());
    },
    mount() {
      void restoreBook();
      paint(screen);
      tick();
    },
  };
}
