import { normalizeTurkishForSearch } from "../../core/turkishLocale";
import type { AppLocale } from "../../lib/ipc/schemas";

export type PhraseCategory =
  | "purpose"
  | "literature"
  | "hypothesis"
  | "methodology"
  | "results"
  | "discussion"
  | "limitations"
  | "conclusion"
  | "transitions";

export interface AcademicPhraseItem {
  id: string;
  language: AppLocale;
  category: PhraseCategory;
  template: string;
  usageHint: string;
}

/**
 * 100% original, MIT-licensed bilingual (tr-TR & en-US) academic phrasebank
 * authored specifically for Ant Academic Studio (zero copied copyrighted corpora).
 */
export const LOCAL_ACADEMIC_PHRASEBANK: readonly AcademicPhraseItem[] = [
  // 1. Purpose / Amaç bildirme
  {
    id: "tr-purp-1",
    language: "tr-TR",
    category: "purpose",
    template:
      "Bu araştırmanın temel amacı, [değişken A] ile [değişken B] arasındaki ilişkiyi [örneklem] bağlamında incelemektir.",
    usageHint: "Giriş bölümünde temel araştırma amacını nesnel biçimde tanımlar.",
  },
  {
    id: "tr-purp-2",
    language: "tr-TR",
    category: "purpose",
    template:
      "Mevcut çalışma, alanyazındaki [boşluk] eksikliğini gidermek amacıyla [yöntem] yaklaşımını değerlendirmektedir.",
    usageHint: "Araştırmanın özgün katkısını ve gerekçesini belirtir.",
  },
  {
    id: "tr-purp-3",
    language: "tr-TR",
    category: "purpose",
    template:
      "Bu inceleme kapsamında [kavram] olgusunun [koşullar] altındaki belirleyicileri analiz edilmiştir.",
    usageHint: "Kapsam ve analitik odak çerçevesi çizer.",
  },
  {
    id: "en-purp-1",
    language: "en-US",
    category: "purpose",
    template:
      "The primary objective of this study is to examine the association between [Variable A] and [Variable B] within [context].",
    usageHint: "States the main empirical aim concisely without implying unproven causality.",
  },
  {
    id: "en-purp-2",
    language: "en-US",
    category: "purpose",
    template:
      "To address this gap in the literature, the present paper evaluates [method/framework] across [sample].",
    usageHint: "Connects a documented literature gap to the study design.",
  },
  {
    id: "en-purp-3",
    language: "en-US",
    category: "purpose",
    template:
      "Specifically, this investigation focuses on whether [factor] accounts for variation in [outcome].",
    usageHint: "Narrows the paper's analytical scope cleanly.",
  },

  // 2. Literature / Literatür değerlendirme
  {
    id: "tr-lit-1",
    language: "tr-TR",
    category: "literature",
    template:
      "Önceki araştırmalar [konu] alanında tutarlı örüntüler raporlamakla birlikte, [alt boyut] üzerindeki bulgular hâlen sınırlıdır.",
    usageHint: "Mevcut birikimi özetleyip araştırma boşluğuna köprü kurar.",
  },
  {
    id: "tr-lit-2",
    language: "tr-TR",
    category: "literature",
    template:
      "[Yazar (Yıl)] tarafından yürütülen inceleme, [bulgu] yönünde kanıt sunarken yöntemsel kısıtlarına dikkat çekmektedir.",
    usageHint: "Tekil çalışmayı eleştirel ve dengeli biçimde sentezler.",
  },
  {
    id: "tr-lit-3",
    language: "tr-TR",
    category: "literature",
    template:
      "Alanyazında farklı kuramsal çerçeveler [olgu] kavramını benzer mekanizmalar üzerinden açıklamaktadır.",
    usageHint: "Birden fazla kaynağı tematik olarak gruplar.",
  },
  {
    id: "en-lit-1",
    language: "en-US",
    category: "literature",
    template:
      "While prior empirical work has documented [pattern], relatively few studies have examined [specific dimension].",
    usageHint: "Synthesizes prior consensus while highlighting an under-researched angle.",
  },
  {
    id: "en-lit-2",
    language: "en-US",
    category: "literature",
    template:
      "Findings from [Author (Year)] provide evidence for [claim], although generalizability across [context] remains contested.",
    usageHint: "Balances citation summary with scholarly critique.",
  },
  {
    id: "en-lit-3",
    language: "en-US",
    category: "literature",
    template:
      "Taken together, these strands of scholarship indicate an unresolved tension regarding [issue].",
    usageHint: "Closes a literature subsection before introducing hypotheses.",
  },

  // 3. Hypothesis / Hipotez geliştirme
  {
    id: "tr-hyp-1",
    language: "tr-TR",
    category: "hypothesis",
    template:
      "Kuramsal çerçeve doğrultusunda, [değişken A] düzeyindeki artışın [değişken B] ile anlamlı biçimde ilişkili olacağı öngörülmüştür (H1).",
    usageHint: "Test edilebilir nicel hipotez formülasyonu sunar.",
  },
  {
    id: "tr-hyp-2",
    language: "tr-TR",
    category: "hypothesis",
    template:
      "Bu çalışma aşağıdaki temel araştırma sorusuna yanıt aramaktadır: [Araştırma sorusu]?",
    usageHint: "Nitel veya karma yöntem araştırma sorusu çerçevesi kurar.",
  },
  {
    id: "tr-hyp-3",
    language: "tr-TR",
    category: "hypothesis",
    template:
      "[Aracı değişken] unsurunun [değişken A] ile [değişken B] arasındaki ilişkide düzenleyici rol oynayacağı varsayılmıştır.",
    usageHint: "Aracılık veya düzenleyicilik modeli hipotezi için uygundur.",
  },
  {
    id: "en-hyp-1",
    language: "en-US",
    category: "hypothesis",
    template:
      "Building on this theoretical framework, we hypothesize that [Variable A] is positively associated with [Variable B] (H1).",
    usageHint: "Formulates a falsifiable directional hypothesis.",
  },
  {
    id: "en-hyp-2",
    language: "en-US",
    category: "hypothesis",
    template:
      "Accordingly, the study addresses the following research question: To what extent does [factor] relate to [outcome]?",
    usageHint: "Introduces a focused empirical research question.",
  },
  {
    id: "en-hyp-3",
    language: "en-US",
    category: "hypothesis",
    template:
      "We further expect that [moderator] will attenuate the strength of this association under [condition].",
    usageHint: "States a moderation expectation cleanly.",
  },

  // 4. Methodology / Yöntem açıklama
  {
    id: "tr-meth-1",
    language: "tr-TR",
    category: "methodology",
    template:
      "Araştırma, [desen] deseninde yürütülmüş olup örneklem büyüklüğü güç analiziyle n = [sayı] olarak belirlenmiştir.",
    usageHint: "Araştırma deseni ve örneklem gerekçesini özetler.",
  },
  {
    id: "tr-meth-2",
    language: "tr-TR",
    category: "methodology",
    template:
      "Veriler [ölçek adı] aracılığıyla toplanmış; mevcut örneklemde iç tutarlılık katsayısı Cronbach α = [değer] olarak hesaplanmıştır.",
    usageHint: "Ölçme aracı ve güvenirlik raporlaması için standart yapı.",
  },
  {
    id: "tr-meth-3",
    language: "tr-TR",
    category: "methodology",
    template:
      "Varsayım kontrollerinin ardından değişkenler arasındaki ilişkiler [istatistiksel test] yöntemiyle analiz edilmiştir.",
    usageHint: "Veri analizi stratejisini ve ön koşulları açıklar.",
  },
  {
    id: "en-meth-1",
    language: "en-US",
    category: "methodology",
    template:
      "This study employed a [design] design with an analytic sample of n = [number] participants recruited from [setting].",
    usageHint: "Summarizes study design, sample size, and recruitment setting.",
  },
  {
    id: "en-meth-2",
    language: "en-US",
    category: "methodology",
    template:
      "Internal consistency for the [instrument] was acceptable in the present sample (Cronbach's α = [value]).",
    usageHint: "Reports psychometric reliability clearly.",
  },
  {
    id: "en-meth-3",
    language: "en-US",
    category: "methodology",
    template:
      "Prior to hypothesis testing, distributional assumptions were verified and [statistical model] was estimated.",
    usageHint: "Documents statistical modeling steps rigorously.",
  },

  // 5. Results / Bulguları ifade etme
  {
    id: "tr-res-1",
    language: "tr-TR",
    category: "results",
    template:
      "Analiz bulguları, [değişken A] ile [değişken B] arasında istatistiksel olarak anlamlı bir ilişki bulunduğunu göstermiştir (r = [değer]; p < [değer]).",
    usageHint: "Korelasyon bulgusunu nedensellik iddiasına kaymadan raporlar.",
  },
  {
    id: "tr-res-2",
    language: "tr-TR",
    category: "results",
    template:
      "Çoklu regresyon modeli [bağımlı değişken] varyansının %[yüzde] oranındaki kısmını açıklamaktadır (R² = [değer]; p < [değer]).",
    usageHint: "Regresyon modeli açıklayıcılık gücünü sunar.",
  },
  {
    id: "tr-res-3",
    language: "tr-TR",
    category: "results",
    template:
      "Buna karşın, [grup A] ile [grup B] arasında istatistiksel olarak anlamlı bir farklılık saptanmamıştır (p = [değer]).",
    usageHint: "Anlamlı olmayan (null) bulguları dürüstçe raporlar.",
  },
  {
    id: "en-res-1",
    language: "en-US",
    category: "results",
    template:
      "Correlation analysis indicated a statistically significant association between [Variable A] and [Variable B] (r = [val], p < [val]).",
    usageHint: "Reports correlational results accurately without causal overclaim.",
  },
  {
    id: "en-res-2",
    language: "en-US",
    category: "results",
    template:
      "The regression model accounted for [pct]% of the variance in [outcome] (R² = [val], F([df1], [df2]) = [val], p < [val]).",
    usageHint: "Presents full APA 7 regression model statistics.",
  },
  {
    id: "en-res-3",
    language: "en-US",
    category: "results",
    template:
      "Contrary to expectation, no statistically significant difference was observed between [Group A] and [Group B] (p = [val]).",
    usageHint: "Reports non-significant findings transparently.",
  },

  // 6. Discussion / Tartışma
  {
    id: "tr-disc-1",
    language: "tr-TR",
    category: "discussion",
    template:
      "Elde edilen bu bulgu, [Yazar (Yıl)] tarafından raporlanan sonuçlarla tutarlılık göstermekte ve [kuram] çerçevesini desteklemektedir.",
    usageHint: "Bulguları mevcut alanyazınla ilişkilendirir.",
  },
  {
    id: "tr-disc-2",
    language: "tr-TR",
    category: "discussion",
    template:
      "Önceki çalışmalardan gözlenen bu ayrışma, örneklem bileşimi veya ölçüm bağlamındaki farklılıklarla açıklanabilir.",
    usageHint: "Çelişen sonuçlar için ölçülü bilimsel açıklama önerir.",
  },
  {
    id: "tr-disc-3",
    language: "tr-TR",
    category: "discussion",
    template:
      "Sonuçlar bütüncül olarak değerlendirildiğinde, [mekanizma] sürecinin uygulama açısından dikkate alınması gerektiği görülmektedir.",
    usageHint: "Bulguların kuramsal ve pratik yansımalarını özetler.",
  },
  {
    id: "en-disc-1",
    language: "en-US",
    category: "discussion",
    template:
      "These findings align with [Author (Year)] and lend further empirical support to [theoretical model].",
    usageHint: "Connects study outcomes to established scholarship.",
  },
  {
    id: "en-disc-2",
    language: "en-US",
    category: "discussion",
    template:
      "One plausible explanation for this divergence lies in differences in sampling frame and measurement granularity.",
    usageHint: "Offers measured interpretation of unexpected results.",
  },
  {
    id: "en-disc-3",
    language: "en-US",
    category: "discussion",
    template:
      "Taken together, the evidence suggests that [mechanism] warrants closer attention in both theory and practice.",
    usageHint: "Synthesizes discussion implications without overclaiming.",
  },

  // 7. Limitations / Sınırlılıklar
  {
    id: "tr-lim-1",
    language: "tr-TR",
    category: "limitations",
    template:
      "Bu araştırmanın kesitsel deseni nedeniyle değişkenler arasındaki ilişkiler nedensel çıkarım olarak yorumlanmamalıdır.",
    usageHint: "Kesitsel çalışmalarda nedensellik sınırını açıkça belirtir.",
  },
  {
    id: "tr-lim-2",
    language: "tr-TR",
    category: "limitations",
    template:
      "Örneklemin [kurum/bölge] ile sınırlı olması bulguların daha geniş evrenlere genellenebilirliğini kısıtlamaktadır.",
    usageHint: "Dış geçerlik ve genellenebilirlik sınırını raporlar.",
  },
  {
    id: "tr-lim-3",
    language: "tr-TR",
    category: "limitations",
    template:
      "Gelecek çalışmalarda boylamsal tasarımların ve çoklu veri kaynaklarının kullanılması bu kısıtları azaltacaktır.",
    usageHint: "Sınırlılığı gelecek araştırma önerisine bağlar.",
  },
  {
    id: "en-lim-1",
    language: "en-US",
    category: "limitations",
    template:
      "Because the study relies on a cross-sectional design, the observed associations should not be interpreted as causal effects.",
    usageHint: "States causal inference boundaries transparently.",
  },
  {
    id: "en-lim-2",
    language: "en-US",
    category: "limitations",
    template:
      "Generalizability is constrained by the single-institution sample; replication across diverse cohorts is warranted.",
    usageHint: "Documents external validity scope clearly.",
  },
  {
    id: "en-lim-3",
    language: "en-US",
    category: "limitations",
    template:
      "Future longitudinal or experimental studies could address this limitation by tracking temporal precedence directly.",
    usageHint: "Links limitations to concrete future research directions.",
  },

  // 8. Conclusion / Sonuç
  {
    id: "tr-conc-1",
    language: "tr-TR",
    category: "conclusion",
    template:
      "Sonuç olarak bu çalışma, [bağlam] içinde [temel bulgu] konusunda ampirik kanıt sunmaktadır.",
    usageHint: "Çalışmanın ana çıktısını ölçülü biçimde özetler.",
  },
  {
    id: "tr-conc-2",
    language: "tr-TR",
    category: "conclusion",
    template:
      "Bulgular, [hedef kitle] için kanıta dayalı [uygulama/politika] düzenlemelerinin geliştirilmesine katkı sağlayabilir.",
    usageHint: "Uygulama ve politika önerilerini ihtiyatlı dille sunar.",
  },
  {
    id: "tr-conc-3",
    language: "tr-TR",
    category: "conclusion",
    template:
      "İleri araştırmaların [alt konu] boyutunu farklı disiplinlerde sınaması alanyazındaki birikimi derinleştirecektir.",
    usageHint: "Kapanışta gelecek araştırmalar için somut yön gösterir.",
  },
  {
    id: "en-conc-1",
    language: "en-US",
    category: "conclusion",
    template:
      "In conclusion, this study contributes empirical evidence clarifying how [factor] relates to [outcome] in [context].",
    usageHint: "Summarizes the paper's central contribution cleanly.",
  },
  {
    id: "en-conc-2",
    language: "en-US",
    category: "conclusion",
    template:
      "These insights may inform evidence-based practices for [stakeholders] seeking to strengthen [goal].",
    usageHint: "Frames practical takeaways with appropriate scholarly caution.",
  },
  {
    id: "en-conc-3",
    language: "en-US",
    category: "conclusion",
    template:
      "Extending this line of inquiry across broader settings will further refine theoretical understanding of [topic].",
    usageHint: "Provides a balanced closing outlook.",
  },

  // 9. Transitions / Akademik geçiş ifadeleri
  {
    id: "tr-trans-1",
    language: "tr-TR",
    category: "transitions",
    template:
      "Bununla birlikte, [karşıt/ek boyut] değerlendirildiğinde farklı bir örüntü ortaya çıkmaktadır.",
    usageHint: "Karşıtlık veya sınırlayıcı koşul geçişi sağlar.",
  },
  {
    id: "tr-trans-2",
    language: "tr-TR",
    category: "transitions",
    template:
      "Bu bulgular ışığında, bir sonraki bölümde [alt başlık] ayrıntılı olarak incelenmektedir.",
    usageHint: "Bölümler veya paragraflar arasında yapısal akış kurar.",
  },
  {
    id: "tr-trans-3",
    language: "tr-TR",
    category: "transitions",
    template:
      "Öte yandan, yöntemsel farklılıklar göz önünde bulundurulduğunda sonuçların dikkatle yorumlanması gerekir.",
    usageHint: "Alternatif bakış açısına dengeli geçiş yapar.",
  },
  {
    id: "en-trans-1",
    language: "en-US",
    category: "transitions",
    template:
      "Nevertheless, a closer examination of [sub-dimension] reveals a more nuanced pattern.",
    usageHint: "Introduces contrast or nuance cleanly.",
  },
  {
    id: "en-trans-2",
    language: "en-US",
    category: "transitions",
    template: "Building on these observations, the following section details [topic].",
    usageHint: "Bridges consecutive manuscript sections smoothly.",
  },
  {
    id: "en-trans-3",
    language: "en-US",
    category: "transitions",
    template:
      "Conversely, when methodological differences are accounted for, the discrepancy narrows substantially.",
    usageHint: "Contrasts competing evidence objectively.",
  },
];

export function filterAcademicPhrases(params: {
  language: AppLocale;
  category: PhraseCategory | "all";
  query: string;
}): AcademicPhraseItem[] {
  const needle = normalizeTurkishForSearch(params.query);
  return LOCAL_ACADEMIC_PHRASEBANK.filter((item) => {
    if (item.language !== params.language) return false;
    if (params.category !== "all" && item.category !== params.category) return false;
    if (!needle) return true;
    const hay = normalizeTurkishForSearch(`${item.template} ${item.usageHint}`);
    return hay.includes(needle);
  });
}
