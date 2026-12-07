import type { VocabularyCardRecord } from '../storage/types';

export interface GlossaryEntry {
  word: string;
  baseForm: string;
  partOfSpeech: string;
  turkishMeaning: string;
  pronunciation: string;
  example: string;
  synonyms: string[];
}

/**
 * Curated offline EN-TR academic & research vocabulary dictionary (zero network calls).
 */
const OFFLINE_ACADEMIC_GLOSSARY: GlossaryEntry[] = [
  { word: 'abstract', baseForm: 'abstract', partOfSpeech: 'noun / adj.', turkishMeaning: 'özet; soyut', pronunciation: '/ˈæb.strækt/', example: 'The abstract summarizes the main findings of the study.', synonyms: ['summary', 'synopsis'] },
  { word: 'methodology', baseForm: 'methodology', partOfSpeech: 'noun', turkishMeaning: 'yöntembilim, araştırma yöntemi', pronunciation: '/ˌmeθ.əˈdɒl.ə.dʒi/', example: 'We describe the qualitative methodology in Section 3.', synonyms: ['approach', 'framework'] },
  { word: 'hypothesis', baseForm: 'hypothesis', partOfSpeech: 'noun', turkishMeaning: 'hipotez, varsayım, denence', pronunciation: '/haɪˈpɒθ.ə.sɪs/', example: 'The experiment confirmed our initial hypothesis.', synonyms: ['assumption', 'proposition'] },
  { word: 'empirical', baseForm: 'empirical', partOfSpeech: 'adjective', turkishMeaning: 'deneysel, görgül, gözleme dayalı', pronunciation: '/ɪmˈpɪr.ɪ.kəl/', example: 'The claim is supported by strong empirical evidence.', synonyms: ['observational', 'experimental'] },
  { word: 'correlation', baseForm: 'correlation', partOfSpeech: 'noun', turkishMeaning: 'korelasyon, karşılıklı ilişki', pronunciation: '/ˌkɒr.əˈleɪ.ʃən/', example: 'Correlation does not imply causation.', synonyms: ['association', 'relationship'] },
  { word: 'validity', baseForm: 'validity', partOfSpeech: 'noun', turkishMeaning: 'geçerlilik, doğruluk', pronunciation: '/vəˈlɪd.ə.ti/', example: 'Internal validity was strengthened through randomization.', synonyms: ['soundness', 'accuracy'] },
  { word: 'reliability', baseForm: 'reliability', partOfSpeech: 'noun', turkishMeaning: 'güvenilirlik, tutarlılık', pronunciation: '/rɪˌlaɪ.əˈbɪl.ə.ti/', example: 'Cronbach alpha measured scale reliability.', synonyms: ['consistency', 'dependability'] },
  { word: 'significant', baseForm: 'significant', partOfSpeech: 'adjective', turkishMeaning: 'anlamlı, önemli, belirgin', pronunciation: '/sɪɡˈnɪf.ɪ.kənt/', example: 'There was a statistically significant difference between groups.', synonyms: ['notable', 'substantial'] },
  { word: 'variable', baseForm: 'variable', partOfSpeech: 'noun / adj.', turkishMeaning: 'değişken', pronunciation: '/ˈveə.ri.ə.bəl/', example: 'Age was treated as a control variable.', synonyms: ['factor', 'parameter'] },
  { word: 'sample', baseForm: 'sample', partOfSpeech: 'noun / verb', turkishMeaning: 'örneklem; örneklemek', pronunciation: '/ˈsɑːm.pəl/', example: 'The study used a stratified sample of 420 students.', synonyms: ['specimen', 'cohort'] },
  { word: 'literature', baseForm: 'literature', partOfSpeech: 'noun', turkishMeaning: 'literatür, alanyazın, edebiyat', pronunciation: '/ˈlɪt.rə.tʃər/', example: 'Prior literature highlights gaps in offline document tools.', synonyms: ['scholarship', 'publications'] },
  { word: 'synthesis', baseForm: 'synthesis', partOfSpeech: 'noun', turkishMeaning: 'sentez, birleştirme', pronunciation: '/ˈsɪn.θə.sɪs/', example: 'This chapter presents a synthesis of twelve studies.', synonyms: ['integration', 'combination'] },
  { word: 'citation', baseForm: 'citation', partOfSpeech: 'noun', turkishMeaning: 'atıf, alıntı kaynağı', pronunciation: '/saɪˈteɪ.ʃən/', example: 'Every direct quote should include a verified citation.', synonyms: ['reference', 'quotation'] },
  { word: 'qualitative', baseForm: 'qualitative', partOfSpeech: 'adjective', turkishMeaning: 'nitel, niteliğe dayalı', pronunciation: '/ˈkwɒl.ɪ.tə.tɪv/', example: 'Qualitative interviews revealed nuanced user needs.', synonyms: ['descriptive', 'interpretive'] },
  { word: 'quantitative', baseForm: 'quantitative', partOfSpeech: 'adjective', turkishMeaning: 'nicel, sayısal', pronunciation: '/ˈkwɒn.tɪ.tə.tɪv/', example: 'Quantitative metrics showed a 40% latency reduction.', synonyms: ['numerical', 'statistical'] },
  { word: 'longitudinal', baseForm: 'longitudinal', partOfSpeech: 'adjective', turkishMeaning: 'boylamsal, uzun süreli', pronunciation: '/ˌlɒn.dʒɪˈtjuː.dɪ.nəl/', example: 'A longitudinal study tracked cohorts for five years.', synonyms: ['prospective', 'extended'] },
  { word: 'framework', baseForm: 'framework', partOfSpeech: 'noun', turkishMeaning: 'çerçeve, kuramsal yapı', pronunciation: '/ˈfreɪm.wɜːk/', example: 'We propose a modular architectural framework.', synonyms: ['structure', 'model'] },
  { word: 'paradigm', baseForm: 'paradigm', partOfSpeech: 'noun', turkishMeaning: 'paradigma, değerler dizisi, model', pronunciation: '/ˈpær.ə.daɪm/', example: 'Local-first software represents a privacy paradigm shift.', synonyms: ['model', 'archetype'] },
  { word: 'implication', baseForm: 'implication', partOfSpeech: 'noun', turkishMeaning: 'çıkarım, sonuç, etki', pronunciation: '/ˌɪm.plɪˈkeɪ.ʃən/', example: 'The findings carry practical implications for educators.', synonyms: ['consequence', 'ramification'] },
  { word: 'limitation', baseForm: 'limitation', partOfSpeech: 'noun', turkishMeaning: 'sınırlılık, kısıt', pronunciation: '/ˌlɪm.ɪˈteɪ.ʃən/', example: 'A key limitation is the small regional sample size.', synonyms: ['constraint', 'drawback'] },
  { word: 'evaluate', baseForm: 'evaluate', partOfSpeech: 'verb', turkishMeaning: 'değerlendirmek, ölçmek', pronunciation: '/ɪˈvæl.ju.eɪt/', example: 'Benchmarks evaluate throughput across document sizes.', synonyms: ['assess', 'appraise'] },
  { word: 'demonstrate', baseForm: 'demonstrate', partOfSpeech: 'verb', turkishMeaning: 'göstermek, kanıtlamak', pronunciation: '/ˈdem.ən.streɪt/', example: 'Results demonstrate consistent performance improvements.', synonyms: ['illustrate', 'prove'] },
  { word: 'coherent', baseForm: 'coherent', partOfSpeech: 'adjective', turkishMeaning: 'tutarlı, bütünlüklü', pronunciation: '/kəʊˈhɪə.rənt/', example: 'The paper offers a coherent theoretical argument.', synonyms: ['consistent', 'logical'] },
  { word: 'comprehensive', baseForm: 'comprehensive', partOfSpeech: 'adjective', turkishMeaning: 'kapsamlı, etraflı', pronunciation: '/ˌkɒm.prɪˈhen.sɪv/', example: 'A comprehensive audit verified all security controls.', synonyms: ['thorough', 'exhaustive'] },
  { word: 'robust', baseForm: 'robust', partOfSpeech: 'adjective', turkishMeaning: 'sağlam, dayanıklı, güçlü', pronunciation: '/rəʊˈbʌst/', example: 'The parser remains robust against malformed files.', synonyms: ['resilient', 'sturdy'] },
  { word: 'privacy', baseForm: 'privacy', partOfSpeech: 'noun', turkishMeaning: 'gizlilik, mahremiyet', pronunciation: '/ˈprɪv.ə.si/', example: 'Offline processing guarantees document privacy.', synonyms: ['confidentiality', 'seclusion'] },
  { word: 'integrity', baseForm: 'integrity', partOfSpeech: 'noun', turkishMeaning: 'bütünlük, doğruluk', pronunciation: '/ɪnˈteɡ.rə.ti/', example: 'Atomic saves protect file integrity.', synonyms: ['wholeness', 'soundness'] },
  { word: 'verify', baseForm: 'verify', partOfSpeech: 'verb', turkishMeaning: 'doğrulamak, teyit etmek', pronunciation: '/ˈver.ɪ.faɪ/', example: 'Users should verify extracted bibliographic metadata.', synonyms: ['confirm', 'validate'] },
  { word: 'criterion', baseForm: 'criterion', partOfSpeech: 'noun', turkishMeaning: 'ölçüt, kriter', pronunciation: '/kraɪˈtɪə.ri.ən/', example: 'Each phase defines measurable acceptance criteria.', synonyms: ['standard', 'benchmark'] },
  { word: 'phenomenon', baseForm: 'phenomenon', partOfSpeech: 'noun', turkishMeaning: 'olgu, fenomen', pronunciation: '/fəˈnɒm.ɪ.nən/', example: 'The researchers examined this linguistic phenomenon.', synonyms: ['occurrence', 'event'] },
  { word: 'inference', baseForm: 'inference', partOfSpeech: 'noun', turkishMeaning: 'çıkarım, sonuç çıkarma', pronunciation: '/ˈɪn.fər.əns/', example: 'Causal inference requires careful experimental control.', synonyms: ['deduction', 'conclusion'] },
  { word: 'threshold', baseForm: 'threshold', partOfSpeech: 'noun', turkishMeaning: 'eşik, sınır değer', pronunciation: '/ˈθreʃ.həʊld/', example: 'Entries exceeding the compression threshold are rejected.', synonyms: ['limit', 'boundary'] },
  { word: 'mitigate', baseForm: 'mitigate', partOfSpeech: 'verb', turkishMeaning: 'azaltmak, hafifletmek, önlemek', pronunciation: '/ˈmɪt.ɪ.ɡeɪt/', example: 'Sanitization mitigates cross-site scripting risks.', synonyms: ['alleviate', 'reduce'] },
  { word: 'architecture', baseForm: 'architecture', partOfSpeech: 'noun', turkishMeaning: 'mimari, sistem yapısı', pronunciation: '/ˈɑː.kɪ.tek.tʃər/', example: 'Modular architecture simplifies cross-platform porting.', synonyms: ['design', 'structure'] },
  { word: 'interoperability', baseForm: 'interoperability', partOfSpeech: 'noun', turkishMeaning: 'birlikte çalışabilirlik', pronunciation: '/ˌɪn.tərˌɒp.ər.əˈbɪl.ə.ti/', example: 'CSL-JSON ensures interoperability with Zotero.', synonyms: ['compatibility', 'portability'] },
  { word: 'annotation', baseForm: 'annotation', partOfSpeech: 'noun', turkishMeaning: 'açıklama, ek not, işaretleme', pronunciation: '/ˌæn.əˈteɪ.ʃən/', example: 'Annotations can be filtered by color and exported.', synonyms: ['note', 'commentary'] },
  { word: 'excerpt', baseForm: 'excerpt', partOfSpeech: 'noun / verb', turkishMeaning: 'alıntı, pasaj, kesit', pronunciation: '/ˈek.sɜːpt/', example: 'Each excerpt links back to its exact PDF page.', synonyms: ['passage', 'extract'] },
  { word: 'manuscript', baseForm: 'manuscript', partOfSpeech: 'noun', turkishMeaning: 'taslak metin, el yazması, makale taslağı', pronunciation: '/ˈmæn.jə.skrɪpt/', example: 'Export your manuscript directly to editable DOCX.', synonyms: ['draft', 'document'] },
  { word: 'hypothesis', baseForm: 'hypothesis', partOfSpeech: 'noun', turkishMeaning: 'varsayım, hipotez', pronunciation: '/haɪˈpɒθ.ə.sɪs/', example: 'Test the hypothesis against empirical data.', synonyms: ['theory', 'premise'] },
  { word: 'redaction', baseForm: 'redaction', partOfSpeech: 'noun', turkishMeaning: 'kalıcı sansürleme, karartma', pronunciation: '/rɪˈdæk.ʃən/', example: 'True redaction removes underlying content stream bytes.', synonyms: ['sanitization', 'censorship'] },
  { word: 'research', baseForm: 'research', partOfSpeech: 'noun / verb', turkishMeaning: 'araştırma; araştırmak', pronunciation: '/rɪˈsɜːtʃ/', example: 'Academic research requires rigorous source tracking.', synonyms: ['investigation', 'study'] },
  { word: 'analysis', baseForm: 'analysis', partOfSpeech: 'noun', turkishMeaning: 'analiz, çözümleme', pronunciation: '/əˈnæl.ə.sɪs/', example: 'Statistical analysis confirmed the trend.', synonyms: ['examination', 'evaluation'] },
  { word: 'conclusion', baseForm: 'conclusion', partOfSpeech: 'noun', turkishMeaning: 'sonuç, yargı', pronunciation: '/kənˈkluː.ʒən/', example: 'The conclusion outlines directions for future work.', synonyms: ['outcome', 'verdict'] },
  { word: 'evidence', baseForm: 'evidence', partOfSpeech: 'noun', turkishMeaning: 'kanıt, delil, bulgu', pronunciation: '/ˈev.ɪ.dəns/', example: 'Cite primary evidence to support every claim.', synonyms: ['proof', 'data'] },
  { word: 'context', baseForm: 'context', partOfSpeech: 'noun', turkishMeaning: 'bağlam, çevre', pronunciation: '/ˈkɒn.tekst/', example: 'Keep the surrounding context when quoting a passage.', synonyms: ['setting', 'background'] },
  { word: 'sustainable', baseForm: 'sustainable', partOfSpeech: 'adjective', turkishMeaning: 'sürdürülebilir', pronunciation: '/səˈsteɪ.nə.bəl/', example: 'Open standards enable sustainable long-term software.', synonyms: ['viable', 'maintainable'] },
  { word: 'accessibility', baseForm: 'accessibility', partOfSpeech: 'noun', turkishMeaning: 'erişilebilirlik', pronunciation: '/əkˌses.əˈbɪl.ə.ti/', example: 'Keyboard navigation is core to WCAG accessibility.', synonyms: ['usability', 'inclusivity'] },
  { word: 'performance', baseForm: 'performance', partOfSpeech: 'noun', turkishMeaning: 'performans, başarım', pronunciation: '/pəˈfɔː.məns/', example: 'Page virtualization sustains performance on 1,000-page PDFs.', synonyms: ['efficiency', 'speed'] },
];

