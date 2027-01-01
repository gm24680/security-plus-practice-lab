export const examSections = {
  A: { questions: 10, key: 42, last: 137 },
  B: { questions: 140, key: 170, last: 263 },
  C: { questions: 266, key: 298, last: 390 },
};
export const questionCount = 90;
export const performanceCount = 5;
const multipleChoiceCount = questionCount - performanceCount;

const pageNumbers = (first, last) =>
  Array.from({ length: last - first + 1 }, (_, index) => first + index);
const position = (item) => item.transform[5];
const left = (item) => item.transform[4];

async function readPage(pdf, number) {
  const page = await pdf.getPage(number);
  const { items } = await page.getTextContent();
  return { number, items: items.filter((item) => item.str?.trim()) };
}

function questionMarkers(items, id) {
  const pattern = new RegExp(`^${id}(\\d{1,2})\\.(?:\\s|$)`);
  return items.flatMap((item, index) => {
    const match = item.str.match(pattern);
    return match && position(item) > 49 ? [{ number: Number(match[1]), index, item }] : [];
  });
}

const printText = (items) => items.map(({ str }) => str.trim()).join(' ').replace(/ +/g, ' ');

function choiceList(items) {
  const markers = items.flatMap((item, index) => item.str.trim() === '❍' ? [index] : []);
  const choices = markers.map((start, index) => {
    const parts = items.slice(start + 1, markers[index + 1])
      .filter((item) => left(item) < 315);
    const match = printText(parts).match(/^([A-H])\s*\.?\s*(\S[\s\S]*)$/);
    if (!match) throw Error('An answer choice could not be read from the PDF.');
    return { letter: match[1], label: match[2] };
  });
  return { choices, first: markers[0] };
}

function questionFromPage({ number, items }, marker, next) {
  const top = position(marker.item);
  const below = next ? position(next.item) + 14 : 48;
  const inQuestion = items.slice(marker.index, next?.index)
    .filter((item) => position(item) > below && position(item) <= top + 1);
  const isPerformance = marker.number <= performanceCount;
  const { choices, first } = isPerformance ? { choices: [] } : choiceList(inQuestion);
  const stem = inQuestion.slice(0, first).filter((item) => !/^Answer Page:/.test(item.str));
  const prompt = printText(stem).replace(/^[A-C]\d+\.\s*/, '');
  const firstLine = stem[1];
  const lastLine = stem.at(-1);
  const firstChoice = inQuestion[first];
  // The original layout preserves tables, diagrams and log lines inside a question.
  const layoutMatters = isPerformance || stem.slice(2).some((item) =>
    Math.abs(left(item) - left(firstLine)) > 3) ||
    (firstChoice && position(lastLine) - position(firstChoice) > 25);
  const cropBottom = firstChoice ? position(firstChoice) + 11 :
    Math.max(below, Math.min(...stem.map(position)) - 24);
  return {
    number: marker.number, page: number, prompt, choices,
    excerpt: layoutMatters ? { top: top + 16, bottom: cropBottom } : null,
  };
}

async function readKey(pdf, id) {
  const { items } = await readPage(pdf, examSections[id].key);
  const answers = Object.fromEntries(questionMarkers(items, id).map(({ item, number, index }) => {
    // The answer letters follow the identifier in the same column and line.
    const value = items[index + 1];
    return [number, value && Math.abs(position(value) - position(item)) < 1
      ? value.str.match(/\b[A-H]\b/g)?.sort() : null];
  }));
  if (Object.keys(answers).length !== multipleChoiceCount ||
      pageNumbers(performanceCount + 1, questionCount).some((n) => !answers[n]?.length)) {
    throw Error(`The answer key for Test ${id} could not be read. Choose the SY0-701 v1.8 PDF.`);
  }
  return answers;
}

export async function openExamBook(blob) {
  const { getDocument, GlobalWorkerOptions } = await import('./vendor/pdfjs/pdf.min.mjs');
  GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  const loading = getDocument({
    data: new Uint8Array(await blob.arrayBuffer()),
    isEvalSupported: false,
    enableXfa: false,
    useWasm: false,
  });
  try {
    const pdf = await loading.promise;
    if (pdf.numPages !== 393) throw Error('Choose the Professor Messer SY0-701 Practice Exams v1.8 PDF.');
    const cover = printText((await readPage(pdf, 2)).items);
    if (!/Professor Messer/.test(cover) || !/SY0-701/.test(cover)) {
      throw Error('Choose the Professor Messer SY0-701 Practice Exams v1.8 PDF.');
    }
    const keys = await Promise.all(Object.keys(examSections).map((id) => readKey(pdf, id)));
    return { pdf, keys: Object.fromEntries(Object.keys(examSections).map((id, index) => [id, keys[index]])) };
  } catch (error) {
    await loading.destroy().catch(() => {});
    throw error;
  }
}

export async function readQuestions(book, id) {
  const { questions: first, key } = examSections[id];
  const groups = await Promise.all(pageNumbers(first, key - 1).map((number) => readPage(book.pdf, number)));
  const questions = groups.flatMap((group) => {
    const markers = questionMarkers(group.items, id);
    return markers.map((marker, index) => questionFromPage(group, marker, markers[index + 1]));
  });
  if (questions.length !== questionCount || questions.some((question, index) => {
    if (question.number !== index + 1 || !question.prompt) return true;
    if (question.number <= performanceCount) return false;
    const letters = question.choices.map(({ letter }) => letter).join('');
    return letters.length < 4 || !'ABCDEFGH'.startsWith(letters) ||
      !book.keys[id][question.number].every((letter) => letters.includes(letter));
  })) {
    throw Error(`Some questions in Test ${id} could not be read. Choose the SY0-701 v1.8 PDF.`);
  }
  return questions;
}

export async function readExplanations(book, id) {
  const { key, last } = examSections[id];
  const pages = pageNumbers(key + 2, last);
  const entries = {};
  let current;
  // Limit work queued in the PDF worker while this section loads.
  for (let start = 0; start < pages.length; start += 12) {
    const batch = await Promise.all(pages.slice(start, start + 12).map((number) => readPage(book.pdf, number)));
    for (const { number, items } of batch) {
      const marker = questionMarkers(items, id)[0];
      if (marker) current = entries[marker.number] = { pages: [], objectives: [] };
      if (!current) continue;
      const main = items.filter((item) => position(item) > 55);
      if (!main.length) continue;
      current.pages.push({
        number,
        top: Math.max(...main.map(position)) + 19,
        bottom: Math.max(43, Math.min(...main.map(position)) - 26),
        text: printText(main),
      });
      const tags = [...printText(main).matchAll(/\b(?:Objective|Section)\s+([1-5]\.\d+)\b/g)];
      current.objectives = [...new Set([...current.objectives, ...tags.map((tag) => tag[1])])];
    }
  }
  if (Object.keys(entries).length !== questionCount) {
    throw Error(`The explanations for Test ${id} could not be read from this PDF.`);
  }
  return entries;
}

export async function getExcerpt(pdf, number, bounds, canvas) {
  const page = await pdf.getPage(number);
  if (!canvas.isConnected) return;
  const scale = 2.25;
  const viewport = page.getViewport({ scale });
  const leftMargin = 27;
  canvas.width = Math.ceil(viewport.width - 2 * leftMargin * scale);
  canvas.height = Math.ceil((bounds.top - bounds.bottom) * scale);
  await page.render({
    canvas,
    viewport,
    transform: [1, 0, 0, 1, -leftMargin * scale, bounds.top * scale - viewport.height],
    background: '#fff',
  }).promise;
}

