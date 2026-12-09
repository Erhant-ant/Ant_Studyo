import { toTurkishLower, toTurkishUpper } from "../../core/turkishLocale";
import type { AppLocale, DocumentProfile, IntegrityCheckResult } from "../../lib/ipc/schemas";
import { evaluateIntegrityDeterministicClient } from "../integrity-guard/deterministicIntegrityGuard";

export type WritingCategory =
  | "spelling_mechanics"
  | "academic_style"
  | "readability"
  | "llm_academic";

export type WritingSeverity = "error" | "warning" | "info";

export interface WritingSuggestion {
  id: string;
  source: "deterministic" | "local_llm";
  ruleCode: string;
  spanHash: string;
  category: WritingCategory;
  severity: WritingSeverity;
  title: string;
  originalText: string;
  suggestedText: string | null;
  startChar: number;
  endChar: number;
  explanation: string;
  validationWarning: string | null;
  integrity?: IntegrityCheckResult | undefined;
  canAddToDictionary: boolean;
  dictionaryTerm?: string | undefined;
}

export type ReadabilityLevelKey =
  | "very_easy"
  | "easy"
  | "moderate"
  | "difficult"
  | "very_difficult"
  | "insufficient";

export interface ReadabilityReport {
  formula: "atesman_tr" | "flesch_en";
  score: number | null;
  levelKey: ReadabilityLevelKey;
  wordCount: number;
  sentenceCount: number;
  avgWordsPerSentence: number;
  longSentenceCount: number;
  passiveSentenceCount: number;
  passiveRatioPct: number;
}

export interface DeterministicAnalysisInput {
  text: string;
  docLanguage: AppLocale;
  uiLocale: AppLocale;
  profile: DocumentProfile;
  personalDictionaryTerms?: ReadonlySet<string>;
  ignoredSpanHashes?: ReadonlySet<string>;
}

export interface DeterministicAnalysisResult {
  suggestions: WritingSuggestion[];
  readability: ReadabilityReport;
  durationMs: number;
}

interface CharRange {
  start: number;
  end: number;
}

interface SentenceSpan {
  text: string;
  start: number;
  end: number;
  words: string[];
}

const KNOWN_ABBREVIATIONS = new Set([
  "dr",
  "prof",
  "doç",
  "yrd",
  "öğr",
  "gör",
  "arş",
  "uzm",
  "vd",
  "vb",
  "bkz",
  "yy",
  "vs",
  "krş",
  "çev",
  "ed",
  "haz",
  "s",
  "ss",
  "c",
  "no",
  "fig",
  "tab",
  "eq",
  "al",
  "et",
  "e.g",
  "i.e",
  "eg",
  "ie",
  "p",
  "pp",
  "vol",
  "ch",
  "sec",
  "mr",
  "mrs",
  "ms",
  "st",
  "ph.d",
]);

const TURKISH_REDUPLICATIONS = new Set([
  "yavaş",
  "tek",
  "zaman",
  "farklı",
  "ayrı",
  "küçük",
  "büyük",
  "adım",
  "gün",
  "yıl",
  "bölüm",
  "satır",
  "yer",
  "sıra",
  "ara",
  "kimi",
  "uzun",
  "kısa",
  "sık",
  "ince",
  "ağır",
  "hızlı",
  "yeni",
  "eski",
  "açık",
  "kapalı",
  "dolu",
  "boş",
  "kendi",
  "bire",
  "parça",
  "kat",
  "türlü",
  "çeşit",
  "renk",
  "dizi",
  "grup",
  "sınıf",
  "aşama",
  "düzey",
]);

const STANDARD_ACRONYMS = new Set([
  "II",
  "III",
  "IV",
  "VI",
  "VII",
  "VIII",
  "IX",
  "XI",
  "XII",
  "MB",
  "GB",
  "KB",
  "TB",
  "MS",
  "ID",
  "TR",
  "EN",
  "US",
  "UK",
  "EU",
  "UN",
  "PDF",
  "DOI",
  "URL",
  "URI",
  "HTML",
  "JSON",
  "XML",
  "CSV",
  "APA",
  "MLA",
  "TDK",
  "YÖK",
  "TÜİK",
  "WHO",
  "OECD",
  "UNESCO",
  "IEEE",
  "ISBN",
  "ISSN",
  "ORCID",
  "SPSS",
  "RAM",
  "CPU",
  "GPU",
  "VRAM",
  "SQL",
]);

const TR_TYPO_MAP: Record<string, string> = {
  herkez: "herkes",
  yalnış: "yanlış",
  yanlız: "yalnız",
  birşey: "bir şey",
  hiçbirşey: "hiçbir şey",
  herşey: "her şey",
  şuan: "şu an",
  yada: "ya da",
  birkac: "birkaç",
  orjinal: "orijinal",
  döküman: "doküman",
  insiyatif: "inisiyatif",
  laboratuar: "laboratuvar",
  labaratuvar: "laboratuvar",
  matamatik: "matematik",
  proğram: "program",
  süpriz: "sürpriz",
  tesbit: "tespit",
  çünki: "çünkü",
  peşpeşe: "peş peşe",
  ardarda: "art arda",
  üniverste: "üniversite",
  araştima: "araştırma",
  degerlendirme: "değerlendirme",
  calisma: "çalışma",
  yontem: "yöntem",
  tartisma: "tartışma",
  ozet: "özet",
};