const GLOSSARY_INDEX = new Map<string, GlossaryEntry>();
for (const entry of OFFLINE_ACADEMIC_GLOSSARY) {
  GLOSSARY_INDEX.set(entry.word.toLowerCase(), entry);
}

function deriveBaseCandidate(token: string): string[] {
  const lower = token.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
  if (!lower) return [];
  const candidates = [lower];
  if (lower.endsWith('ies') && lower.length > 4) candidates.push(`${lower.slice(0, -3)}y`);
  if (lower.endsWith('es') && lower.length > 3) candidates.push(lower.slice(0, -2));
  if (lower.endsWith('s') && lower.length > 3) candidates.push(lower.slice(0, -1));
  if (lower.endsWith('ed') && lower.length > 4) {
    candidates.push(lower.slice(0, -2), lower.slice(0, -1));
  }
  if (lower.endsWith('ing') && lower.length > 5) {
    candidates.push(lower.slice(0, -3), `${lower.slice(0, -3)}e`);
  }
  if (lower === 'criteria') candidates.push('criterion');
  if (lower === 'phenomena') candidates.push('phenomenon');
  if (lower === 'analyses') candidates.push('analysis');
  if (lower === 'hypotheses') candidates.push('hypothesis');
  return candidates;
}

export function lookupOfflineWord(rawWord: string): GlossaryEntry | null {
  const firstWord = rawWord.trim().split(/\s+/)[0] ?? '';
  for (const candidate of deriveBaseCandidate(firstWord)) {
    const hit = GLOSSARY_INDEX.get(candidate);
    if (hit) return hit;
  }
  return null;
}

