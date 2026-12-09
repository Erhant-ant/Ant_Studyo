import type {
  AppLocale,
  IntegrityCheckResult,
  IntegrityViolation,
  PreservedEntitiesSummary,
} from "../../lib/ipc/schemas";

export interface ManuscriptProtectedEntities {
  numbersCount: number;
  statisticsCount: number;
  citationsCount: number;
  doisUrlsCount: number;
  negationsCount: number;
  correlationsCount: number;
  scientificTermsCount: number;
}

const NUMBER_TOKEN_RE = /(?:%\s*\d+(?:[.,]\d+)?|\b\d+(?:[.,]\d+)?\s*%|\b\d+(?:[.,]\d+)?\b)/gu;
const YEAR_RE = /\b(?:19\d{2}|20\d{2})[a-z]?\b/gu;
const DOI_RE = /\b10\.\d{4,9}\/[^\s,;)"']+/giu;
const URL_RE = /(?:https?:\/\/[^\s,;)"']+|www\.[^\s,;)"']+)/giu;
const PAREN_CITATION_RE = /\([^()]{2,110}\b(?:19\d{2}|20\d{2})[a-z]?[^()]*\)/gu;
const NARRATIVE_CITATION_RE =
  /\b[A-ZÇĞİÖŞÜ][\p{L}'-]{1,28}(?:\s+(?:ve|&|and)\s+[A-ZÇĞİÖŞÜ][\p{L}'-]{1,28}|\s+(?:vd\.|et\s+al\.))?\s*\((?:19\d{2}|20\d{2})[a-z]?(?:[^()]{0,30})?\)/gu;
