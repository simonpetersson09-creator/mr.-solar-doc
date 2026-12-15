import type { SupportedLanguage } from "./languages";

/** Supplemental copy for the PDF report: front-page conclusion and checklist groups. */
export interface ReportExtrasCopy {
  /** Contains {{kwp}}, {{amount}} and {{years}}. */
  conclusion: string;
  groupRoof: string;
  groupElectrical: string;
  groupQuote: string;
}

const c = (
  conclusion: string,
  groupRoof: string,
  groupElectrical: string,
  groupQuote: string,
): ReportExtrasCopy => ({ conclusion, groupRoof, groupElectrical, groupQuote });

export const reportExtrasTranslations: Record<SupportedLanguage, ReportExtrasCopy> = {
  sv: c("En anläggning på {{kwp}} kan motiveras upp till cirka {{amount}} med {{years}} års återbetalningstid.", "Taket", "Elen", "Offerten"),
  en: c("A {{kwp}} system can be justified up to about {{amount}} with a payback time of {{years}} years.", "The roof", "The electrical system", "The quote"),
  es: c("Una instalación de {{kwp}} puede justificarse hasta unos {{amount}} con un plazo de amortización de {{years}} años.", "El tejado", "La instalación eléctrica", "El presupuesto"),
  de: c("Eine Anlage mit {{kwp}} lässt sich bei {{years}} Jahren Amortisationszeit bis etwa {{amount}} rechtfertigen.", "Das Dach", "Die Elektrik", "Das Angebot"),
  fr: c("Une installation de {{kwp}} peut se justifier jusqu’à environ {{amount}} avec un temps de retour de {{years}} ans.", "Le toit", "L’installation électrique", "Le devis"),
  pt: c("Uma instalação de {{kwp}} pode justificar-se até cerca de {{amount}} com um prazo de retorno de {{years}} anos.", "O telhado", "A instalação elétrica", "O orçamento"),
  it: c("Un impianto da {{kwp}} può essere giustificato fino a circa {{amount}} con un tempo di rientro di {{years}} anni.", "Il tetto", "L’impianto elettrico", "Il preventivo"),
  nl: c("Een installatie van {{kwp}} is te rechtvaardigen tot ongeveer {{amount}} bij een terugverdientijd van {{years}} jaar.", "Het dak", "De elektrische installatie", "De offerte"),
  pl: c("Instalację o mocy {{kwp}} można uzasadnić do kwoty około {{amount}} przy okresie zwrotu {{years}} lat.", "Dach", "Instalacja elektryczna", "Oferta"),
  no: c("Et anlegg på {{kwp}} kan forsvares opp til omtrent {{amount}} med {{years}} års tilbakebetalingstid.", "Taket", "Det elektriske anlegget", "Tilbudet"),
  da: c("Et anlæg på {{kwp}} kan begrundes op til cirka {{amount}} med {{years}} års tilbagebetalingstid.", "Taget", "Elinstallationen", "Tilbuddet"),
  fi: c("{{kwp}} järjestelmä on perusteltavissa noin {{amount}} asti {{years}} vuoden takaisinmaksuajalla.", "Katto", "Sähköjärjestelmä", "Tarjous"),
  cs: c("Systém o výkonu {{kwp}} lze při návratnosti {{years}} let obhájit přibližně do {{amount}}.", "Střecha", "Elektroinstalace", "Nabídka"),
  ro: c("Un sistem de {{kwp}} poate fi justificat până la aproximativ {{amount}} cu o perioadă de recuperare de {{years}} ani.", "Acoperișul", "Instalația electrică", "Oferta"),
  el: c("Ένα σύστημα {{kwp}} δικαιολογείται έως περίπου {{amount}} με χρόνο απόσβεσης {{years}} έτη.", "Η στέγη", "Η ηλεκτρική εγκατάσταση", "Η προσφορά"),
  hu: c("Egy {{kwp}} teljesítményű rendszer {{years}} éves megtérülési idővel körülbelül {{amount}} összegig indokolható.", "A tető", "A villamos rendszer", "Az ajánlat"),
  sk: c("Systém s výkonom {{kwp}} možno pri návratnosti {{years}} rokov obhájiť približne do {{amount}}.", "Strecha", "Elektroinštalácia", "Ponuka"),
  sl: c("Sistem z močjo {{kwp}} je pri vračilni dobi {{years}} let upravičen do približno {{amount}}.", "Streha", "Električna napeljava", "Ponudba"),
  hr: c("Sustav snage {{kwp}} može se opravdati do približno {{amount}} uz rok povrata od {{years}} godina.", "Krov", "Električna instalacija", "Ponuda"),
  sr: c("Систем снаге {{kwp}} може се оправдати до приближно {{amount}} уз рок повраћаја од {{years}} година.", "Кров", "Електрична инсталација", "Понуда"),
  bg: c("Система с мощност {{kwp}} може да се оправдае до около {{amount}} при срок на изплащане {{years}} години.", "Покривът", "Електрическата инсталация", "Офертата"),
  uk: c("Систему потужністю {{kwp}} можна обґрунтувати до приблизно {{amount}} за терміну окупності {{years}} років.", "Дах", "Електрична система", "Пропозиція"),
  tr: c("{{kwp}} gücündeki bir sistem, {{years}} yıllık geri ödeme süresiyle yaklaşık {{amount}} tutarına kadar gerekçelendirilebilir.", "Çatı", "Elektrik tesisatı", "Teklif"),
  hi: c("{{kwp}} की प्रणाली {{years}} वर्ष की वापसी अवधि के साथ लगभग {{amount}} तक उचित ठहराई जा सकती है।", "छत", "विद्युत प्रणाली", "कोटेशन"),
  id: c("Sistem {{kwp}} dapat dibenarkan hingga sekitar {{amount}} dengan masa balik modal {{years}} tahun.", "Atap", "Instalasi listrik", "Penawaran"),
  he: c("מערכת של {{kwp}} מוצדקת עד כ-{{amount}} עם תקופת החזר של {{years}} שנים.", "הגג", "מערכת החשמל", "הצעת המחיר"),
  lt: c("{{kwp}} galios sistemą galima pagrįsti iki maždaug {{amount}}, kai atsipirkimo laikas yra {{years}} m.", "Stogas", "Elektros instaliacija", "Pasiūlymas"),
  et: c("{{kwp}} süsteem on põhjendatud kuni umbes {{amount}} ulatuses {{years}}-aastase tasuvusajaga.", "Katus", "Elektrisüsteem", "Pakkumine"),
  lv: c("{{kwp}} sistēmu var pamatot līdz aptuveni {{amount}} ar {{years}} gadu atmaksāšanās laiku.", "Jumts", "Elektroinstalācija", "Piedāvājums"),
};