const TR_PHRASE_TYPO_MAP: Array<{ pattern: RegExp; replacement: string }> = [
  { pattern: /\bbir\s+çok\b/giu, replacement: "birçok" },
  { pattern: /\bbir\s+kaç\b/giu, replacement: "birkaç" },
];

const EN_TYPO_MAP: Record<string, string> = {
  teh: "the",
  recieve: "receive",
  occured: "occurred",
  seperate: "separate",
  definately: "definitely",
  accomodate: "accommodate",
  achive: "achieve",
  analaysis: "analysis",
  enviroment: "environment",
  goverment: "government",
  independant: "independent",
  managment: "management",
  necesary: "necessary",
  occurence: "occurrence",
  persistant: "persistent",
  publically: "publicly",
  refered: "referred",
  relevent: "relevant",
  signficant: "significant",
  statisical: "statistical",
  thier: "their",
  wich: "which",
  untill: "until",
  writting: "writing",
  arguement: "argument",
  begining: "beginning",
  commitee: "committee",
  consistant: "consistent",
  hypthesis: "hypothesis",
  methdology: "methodology",
};

const TR_INFORMAL_MAP: Array<{ phrase: string; replacement: string }> = [
  { phrase: "çok iyi", replacement: "oldukça etkili" },
  { phrase: "bayağı", replacement: "oldukça" },
  { phrase: "bir sürü", replacement: "çok sayıda" },
  { phrase: "gibi şeyler", replacement: "benzeri unsurlar" },
  { phrase: "falan", replacement: "ve benzeri" },
  { phrase: "filan", replacement: "ve benzeri" },
  { phrase: "resmen", replacement: "belirgin biçimde" },
  { phrase: "acayip", replacement: "olağan dışı düzeyde" },
  { phrase: "süper", replacement: "oldukça başarılı" },
  { phrase: "harika", replacement: "dikkate değer" },
  { phrase: "aşırı derecede", replacement: "yüksek düzeyde" },
];

const EN_INFORMAL_MAP: Array<{ phrase: string; replacement: string }> = [
  { phrase: "a lot of", replacement: "numerous" },
  { phrase: "lots of", replacement: "numerous" },
  { phrase: "kind of", replacement: "somewhat" },
  { phrase: "sort of", replacement: "somewhat" },
  { phrase: "pretty much", replacement: "largely" },
  { phrase: "very good", replacement: "effective" },
  { phrase: "really big", replacement: "substantial" },
  { phrase: "huge amount", replacement: "considerable volume" },
  { phrase: "stuff", replacement: "elements" },
  { phrase: "things", replacement: "factors" },
  { phrase: "obviously", replacement: "notably" },
  { phrase: "everyone knows", replacement: "it is widely established that" },
];

const TR_OVERCLAIM_MAP: Array<{ phrase: string; replacement: string }> = [
  { phrase: "kesinlikle kanıtlamaktadır", replacement: "güçlü biçimde desteklemektedir" },
  { phrase: "şüphesiz ispatlamaktadır", replacement: "anlamlı kanıt sunmaktadır" },
  { phrase: "tamamen kanıtlar", replacement: "tutarlı biçimde destekler" },
  { phrase: "kesin olarak kanıtlar", replacement: "güçlü biçimde işaret eder" },
];

const EN_OVERCLAIM_MAP: Array<{ phrase: string; replacement: string }> = [
  { phrase: "proves beyond doubt", replacement: "strongly supports" },
  { phrase: "undeniably proves", replacement: "provides robust evidence for" },
  { phrase: "completely proves", replacement: "consistently supports" },
  { phrase: "100% proves", replacement: "strongly indicates" },
];

const TR_CONNECTORS = [
  "ayrıca",
  "bununla birlikte",
  "ancak",
  "dolayısıyla",
  "öte yandan",
  "buna karşın",
  "bunun yanı sıra",
];

const EN_CONNECTORS = [
  "however",
  "moreover",
  "furthermore",
  "therefore",
  "additionally",
  "nevertheless",
  "consequently",
];

const STOPWORDS_TR = new Set([
  "olarak",
  "içinde",
  "üzerinde",
  "arasında",
  "tarafından",
  "hakkında",
  "birlikte",
  "sonra",
  "önce",
  "kadar",
  "ancak",
  "çünkü",
  "diğer",
  "bütün",
  "şekilde",
  "üzere",
]);

const STOPWORDS_EN = new Set([
  "which",
  "their",
  "there",
  "these",
  "those",
  "where",
  "while",
  "about",
  "after",
  "before",
  "between",
  "through",
  "during",
  "under",
  "above",
  "within",
  "without",
  "should",
  "would",
  "could",
  "being",
]);

const BIBLIOGRAPHY_HEADER_RE = /^(?:kaynakça|kaynaklar|references|bibliography)\s*$/iu;

/**
 * Deterministic 32-bit FNV-1a hash used to key `ignored_rules.span_hash` stably across sessions.
 */