const STAT_EXPR_RE =
  /(?:\b(?:[nNpPrRtFBzM]|SD|SS|SE|df|CI|GA|OR|HR|ICC|KR-?20|R\^?2|R²|χ²|chi-?square|Cronbach['’]?s?\s*(?:α|alpha)|alpha|beta|rho|tau|omega|η²|eta\^?2)\b\s*(?:\([^)]{1,16}\))?\s*(?:[<>=≤≥±:]\s*-?\d+(?:[.,]\d+)?%?)|(?:[αβρω])\s*[<>=≤≥]\s*-?\d+(?:[.,]\d+)?)/giu;

const NEGATION_TR_RE =
  /\b(?:değil[\p{L}]*|yok(?:tur|tu|sa)?|hiç(?:bir[\p{L}]*)?|olmayan[\p{L}]*|olmadığ[\p{L}]*|bulunmamak[\p{L}]*|bulunmadığ[\p{L}]*|bulunmamış[\p{L}]*|saptanmamak[\p{L}]*|saptanmamış[\p{L}]*|etkilememek[\p{L}]*|etkilemediğ[\p{L}]*|göstermemek[\p{L}]*|göstermemiş[\p{L}]*|anlamsız[\p{L}]*|ilişkisiz[\p{L}]*|reddedil[\p{L}]*)\b/giu;
const NEGATION_EN_RE =
  /\b(?:not|no|never|neither|nor|without|none|cannot|can't|did\s+not|didn't|does\s+not|doesn't|do\s+not|don't|failed\s+to|fail\s+to|non-?significant|insignificant|lack(?:s|ed|ing)?|absent|no\s+significant)\b/giu;

const CORRELATION_RE =
  /\b(?:ilişki[\p{L}]*|korelasyon[\p{L}]*|bağlantı[\p{L}]*|birliktelik[\p{L}]*|eş\s*değişim[\p{L}]*|correlation[\p{L}]*|correlate[\p{L}]*|association[\p{L}]*|associated|relationship[\p{L}]*|linked|co-?occur[\p{L}]*)\b/giu;
const CAUSATION_RE =
  /\b(?:neden\s+ol[\p{L}]*|yol\s+aç[\p{L}]*|sebep\s+ol[\p{L}]*|etkile(?:mek|r|di|miş|yen|yecek)[\p{L}]*|belirlemek[\p{L}]*|doğurmak[\p{L}]*|tetikle[\p{L}]*|causes?|caused|causing|drives?|drove|driving|determines?|determined|leads?\s+to|led\s+to|results?\s+in|resulted\s+in|produces?|induces?|impacts?)\b/giu;

const DIRECTION_POS_TR_RE =
  /\b(?:pozitif[\p{L}]*|olumlu[\p{L}]*|artış[\p{L}]*|arttır[\p{L}]*|artır[\p{L}]*)\b/giu;
const DIRECTION_NEG_TR_RE =
  /\b(?:negatif[\p{L}]*|olumsuz[\p{L}]*|azalış[\p{L}]*|azalt[\p{L}]*|düşüş[\p{L}]*)\b/giu;
const DIRECTION_POS_EN_RE =
  /\b(?:positive(?:ly)?|increase[ds]?|increasing|higher|greater|elevat[\p{L}]*)\b/giu;
const DIRECTION_NEG_EN_RE =
  /\b(?:negative(?:ly)?|decrease[ds]?|decreasing|lower|reduced?|reduc[\p{L}]*|declin[\p{L}]*)\b/giu;

const SIGNIFICANCE_TR_RE = /\b(?:istatistiksel\s+olarak\s+anlamlı[\p{L}]*|anlamlı[\p{L}]*)\b/giu;
const SIGNIFICANCE_EN_RE = /\b(?:statistically\s+significant|significant(?:ly)?)\b/giu;

const CERTAINTY_TR_RE =
  /\b(?:kesinlikle|şüphesiz|kuşkusuz|mutlak[\p{L}]*|tamamen|her\s+zaman|kanıtlamak[\p{L}]*|kanıtlar|ispatlamak[\p{L}]*|ispatlar)\b/giu;
const CERTAINTY_EN_RE =
  /\b(?:proves?|proved|proven|undeniabl[\p{L}]*|conclusively|definitively|certainly|undoubtedly|always|100%|beyond\s+doubt|completely\s+proves?)\b/giu;

const SCIENTIFIC_ACRONYM_RE = /\b[A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ0-9-]{1,7}\b/gu;
const SCIENTIFIC_TERMS_RE =
  /\b(?:ANOVA|ANCOVA|MANOVA|SPSS|Cronbach|Likert|Pearson|Spearman|Kendall|Bonferroni|Shapiro-Wilk|Kolmogorov-Smirnov|Mann-Whitney|Kruskal-Wallis|Wilcoxon|Tukey|Levene|Bartlett|Kaiser-Meyer-Olkin|KMO|CFA|EFA|SEM|OLS|logistic\s+regression|linear\s+regression|regresyon|varyans\s+analizi|güvenirlik\s+katsayısı|örneklem\s+büyüklüğü|hipotez|plasebo|placebo|randomiz[\p{L}]*|boylamsal|longitudinal|cross-sectional|kesitsel)\b/giu;

const IGNORE_ACRONYMS = new Set(["TR", "EN", "US", "UK", "AI", "YZ", "ID", "VS", "NO"]);

function matchAll(text: string, re: RegExp): string[] {
  re.lastIndex = 0;
  return text.match(re) ?? [];
}

function testRegex(text: string, re: RegExp): boolean {
  re.lastIndex = 0;
  return re.test(text);
}

function normalizeNumberToken(tok: string): string {
  let cleaned = tok.replace(/\s+/gu, "");
  if (cleaned.startsWith("%")) {
    cleaned = `${cleaned.slice(1)}%`;
  }
  return cleaned.replace(",", ".");
}

function normalizeStatToken(tok: string): string {
  return tok
    .replace(/\s+/gu, "")
    .toLowerCase()
    .replace(",", ".")
    .replace("r^2", "r²")
    .replace("r2", "r²")
    .replace("alpha", "α")
    .replace("beta", "β");
}

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function extractEntities(text: string) {
  const numbers = matchAll(text, NUMBER_TOKEN_RE).map(normalizeNumberToken).sort();
  const statistics = matchAll(text, STAT_EXPR_RE).map(normalizeStatToken).sort();
  const dois = matchAll(text, DOI_RE)
    .map((m) => m.replace(/\.+$/u, "").toLowerCase())
    .sort();
  const urls = matchAll(text, URL_RE)
    .map((m) => m.replace(/\.+$/u, "").toLowerCase())
    .sort();
  const years = matchAll(text, YEAR_RE).sort();
  const parenCites = matchAll(text, PAREN_CITATION_RE).map((m) => m.replace(/\s+/gu, " ").trim());
  const narrCites = matchAll(text, NARRATIVE_CITATION_RE).map((m) =>
    m.replace(/\s+/gu, " ").trim(),
  );
  const citations = Array.from(new Set([...parenCites, ...narrCites])).sort();
  const acronyms = Array.from(
    new Set(matchAll(text, SCIENTIFIC_ACRONYM_RE).filter((m) => !IGNORE_ACRONYMS.has(m))),
  );
  const terms = Array.from(
    new Set(matchAll(text, SCIENTIFIC_TERMS_RE).map((m) => m.toLowerCase())),
  );
  const scientificTerms = Array.from(new Set([...acronyms, ...terms])).sort();

  return { numbers, statistics, dois, urls, years, citations, scientificTerms };
}

/**
 * Computes real counts of scientific invariants present in the active manuscript.
 */
export function extractManuscriptProtectedEntities(
  text: string,
  language: AppLocale,
): ManuscriptProtectedEntities {
  const ent = extractEntities(text);
  const negRe = language === "tr-TR" ? NEGATION_TR_RE : NEGATION_EN_RE;
  return {
    numbersCount: ent.numbers.length,
    statisticsCount: ent.statistics.length,
    citationsCount: ent.citations.length,
    doisUrlsCount: ent.dois.length + ent.urls.length,
    negationsCount: matchAll(text, negRe).length,
    correlationsCount: matchAll(text, CORRELATION_RE).length,
    scientificTermsCount: ent.scientificTerms.length,
  };
}

/**
 * Deterministic client-side mirror of Python's Scientific Integrity Guard.
 * Executes in <2 ms on every suggestion and as a final pre-apply safety lock
 * before Tiptap can modify user prose. Never fabricates MiniLM similarity scores.
 */
export function evaluateIntegrityDeterministicClient(params: {
  original: string;
  suggested: string;
  language: AppLocale;
  uiLocale?: AppLocale;
  sourceText?: string | null;
}): IntegrityCheckResult {
  const { original, suggested, language, sourceText = null } = params;
  const isTrUi = (params.uiLocale ?? language) === "tr-TR";
  const origClean = original.trim();
  const suggClean = suggested.trim();
  const violations: IntegrityViolation[] = [];

  const push = (
    code: string,
    severity: "block" | "warn",
    trMsg: string,
    enMsg: string,
    detail: string | null = null,
  ) => {
    violations.push({
      code,
      severity,
      message: isTrUi ? trMsg : enMsg,
      detail,
    });
  };

  if (sourceText !== null && (!origClean || !sourceText.includes(origClean))) {
    push(
      "substring_missing",
      "block",
      "Önerilen orijinal ifade kaynak metinde birebir bulunamadı (hayalet öneri engellendi).",
      "The quoted original span does not exist verbatim in the source text (phantom edit blocked).",
    );
  }

  const origEnt = extractEntities(origClean);
  const suggEnt = extractEntities(suggClean);

  if (!arraysEqual(origEnt.numbers, suggEnt.numbers)) {
    push(
      "number_or_percentage_altered",
      "block",
      "Sayısal değerler, ondalıklar veya yüzdeler değiştirilmiş/eksiltilmiş.",
      "Numeric values, decimals, or percentages were altered or omitted.",
      `${origEnt.numbers.join(", ")} -> ${suggEnt.numbers.join(", ")}`,
    );
  }

  if (!arraysEqual(origEnt.statistics, suggEnt.statistics)) {
    push(
      "statistic_or_sample_altered",
      "block",
      "İstatistiksel katsayı veya örneklem ifadesi (n, p, r, R², α, β vb.) değişti.",
      "Statistical metric or sample size expression (n, p, r, R², α, β, etc.) was altered.",
      `${origEnt.statistics.join(", ")} -> ${suggEnt.statistics.join(", ")}`,
    );
  }

  if (!arraysEqual(origEnt.dois, suggEnt.dois) || !arraysEqual(origEnt.urls, suggEnt.urls)) {
    push(
      "doi_or_url_altered",
      "block",
      "DOI numarası veya URL adresi değiştirilmiş ya da silinmiş.",
      "A DOI identifier or URL address was altered or removed.",
    );
  }

  if (
    !arraysEqual(origEnt.citations, suggEnt.citations) ||
    !arraysEqual(origEnt.years, suggEnt.years)
  ) {
    push(
      "citation_or_author_altered",
      "block",
      "Metin içi atıf, yazar adı veya yayın yılı korunmamış.",
      "An in-text citation, author reference, or publication year was not preserved.",
    );
  }

  const negRe = language === "tr-TR" ? NEGATION_TR_RE : NEGATION_EN_RE;
  if (testRegex(origClean, negRe) !== testRegex(suggClean, negRe)) {
    push(
      "negation_flipped",
      "block",
      "Olumsuzluk ifadesinin kutbu tersine dönmüş (bilimsel bulgu anlamı ters çevrilmiş).",
      "Negation polarity flipped, reversing the scientific claim.",
    );
  }

  const origHasCorr = testRegex(origClean, CORRELATION_RE);
  const origHasCause = testRegex(origClean, CAUSATION_RE);
  const suggHasCause = testRegex(suggClean, CAUSATION_RE);
  if (origHasCorr && !origHasCause && suggHasCause) {
    push(
      "causality_shift",
      "block",
      "Korelasyon/ilişki ifadesi nedensellik iddiasına dönüştürülmüş; bilimsel iddia niteliği korunmalıdır.",
      "Correlation/association phrasing was shifted into a causal claim, altering scientific validity.",
    );
  }

  const posRe = language === "tr-TR" ? DIRECTION_POS_TR_RE : DIRECTION_POS_EN_RE;
  const negDirRe = language === "tr-TR" ? DIRECTION_NEG_TR_RE : DIRECTION_NEG_EN_RE;
  const sigRe = language === "tr-TR" ? SIGNIFICANCE_TR_RE : SIGNIFICANCE_EN_RE;

  const origPos = testRegex(origClean, posRe);
  const suggPos = testRegex(suggClean, posRe);
  const origNegDir = testRegex(origClean, negDirRe);
  const suggNegDir = testRegex(suggClean, negDirRe);

  const flippedDir = (origPos && suggNegDir && !suggPos) || (origNegDir && suggPos && !suggNegDir);
  const hasStatContext =
    origHasCorr || origEnt.statistics.length > 0 || testRegex(origClean, sigRe);

  if (flippedDir) {
    push(
      "direction_reversed",
      "block",
      "Bulguların yönü (pozitif/negatif veya artış/azalış) tersine çevrilmiş.",
      "The statistical direction (positive/negative or increase/decrease) was reversed.",
    );
  } else if (((suggPos && !origPos) || (suggNegDir && !origNegDir)) && hasStatContext) {
    push(
      "direction_or_significance_added",
      "warn",
      "Öneri, kaynak metinde açıkça belirtilmeyen bir yön nitelemesi (pozitif/negatif/artış/azalış) ekliyor.",
      "Suggestion introduces a directional qualifier not stated in the original.",
    );
  }

  if (
    testRegex(suggClean, sigRe) &&
    !testRegex(origClean, sigRe) &&
    origEnt.statistics.length > 0
  ) {
    push(
      "direction_or_significance_added",
      "warn",
      "Öneri, kaynak metinde yer almayan istatistiksel anlamlılık ifadesi ekliyor.",
      "Suggestion adds a statistical significance claim not explicitly stated in the original.",
    );
  }

  const certRe = language === "tr-TR" ? CERTAINTY_TR_RE : CERTAINTY_EN_RE;
  if (!testRegex(origClean, certRe) && testRegex(suggClean, certRe)) {
    push(
      "epistemic_certainty_shift",
      "warn",
      "Öneri ihtiyatlı/olasılıklı bilimsel dili aşırı kesinlik ifadesine yükseltiyor.",
      "Suggestion escalates tentative scholarly phrasing into an overly certain claim.",
    );
  }

  const suggTermSet = new Set(suggEnt.scientificTerms);
  const droppedTerms = origEnt.scientificTerms.filter((t) => !suggTermSet.has(t));
  if (droppedTerms.length > 0) {
    push(
      "scientific_term_dropped",
      "warn",
      "Öneri bazı bilimsel terimleri veya kısaltmaları kaldırıyor.",
      "Suggestion drops one or more scientific terms or technical acronyms.",
      droppedTerms.slice(0, 6).join(", "),
    );
  }

  const status: IntegrityCheckResult["status"] = violations.some((v) => v.severity === "block")
    ? "blocked"
    : violations.some((v) => v.severity === "warn")
      ? "warn"
      : "pass";

  const preservedEntities: PreservedEntitiesSummary = {
    numbers_count: origEnt.numbers.length,
    statistics_count: origEnt.statistics.length,
    citations_count: origEnt.citations.length,
    dois_urls_count: origEnt.dois.length + origEnt.urls.length,
    scientific_terms_count: origEnt.scientificTerms.length,
  };

  return {
    status,
    semantic_similarity: null,
    minilm_used: false,
    semantic_not_standalone_proof: true,
    violations,
    preserved_entities: preservedEntities,
  };
}