/**
 * Exports vocabulary flashcards as Anki-compatible Tab-Separated Values (TSV).
 * Fields: Front (Word + Pronunciation) \t Back (Turkish Meaning + Example + Synonyms) \t Tags
 */
export function exportVocabularyToAnkiTsv(cards: VocabularyCardRecord[]): string {
  return cards
    .map((c) => {
      const front = c.pronunciation ? `${c.word} ${c.pronunciation}` : c.word;
      const backParts = [
        `${c.turkishMeaning} (${c.partOfSpeech})`,
        c.example ? `Ex: ${c.example}` : '',
        c.synonyms.length ? `Syn: ${c.synonyms.join(', ')}` : '',
      ].filter(Boolean);
      const tag = (c.category || 'ant_pdf_studio').replace(/\s+/g, '_');
      return `${escapeTsv(front)}\t${escapeTsv(backParts.join(' | '))}\t${escapeTsv(tag)}`;
    })
    .join('\n');
}

function escapeTsv(v: string): string {
  return v.replace(/[\t\r\n]+/g, ' ').trim();
}

export function exportVocabularyToCsv(cards: VocabularyCardRecord[]): string {
  const header = 'Word,BaseForm,PartOfSpeech,TurkishMeaning,Pronunciation,Example,Synonyms,Category,Source,Page';
  const rows = cards.map((c) =>
    [
      c.word,
      c.baseForm,
      c.partOfSpeech,
      c.turkishMeaning,
      c.pronunciation ?? '',
      c.example ?? '',
      c.synonyms.join('; '),
      c.category,
      c.sourceDocName ?? '',
      c.sourcePage ? String(c.sourcePage) : '',
    ]
      .map(escapeCsv)
      .join(','),
  );
  return `\uFEFF${header}\n${rows.join('\n')}`;
}

function escapeCsv(v: string): string {
  if (/[",\n\r]/.test(v)) {
    return `"${v.replace(/"/g, '""')}"`;
  }
  return v;
}