export function computeSpanHash(ruleCode: string, originalText: string): string {
  const input = `${ruleCode}::${originalText.normalize("NFC")}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function normalizeTerm(term: string, locale: AppLocale): string {
  const nfc = term.normalize("NFC").trim();
  return locale === "tr-TR" ? toTurkishLower(nfc) : nfc.toLowerCase();
}

function preserveCasing(original: string, replacement: string, locale: AppLocale): string {
  if (!original || !replacement) return replacement;
  const upperOrig = locale === "tr-TR" ? toTurkishUpper(original) : original.toUpperCase();
  const lowerOrig = locale === "tr-TR" ? toTurkishLower(original) : original.toLowerCase();

  if (original === upperOrig && original !== lowerOrig) {
    return locale === "tr-TR" ? toTurkishUpper(replacement) : replacement.toUpperCase();
  }
  const firstOrig = original[0] ?? "";
  const firstUpper = locale === "tr-TR" ? toTurkishUpper(firstOrig) : firstOrig.toUpperCase();
  const firstLower = locale === "tr-TR" ? toTurkishLower(firstOrig) : firstOrig.toLowerCase();
  if (firstOrig === firstUpper && firstOrig !== firstLower) {
    const firstRepl = replacement[0] ?? "";
    const replHead = locale === "tr-TR" ? toTurkishUpper(firstRepl) : firstRepl.toUpperCase();
    return `${replHead}${replacement.slice(1)}`;
  }
  return replacement;
}

function escapeRegExp(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findProtectedSpans(text: string): CharRange[] {
  const spans: CharRange[] = [];
  const patterns = [
    /https?:\/\/[^\s)]+/giu,
    /\bwww\.[^\s)]+/giu,
    /\b10\.\d{4,9}\/[^\s,;)"]+/giu,
    /[^\s@]+@[^\s@]+\.[^\s@]+/giu,
    /\([^()]{2,90}\b(?:19|20)\d{2}[a-z]?[^()]*\)/giu,
    /"[^"\n]{10,}"/gu,
    /“[^”\n]{10,}”/gu,
  ];
  for (const re of patterns) {
    re.lastIndex = 0;
    let m = re.exec(text);
    while (m !== null) {
      spans.push({ start: m.index, end: m.index + m[0].length });
      m = re.exec(text);
    }
  }
  return spans;
}

function overlapsAny(start: number, end: number, spans: CharRange[]): boolean {
  for (const s of spans) {
    if (start < s.end && end > s.start) {
      return true;
    }
  }
  return false;
}

function findBibliographyCutoff(text: string): number {
  const lines = text.split("\n");
  let offset = 0;
  for (const line of lines) {
    if (BIBLIOGRAPHY_HEADER_RE.test(line.trim())) {
      return offset;
    }
    offset += line.length + 1;
  }
  return text.length;
}

function splitSentencesWithOffsets(text: string, cutoff: number): SentenceSpan[] {
  const bounded = text.slice(0, cutoff);
  const paragraphs = bounded.split(/\n\n+/u);
  const sentences: SentenceSpan[] = [];

  let cursor = 0;
  for (const rawPara of paragraphs) {
    const paraStart = bounded.indexOf(rawPara, cursor);
    if (paraStart < 0) continue;
    cursor = paraStart + rawPara.length;

    if (!rawPara.trim()) continue;

    let sentStartRel = 0;
    for (let i = 0; i < rawPara.length; i += 1) {
      const ch = rawPara[i];
      if (ch !== "." && ch !== "!" && ch !== "?") continue;

      // Skip decimal numbers like 0.05
      const prevCh = i > 0 ? (rawPara[i - 1] ?? "") : "";
      const nextCh = i + 1 < rawPara.length ? (rawPara[i + 1] ?? "") : "";
      if (ch === "." && /\d/u.test(prevCh) && /\d/u.test(nextCh)) continue;

      // Skip ellipsis or non-terminal punctuation inside URLs/DOIs
      if (nextCh && !/[\s"')\]”]/u.test(nextCh)) continue;

      // Check abbreviation before period
      if (ch === ".") {
        const before = rawPara.slice(sentStartRel, i);
        const tokenMatch = /([\p{L}.]+)$/u.exec(before);
        const token = tokenMatch?.[1] ? toTurkishLower(tokenMatch[1]) : "";
        if (KNOWN_ABBREVIATIONS.has(token) || (token.length === 1 && /[\p{L}]/u.test(token))) {
          continue;
        }
      }

      const rawSlice = rawPara.slice(sentStartRel, i + 1);
      const trimmedLead = rawSlice.length - rawSlice.trimStart().length;
      const trimmed = rawSlice.trim();
      if (trimmed) {
        const start = paraStart + sentStartRel + trimmedLead;
        const end = start + trimmed.length;
        const words = trimmed.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [];
        sentences.push({ text: trimmed, start, end, words });
      }
      sentStartRel = i + 1;
    }

    const tailSlice = rawPara.slice(sentStartRel);
    const tailTrimmed = tailSlice.trim();
    if (tailTrimmed) {
      const lead = tailSlice.length - tailSlice.trimStart().length;
      const start = paraStart + sentStartRel + lead;
      const end = start + tailTrimmed.length;
      const words = tailTrimmed.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [];
      sentences.push({ text: tailTrimmed, start, end, words });
    }
  }

  return sentences;
}

function countTurkishSyllables(word: string): number {
  const vowels = word.match(/[aeıioöuüAEIİOÖUÜ]/gu);
  return Math.max(1, vowels ? vowels.length : 1);
}

function countEnglishSyllables(word: string): number {
  const cleaned = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!cleaned) return 1;
  if (cleaned.length <= 3) return 1;
  const stripped = cleaned.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/u, "").replace(/^y/u, "");
  const groups = stripped.match(/[aeiouy]{1,2}/gu);
  return Math.max(1, groups ? groups.length : 1);
}

function hasPassiveIndicator(sentence: string, language: AppLocale): boolean {
  if (language === "tr-TR") {
    return /\b[\p{L}]{3,}(?:il|ıl|ul|ül|in|ın|un|ün)(?:miş|mış|muş|müş|mekte|makta|di|dı|du|dü|ti|tı|tu|tü|ecek|acak|ir|ır|ur|ür)(?:dir|dır|dur|dür|tir|tır|tur|tür)?\b/iu.test(
      sentence,
    );
  }
  return /\b(?:is|are|was|were|been|be|being)\s+[a-z]{3,}(?:ed|en|wn|ht|lt)\b/i.test(sentence);
}

function classifyReadabilityLevel(score: number): ReadabilityLevelKey {
  if (score >= 80) return "very_easy";
  if (score >= 65) return "easy";
  if (score >= 45) return "moderate";
  if (score >= 25) return "difficult";
  return "very_difficult";
}

function computeReadability(sentences: SentenceSpan[], docLanguage: AppLocale): ReadabilityReport {
  const validSentences = sentences.filter((s) => s.words.length >= 2);
  const allWords = validSentences.flatMap((s) => s.words);
  const wordCount = allWords.length;
  const sentenceCount = validSentences.length;
  const avgWordsPerSentence =
    sentenceCount > 0 ? Number((wordCount / sentenceCount).toFixed(1)) : 0;
  const longSentenceCount = validSentences.filter((s) => s.words.length > 40).length;
  const passiveSentenceCount = validSentences.filter((s) =>
    hasPassiveIndicator(s.text, docLanguage),
  ).length;
  const passiveRatioPct =
    sentenceCount > 0 ? Number(((passiveSentenceCount / sentenceCount) * 100).toFixed(1)) : 0;

  const formula = docLanguage === "tr-TR" ? "atesman_tr" : "flesch_en";

  if (wordCount < 15 || sentenceCount === 0) {
    return {
      formula,
      score: null,
      levelKey: "insufficient",
      wordCount,
      sentenceCount,
      avgWordsPerSentence,
      longSentenceCount,
      passiveSentenceCount,
      passiveRatioPct,
    };
  }

  let totalSyllables = 0;
  for (const w of allWords) {
    totalSyllables += docLanguage === "tr-TR" ? countTurkishSyllables(w) : countEnglishSyllables(w);
  }
  const avgSyllablesPerWord = totalSyllables / wordCount;
  const rawScore =
    docLanguage === "tr-TR"
      ? 198.825 - 40.175 * avgSyllablesPerWord - 2.61 * (wordCount / sentenceCount)
      : 206.835 - 1.015 * (wordCount / sentenceCount) - 84.6 * avgSyllablesPerWord;

  const clamped = Number(Math.max(0, Math.min(100, rawScore)).toFixed(1));
  return {
    formula,
    score: clamped,
    levelKey: classifyReadabilityLevel(clamped),
    wordCount,
    sentenceCount,
    avgWordsPerSentence,
    longSentenceCount,
    passiveSentenceCount,
    passiveRatioPct,
  };
}

/**
 * Extracts the surrounding sentence for a user-selected word or short phrase
 * so the context-aware local LLM word recommender receives grammatical context.
 */
export function extractSelectionSentenceContext(
  fullText: string,
  selectedText: string,
): { sentence: string; matchStart: number; matchEnd: number } | null {
  const cleanedSel = selectedText.trim();
  if (!cleanedSel || !fullText.trim()) return null;

  const idx = fullText.indexOf(cleanedSel);
  if (idx < 0) {
    return { sentence: cleanedSel, matchStart: 0, matchEnd: cleanedSel.length };
  }

  const sentences = splitSentencesWithOffsets(fullText, fullText.length);
  const enclosing = sentences.find((s) => idx >= s.start && idx + cleanedSel.length <= s.end);
  if (enclosing) {
    return {
      sentence: enclosing.text.slice(0, 1400),
      matchStart: idx,
      matchEnd: idx + cleanedSel.length,
    };
  }

  const winStart = Math.max(0, idx - 180);
  const winEnd = Math.min(fullText.length, idx + cleanedSel.length + 180);
  return {
    sentence: fullText.slice(winStart, winEnd).trim(),
    matchStart: idx,
    matchEnd: idx + cleanedSel.length,
  };
}

/**
 * Fast (<10 ms), deterministic, zero-hallucination Turkish & English academic
 * writing checker. Never mutates document content; respects personal dictionary
 * terms and persisted ignored rules.
 */
export function analyzeWritingDeterministic(
  input: DeterministicAnalysisInput,
): DeterministicAnalysisResult {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const { text, docLanguage, uiLocale } = input;
  const isTrUi = uiLocale === "tr-TR";
  const dictSet = new Set<string>();
  if (input.personalDictionaryTerms) {
    for (const term of input.personalDictionaryTerms) {
      dictSet.add(normalizeTerm(term, docLanguage));
    }
  }
  const ignoredSet = input.ignoredSpanHashes ?? new Set<string>();

  const cutoff = findBibliographyCutoff(text);
  const prose = text.slice(0, cutoff);
  const protectedSpans = findProtectedSpans(prose);
  const sentences = splitSentencesWithOffsets(text, cutoff);
  const readability = computeReadability(sentences, docLanguage);

  const suggestions: WritingSuggestion[] = [];
  const seenKeys = new Set<string>();

  const pushSuggestion = (
    draft: Omit<WritingSuggestion, "id" | "spanHash" | "source"> & {
      skipIfDictionaryMatch?: boolean;
    },
  ) => {
    if (draft.endChar <= draft.startChar) return;
    if (draft.skipIfDictionaryMatch && draft.dictionaryTerm) {
      if (dictSet.has(normalizeTerm(draft.dictionaryTerm, docLanguage))) {
        return;
      }
    }
    const spanHash = computeSpanHash(draft.ruleCode, draft.originalText);
    if (ignoredSet.has(spanHash)) return;
    const dedupKey = `${draft.ruleCode}:${draft.startChar}:${draft.endChar}`;
    if (seenKeys.has(dedupKey)) return;
    seenKeys.add(dedupKey);

    const integrity =
      draft.suggestedText !== null
        ? evaluateIntegrityDeterministicClient({
            original: draft.originalText,
            suggested: draft.suggestedText,
            language: docLanguage,
            uiLocale,
            sourceText: text,
          })
        : undefined;

    const mergedWarning =
      draft.validationWarning ??
      (integrity && integrity.violations.length > 0
        ? integrity.violations.map((v) => v.message).join(" ")
        : null);

    suggestions.push({
      id: `det-${draft.ruleCode}-${draft.startChar}-${draft.endChar}`,
      source: "deterministic",
      ruleCode: draft.ruleCode,
      spanHash,
      category: draft.category,
      severity: integrity?.status === "blocked" ? "error" : draft.severity,
      title: draft.title,
      originalText: draft.originalText,
      suggestedText: draft.suggestedText,
      startChar: draft.startChar,
      endChar: draft.endChar,
      explanation: draft.explanation,
      validationWarning: mergedWarning,
      integrity,
      canAddToDictionary: draft.canAddToDictionary,
      dictionaryTerm: draft.dictionaryTerm,
    });
  };

  // M1: Double / extra consecutive spaces within a line
  const doubleSpaceRe = /[^\S\r\n]{2,}/gu;
  let match = doubleSpaceRe.exec(prose);
  while (match !== null) {
    const start = match.index;
    const end = start + match[0].length;
    if (!overlapsAny(start, end, protectedSpans)) {
      pushSuggestion({
        ruleCode: "double_space",
        category: "spelling_mechanics",
        severity: "error",
        title: isTrUi ? "Gereksiz boşluk" : "Extra whitespace",
        originalText: match[0],
        suggestedText: " ",
        startChar: start,
        endChar: end,
        explanation: isTrUi
          ? "Sözcükler arasında birden fazla ardışık boşluk bulundu."
          : "Multiple consecutive spaces were detected between words.",
        validationWarning: null,
        canAddToDictionary: false,
      });
    }
    match = doubleSpaceRe.exec(prose);
  }

  // M2: Space directly before punctuation (skip ellipsis)
  const spaceBeforePunctRe = / +([,.;:?!])(?!\.\.)/gu;
  match = spaceBeforePunctRe.exec(prose);
  while (match !== null) {
    const start = match.index;
    const end = start + match[0].length;
    const punct = match[1] ?? "";
    if (!overlapsAny(start, end, protectedSpans)) {
      pushSuggestion({
        ruleCode: "space_before_punct",
        category: "spelling_mechanics",
        severity: "error",
        title: isTrUi ? "Noktalama öncesi boşluk" : "Space before punctuation",
        originalText: match[0],
        suggestedText: punct,
        startChar: start,
        endChar: end,
        explanation: isTrUi
          ? `"${punct}" noktalama işaretinden önce boşluk bırakılmamalıdır.`
          : `Remove the stray space before "${punct}".`,
        validationWarning: null,
        canAddToDictionary: false,
      });
    }
    match = spaceBeforePunctRe.exec(prose);
  }

  // M3: Missing space after comma / semicolon / period (protects decimals, abbreviations, DOIs, URLs)
  const missingSpaceRe = /([\p{L}]{2,})([,;.]|(?::))([\p{L}])/gu;
  match = missingSpaceRe.exec(prose);
  while (match !== null) {
    const wordBefore = match[1] ?? "";
    const punct = match[2] ?? "";
    const nextLetter = match[3] ?? "";
    const start = match.index;
    const end = start + match[0].length;
    const loweredBefore = toTurkishLower(wordBefore);
    if (
      !overlapsAny(start, end, protectedSpans) &&
      !(punct === "." && KNOWN_ABBREVIATIONS.has(loweredBefore))
    ) {
      pushSuggestion({
        ruleCode: "missing_space_after_punct",
        category: "spelling_mechanics",
        severity: "error",
        title: isTrUi ? "Noktalama sonrası eksik boşluk" : "Missing space after punctuation",
        originalText: match[0],
        suggestedText: `${wordBefore}${punct} ${nextLetter}`,
        startChar: start,
        endChar: end,
        explanation: isTrUi
          ? `"${punct}" işaretinden sonra bir boşluk ekleyin.`
          : `Insert a space after "${punct}".`,
        validationWarning: null,
        canAddToDictionary: false,
      });
    }
    match = missingSpaceRe.exec(prose);
  }

  // M4: Consecutive duplicate words (Turkish reduplication-safe)
  const dupWordRe = /\b([\p{L}]{2,})[ \t]+([\p{L}]{2,})\b/gu;
  match = dupWordRe.exec(prose);
  while (match !== null) {
    const first = match[1] ?? "";
    const second = match[2] ?? "";
    const normFirst = normalizeTerm(first, docLanguage);
    const normSecond = normalizeTerm(second, docLanguage);
    const start = match.index;
    const end = start + match[0].length;
    if (
      normFirst === normSecond &&
      !overlapsAny(start, end, protectedSpans) &&
      !(docLanguage === "tr-TR" && TURKISH_REDUPLICATIONS.has(normFirst))
    ) {
      pushSuggestion({
        ruleCode: "repeated_word",
        category: "spelling_mechanics",
        severity: "error",
        title: isTrUi ? "Ardışık sözcük tekrarı" : "Repeated consecutive word",
        originalText: match[0],
        suggestedText: first,
        startChar: start,
        endChar: end,
        explanation: isTrUi
          ? `"${first}" sözcüğü art arda iki kez yazılmış.`
          : `The word "${first}" is duplicated consecutively.`,
        validationWarning: null,
        canAddToDictionary: false,
      });
    }
    match = dupWordRe.exec(prose);
  }

  // M5: Verified common academic spelling typos (TR & EN)
  const typoMap = docLanguage === "tr-TR" ? TR_TYPO_MAP : EN_TYPO_MAP;
  const wordTokenRe = /\b[\p{L}]{2,}\b/gu;
  match = wordTokenRe.exec(prose);
  while (match !== null) {
    const rawWord = match[0];
    const start = match.index;
    const end = start + rawWord.length;
    const norm = normalizeTerm(rawWord, docLanguage);
    const baseFix = typoMap[norm];
    if (baseFix && !overlapsAny(start, end, protectedSpans)) {
      const fixed = preserveCasing(rawWord, baseFix, docLanguage);
      pushSuggestion({
        ruleCode: docLanguage === "tr-TR" ? "tr_common_typo" : "en_common_typo",
        category: "spelling_mechanics",
        severity: "error",
        title: isTrUi ? "Yazım hatası" : "Spelling correction",
        originalText: rawWord,
        suggestedText: fixed,
        startChar: start,
        endChar: end,
        explanation: isTrUi
          ? `"${rawWord}" yerine doğru yazım olan "${fixed}" biçimini kullanın.`
          : `Replace the misspelled word "${rawWord}" with "${fixed}".`,
        validationWarning: null,
        canAddToDictionary: true,
        dictionaryTerm: rawWord,
        skipIfDictionaryMatch: true,
      });
    }
    match = wordTokenRe.exec(prose);
  }

  if (docLanguage === "tr-TR") {
    for (const rule of TR_PHRASE_TYPO_MAP) {
      rule.pattern.lastIndex = 0;
      let pm = rule.pattern.exec(prose);
      while (pm !== null) {
        const start = pm.index;
        const end = start + pm[0].length;
        if (!overlapsAny(start, end, protectedSpans)) {
          const fixed = preserveCasing(pm[0], rule.replacement, "tr-TR");
          pushSuggestion({
            ruleCode: "tr_compound_spelling",
            category: "spelling_mechanics",
            severity: "error",
            title: isTrUi ? "Bitişik yazım kuralı" : "Turkish compound spelling",
            originalText: pm[0],
            suggestedText: fixed,
            startChar: start,
            endChar: end,
            explanation: isTrUi
              ? `TDK yazım kuralına göre "${pm[0]}" ifadesi "${fixed}" şeklinde bitişik yazılır.`
              : `In standard Turkish orthography, "${pm[0]}" is written as "${fixed}".`,
            validationWarning: null,
            canAddToDictionary: true,
            dictionaryTerm: pm[0],
            skipIfDictionaryMatch: true,
          });
        }
        pm = rule.pattern.exec(prose);
      }
    }
  }

  // M6: Sentence-initial capitalization (Turkish I/İ/ı/i safe)
  for (const sent of sentences) {
    if (sent.words.length < 2) continue;
    const firstChar = sent.text[0] ?? "";
    if (!/[\p{Ll}]/u.test(firstChar)) continue;
    // Skip statistical variables at sentence start like "p < 0.05" or "n = 120"
    if (/^[a-z]\s*[<>=≤≥]/u.test(sent.text)) continue;
    if (overlapsAny(sent.start, sent.start + 1, protectedSpans)) continue;

    const firstWordMatch = /^[\p{L}]+/u.exec(sent.text);
    const firstWord = firstWordMatch?.[0] ?? firstChar;
    const upperHead = docLanguage === "tr-TR" ? toTurkishUpper(firstChar) : firstChar.toUpperCase();
    const fixedWord = `${upperHead}${firstWord.slice(1)}`;
    pushSuggestion({
      ruleCode: "sentence_capitalization",
      category: "spelling_mechanics",
      severity: "error",
      title: isTrUi ? "Cümle başı büyük harf" : "Sentence capitalization",
      originalText: firstWord,
      suggestedText: fixedWord,
      startChar: sent.start,
      endChar: sent.start + firstWord.length,
      explanation: isTrUi
        ? `Cümle başındaki "${firstWord}" sözcüğü büyük harfle başlamalıdır ("${fixedWord}").`
        : `Capitalize the opening word of the sentence: "${fixedWord}".`,
      validationWarning: null,
      canAddToDictionary: true,
      dictionaryTerm: firstWord,
      skipIfDictionaryMatch: true,
    });
  }

  // S1: Informal / colloquial expressions in academic prose
  const informalList = docLanguage === "tr-TR" ? TR_INFORMAL_MAP : EN_INFORMAL_MAP;
  for (const item of informalList) {
    const re = new RegExp(
      `(?<![\\p{L}\\p{N}])${escapeRegExp(item.phrase)}(?![\\p{L}\\p{N}])`,
      "giu",
    );
    let im = re.exec(prose);
    while (im !== null) {
      const start = im.index;
      const end = start + im[0].length;
      if (!overlapsAny(start, end, protectedSpans)) {
        const fixed = preserveCasing(im[0], item.replacement, docLanguage);
        pushSuggestion({
          ruleCode: "informal_expression",
          category: "academic_style",
          severity: "warning",
          title: isTrUi ? "Akademik olmayan ifade" : "Informal expression",
          originalText: im[0],
          suggestedText: fixed,
          startChar: start,
          endChar: end,
          explanation: isTrUi
            ? `"${im[0]}" ifadesi akademik metinler için gündelik kalabilir; "${fixed}" daha nesnel bir tondur.`
            : `"${im[0]}" sounds conversational for scholarly writing; consider "${fixed}".`,
          validationWarning: null,
          canAddToDictionary: false,
        });
      }
      im = re.exec(prose);
    }
  }

  // S2: Epistemic overclaiming / absolute certainty warnings
  const overclaimList = docLanguage === "tr-TR" ? TR_OVERCLAIM_MAP : EN_OVERCLAIM_MAP;
  for (const item of overclaimList) {
    const re = new RegExp(
      `(?<![\\p{L}\\p{N}])${escapeRegExp(item.phrase)}(?![\\p{L}\\p{N}])`,
      "giu",
    );
    let om = re.exec(prose);
    while (om !== null) {
      const start = om.index;
      const end = start + om[0].length;
      if (!overlapsAny(start, end, protectedSpans)) {
        const fixed = preserveCasing(om[0], item.replacement, docLanguage);
        pushSuggestion({
          ruleCode: "overclaiming_certainty",
          category: "academic_style",
          severity: "warning",
          title: isTrUi ? "Aşırı kesinlik ifadesi" : "Epistemic overclaiming",
          originalText: om[0],
          suggestedText: fixed,
          startChar: start,
          endChar: end,
          explanation: isTrUi
            ? "Bilimsel yazında ampirik bulgular genellikle ihtiyatlı (hedging) dille sunulur."
            : "Empirical scholarly claims typically benefit from measured epistemic hedging.",
          validationWarning: isTrUi
            ? "Bilimsel iddia gücü değişebilir; bulgularınızla uyumunu doğrulayın."
            : "Adjusts claim strength; confirm alignment with your empirical evidence.",
          canAddToDictionary: false,
        });
      }
      om = re.exec(prose);
    }
  }

  // S3: Overused discourse connectors (>= 3 occurrences in the same paragraph)
  const connectors = docLanguage === "tr-TR" ? TR_CONNECTORS : EN_CONNECTORS;
  const rawParagraphs = prose.split(/\n\n+/u);
  let paraCursor = 0;
  for (const para of rawParagraphs) {
    const paraStart = prose.indexOf(para, paraCursor);
    if (paraStart < 0) continue;
    paraCursor = paraStart + para.length;
    if (!para.trim()) continue;

    for (const conn of connectors) {
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(conn)}(?![\\p{L}\\p{N}])`, "giu");
      const hits: Array<{ start: number; end: number; text: string }> = [];
      let cm = re.exec(para);
      while (cm !== null) {
        hits.push({
          start: paraStart + cm.index,
          end: paraStart + cm.index + cm[0].length,
          text: cm[0],
        });
        cm = re.exec(para);
      }
      if (hits.length >= 3) {
        const third = hits[2];
        if (third && !overlapsAny(third.start, third.end, protectedSpans)) {
          pushSuggestion({
            ruleCode: "overused_connector",
            category: "academic_style",
            severity: "info",
            title: isTrUi ? "Aşırı kullanılan bağlaç" : "Overused transition",
            originalText: third.text,
            suggestedText: null,
            startChar: third.start,
            endChar: third.end,
            explanation: isTrUi
              ? `"${third.text}" geçiş ifadesi aynı paragrafta ${hits.length} kez kullanıldı; anlatım çeşitliliği için farklı bir bağlaç düşünün.`
              : `"${third.text}" appears ${hits.length} times in the same paragraph; vary transition phrasing for flow.`,
            validationWarning: null,
            canAddToDictionary: false,
          });
        }
      }
    }
  }

  // S4: Undefined repeated acronyms & AI/YZ mixing in Turkish manuscripts
  const acronymRe = /\b([A-ZÇĞİÖŞÜ]{2,6})\b/gu;
  const acronymOccurrences = new Map<string, Array<{ start: number; end: number }>>();
  match = acronymRe.exec(prose);
  while (match !== null) {
    const acr = match[1] ?? "";
    const start = match.index;
    const end = start + acr.length;
    if (!STANDARD_ACRONYMS.has(acr) && !overlapsAny(start, end, protectedSpans)) {
      const list = acronymOccurrences.get(acr) ?? [];
      list.push({ start, end });
      acronymOccurrences.set(acr, list);
    }
    match = acronymRe.exec(prose);
  }

  if (docLanguage === "tr-TR" && acronymOccurrences.has("AI") && acronymOccurrences.has("YZ")) {
    const firstAi = acronymOccurrences.get("AI")?.[0];
    if (firstAi) {
      pushSuggestion({
        ruleCode: "inconsistent_acronym_ai_yz",
        category: "academic_style",
        severity: "warning",
        title: isTrUi ? "Tutarsız kısaltma (AI / YZ)" : "Inconsistent acronym (AI / YZ)",
        originalText: "AI",
        suggestedText: null,
        startChar: firstAi.start,
        endChar: firstAi.end,
        explanation: isTrUi
          ? 'Aynı Türkçe belgede hem "AI" hem "YZ" kısaltmaları kullanılmış. Terminoloji tutarlılığı için tek bir biçim seçin.'
          : 'Both "AI" and "YZ" appear in the same Turkish manuscript; choose one consistently.',
        validationWarning: null,
        canAddToDictionary: false,
      });
    }
  }

  for (const [acr, locs] of acronymOccurrences.entries()) {
    if (locs.length < 2) continue;
    if (acr === "AI" || acr === "YZ") continue;
    const definedRe = new RegExp(`\\(\\s*${escapeRegExp(acr)}\\s*\\)`, "u");
    if (definedRe.test(prose)) continue;
    const first = locs[0];
    if (!first) continue;
    pushSuggestion({
      ruleCode: "undefined_acronym",
      category: "academic_style",
      severity: "info",
      title: isTrUi ? "Açılımı verilmemiş kısaltma" : "Undefined acronym",
      originalText: acr,
      suggestedText: null,
      startChar: first.start,
      endChar: first.end,
      explanation: isTrUi
        ? `"${acr}" kısaltması metinde ${locs.length} kez geçiyor ancak ilk kullanımda parantez içinde açılımı görünmüyor.`
        : `"${acr}" is used ${locs.length} times without an apparent parenthetical definition on first mention.`,
      validationWarning: null,
      canAddToDictionary: true,
      dictionaryTerm: acr,
      skipIfDictionaryMatch: true,
    });
  }

  // R1 & R2: Overly long sentences (> 40 words) and intra-sentence word repetition
  const stopwords = docLanguage === "tr-TR" ? STOPWORDS_TR : STOPWORDS_EN;
  for (const sent of sentences) {
    if (sent.words.length > 40) {
      pushSuggestion({
        ruleCode: "long_sentence",
        category: "readability",
        severity: "warning",
        title: isTrUi
          ? `Uzun cümle (${sent.words.length} kelime)`
          : `Long sentence (${sent.words.length} words)`,
        originalText: sent.text,
        suggestedText: null,
        startChar: sent.start,
        endChar: sent.end,
        explanation: isTrUi
          ? `Bu cümle ${sent.words.length} kelimeden oluşuyor (önerilen ≤ 40). Akademik okunabilirliği artırmak için iki cümleye bölmeyi değerlendirin.`
          : `This sentence contains ${sent.words.length} words (recommended ≤ 40). Consider splitting it into two clearer academic sentences.`,
        validationWarning: null,
        canAddToDictionary: false,
      });
    }

    const freq = new Map<string, number>();
    const sentWordRe = /\b[\p{L}]{5,}\b/gu;
    let wm = sentWordRe.exec(sent.text);
    while (wm !== null) {
      const raw = wm[0];
      const norm = normalizeTerm(raw, docLanguage);
      if (!stopwords.has(norm)) {
        const nextCount = (freq.get(norm) ?? 0) + 1;
        freq.set(norm, nextCount);
        if (nextCount === 3) {
          const absStart = sent.start + wm.index;
          const absEnd = absStart + raw.length;
          if (!overlapsAny(absStart, absEnd, protectedSpans)) {
            pushSuggestion({
              ruleCode: "sentence_word_repetition",
              category: "readability",
              severity: "info",
              title: isTrUi ? "Cümle içi sözcük tekrarı" : "Intra-sentence repetition",
              originalText: raw,
              suggestedText: null,
              startChar: absStart,
              endChar: absEnd,
              explanation: isTrUi
                ? `"${raw}" sözcüğü aynı cümlede 3 kez tekrarlandı. Seçerek bağlamsal kelime önericiyle akademik alternatif inceleyebilirsiniz.`
                : `"${raw}" appears 3 times in the same sentence. Select it to explore contextual alternatives in the Word Recommender.`,
              validationWarning: null,
              canAddToDictionary: false,
            });
          }
        }
      }
      wm = sentWordRe.exec(sent.text);
    }
  }

  suggestions.sort((a, b) => a.startChar - b.startChar || a.endChar - b.endChar);
  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();

  return {
    suggestions,
    readability,
    durationMs: Math.max(0, Math.round(t1 - t0)),
  };
}
