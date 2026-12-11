import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CSV_PATH = path.resolve(__dirname, '../src/data/chatbot_faq.csv');
const OUT_JSON_PATH = path.resolve(__dirname, '../src/data/chatbot_faq.preprocessed.json');

export const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'am', 'was', 'were', 'be', 'been', 'being',
  'do', 'does', 'did', 'can', 'could', 'will', 'would', 'should', 'may', 'might',
  'i', 'me', 'my', 'you', 'your', 'we', 'our', 'it', 'its', 'this', 'that',
  'these', 'those', 'to', 'of', 'in', 'on', 'at', 'by', 'for', 'with', 'from',
  'about', 'into', 'through', 'if', 'or', 'and', 'as', 'there', 'any', 'some',
  'all', 'what', 'where', 'when', 'why', 'how', 'who', 'which',
]);

export function normalizeWord(word) {
  let w = word.toLowerCase();
  if (w === 'site') return 'website';
  if (w === 'signup') return 'register';
  if (w === 'signin') return 'login';
  if (w === 'logout') return 'logout';
  if (w.endsWith('ly') && w.length > 4) w = w.slice(0, -2);
  if (w.endsWith('ies') && w.length > 4) return `${w.slice(0, -3)}y`;
  if (w.endsWith('ing') && w.length > 5) return w.slice(0, -3);
  if (w.endsWith('ed') && w.length > 4) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss') && w.length > 3) return w.slice(0, -1);
  return w;
}

export function normalizePhrase(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\blog\s+out\b/g, 'logout')
    .replace(/\blog\s+in\b/g, 'login')
    .replace(/\bsign\s+in\b/g, 'login')
    .replace(/\bsign\s+up\b/g, 'register')
    .replace(/\buser[-\s]+friendly\b/g, 'userfriendly')
    .replace(/\b24\/7\b/g, '247');
}

export function tokenize(text) {
  const normalized = normalizePhrase(text);
  const rawWords = normalized.match(/[a-z0-9]+/g) || [];
  const tokens = [];
  for (const raw of rawWords) {
    const norm = normalizeWord(raw);
    if (norm && !STOP_WORDS.has(norm)) {
      tokens.push(norm);
    }
  }
  return tokens;
}

function buildBigrams(tokens) {
  const bigrams = [];
  for (let i = 0; i < tokens.length - 1; i += 1) {
    bigrams.push(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return bigrams;
}

function parseCsv(csvText) {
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
      obj[h] = (cols[idx] || '').replace(/\s+/g, ' ').trim();
    });
    return obj;
  });
}

function main() {
  const rawCsv = fs.readFileSync(CSV_PATH, 'utf8');
  const records = parseCsv(rawCsv).filter((r) => r.question && r.answer);

  const entries = records.map((entry) => {
    const tokens = Array.from(new Set(tokenize(entry.question)));
    const answerTokens = Array.from(new Set(tokenize(entry.answer)));
    const bigrams = Array.from(new Set(buildBigrams(tokenize(entry.question))));
    const normalizedQuestion = normalizePhrase(entry.question)
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    return {
      id: entry.id,
      category: entry.category,
      question: entry.question,
      answer: entry.answer,
      normalizedQuestion,
      tokens,
      answerTokens,
      bigrams,
    };
  });

  const df = new Map();
  for (const entry of entries) {
    for (const t of entry.tokens) {
      df.set(t, (df.get(t) || 0) + 1);
    }
  }

  const n = Math.max(1, entries.length);
  const idf = {};
  for (const [t, count] of df.entries()) {
    idf[t] = Number((Math.log((n + 1) / (count + 0.5)) + 0.5).toFixed(4));
  }

  const output = {
    source: 'src/data/chatbot_faq.csv',
    totalEntries: entries.length,
    vocabularySize: Object.keys(idf).length,
    idf,
    entries,
  };

  fs.writeFileSync(OUT_JSON_PATH, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
  console.log(
    `Preprocessed ${entries.length} FAQ entries (vocabulary: ${output.vocabularySize} tokens) -> ${OUT_JSON_PATH}`
  );
}

main();
