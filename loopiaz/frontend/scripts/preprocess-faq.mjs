import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import {
  buildAnswerTerms,
  buildFaqDocumentTerms,
  buildTfIdfVector,
  computeIdfMap,
  normalizeForExactMatch,
} from '../src/data/nlpEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CSV_PATH = path.resolve(__dirname, '../src/data/chatbot_faq.csv');
const OUT_JSON_PATH = path.resolve(__dirname, '../src/data/chatbot_faq.preprocessed.json');

const MAX_ANSWER_LINES = 3;
const MAX_ANSWER_CHARS = 185;

export function parseCsv(csvText) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csvText[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && csvText[i + 1] === '\n') i += 1;
      row.push(field);
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = (cols[idx] || '').replace(/[ \t]+/g, ' ').trim();
    });
    return obj;
  });
}

export function computeCsvChecksum(csvText) {
  return crypto
    .createHash('sha256')
    .update(csvText.replace(/\r\n/g, '\n'), 'utf8')
    .digest('hex');
}

export function buildPreprocessedFaqPayload(rawCsv) {
  const records = parseCsv(rawCsv).filter((r) => r.question && r.answer);
  const checksum = computeCsvChecksum(rawCsv);

  const prepared = records.map((entry) => {
    const lineCount = entry.answer.split(/\r?\n/).filter((l) => l.trim()).length;
    if (lineCount > MAX_ANSWER_LINES) {
      throw new Error(
        `FAQ #${entry.id} answer exceeds ${MAX_ANSWER_LINES} lines (${lineCount} lines).`
      );
    }
    if (entry.answer.length > MAX_ANSWER_CHARS) {
      throw new Error(
        `FAQ #${entry.id} answer exceeds ${MAX_ANSWER_CHARS} characters (${entry.answer.length} chars) to stay concise (1-3 lines).`
      );
    }

    const { qTokens, qBigrams, catTokens, terms: qTerms } = buildFaqDocumentTerms(
      entry.question,
      entry.category
    );
    const { aTokens, terms: aTerms } = buildAnswerTerms(entry.answer);

    return {
      entry,
      qTokens: Array.from(new Set(qTokens)),
      qBigrams: Array.from(new Set(qBigrams)),
      catTokens: Array.from(new Set(catTokens)),
      aTokens: Array.from(new Set(aTokens)),
      qTerms,
      aTerms,
    };
  });

  // Compute smooth IDF across both question-side and answer-side documents
  const idf = computeIdfMap(prepared.map((p) => p.qTerms));
  const answerIdf = computeIdfMap(prepared.map((p) => p.aTerms));
  const defaultOovIdf = Number((Math.log(Math.max(1, prepared.length) + 1) + 1.0).toFixed(4));

  const entries = prepared.map((p) => ({
    id: p.entry.id,
    category: p.entry.category,
    question: p.entry.question,
    answer: p.entry.answer,
    normalizedQuestion: normalizeForExactMatch(p.entry.question),
    tokens: p.qTokens,
    categoryTokens: p.catTokens,
    answerTokens: p.aTokens,
    bigrams: p.qBigrams,
    questionVector: buildTfIdfVector(p.qTerms, idf, defaultOovIdf),
    answerVector: buildTfIdfVector(p.aTerms, answerIdf, defaultOovIdf),
  }));

  return {
    source: 'src/data/chatbot_faq.csv',
    sourceChecksum: checksum,
    nlpVersion: '2.0-tfidf-cosine',
    totalEntries: entries.length,
    vocabularySize: Object.keys(idf).length,
    defaultOovIdf,
    idf,
    answerIdf,
    entries,
  };
}

function main() {
  const rawCsv = fs.readFileSync(CSV_PATH, 'utf8');
  const output = buildPreprocessedFaqPayload(rawCsv);
  fs.writeFileSync(OUT_JSON_PATH, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
  console.log(
    `Preprocessed ${output.totalEntries} FAQ entries (vocabulary: ${output.vocabularySize} terms, checksum: ${output.sourceChecksum.slice(0, 12)}) -> ${OUT_JSON_PATH}`
  );
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  main();
}
