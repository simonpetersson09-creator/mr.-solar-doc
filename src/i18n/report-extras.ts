import type { SupportedLanguage } from "./languages";

/** Supplemental copy for the PDF report: front-page conclusion and checklist groups. */
export interface ReportExtrasCopy {
  /** Contains {{kwp}}, {{amount}} and {{years}}. */
  conclusion: string;
  groupRoof: string;
  groupElectrical: string;
  groupQuote: string;
  /** Section titles in the report body. */
  sectionSystem: string;
  sectionRoofGrid: string;
  sectionSolarValue: string;
  sectionAssumptions: string;
}

const c = (
  conclusion: string,
  groupRoof: string,
  groupElectrical: string,
  groupQuote: string,
  sectionSystem: string,
  sectionRoofGrid: string,
  sectionSolarValue: string,
  sectionAssumptions: string,
): ReportExtrasCopy => ({
  conclusion,
  groupRoof,
  groupElectrical,
  groupQuote,
  sectionSystem,
  sectionRoofGrid,
  sectionSolarValue,
  sectionAssumptions,
});

export const reportExtrasTranslations: Record<SupportedLanguage, ReportExtrasCopy> = {
  sv: c("En anläggning på {{kwp}} kan motiveras upp till cirka {{amount}} med {{years}} års återbetalningstid.", "Taket", "Elen", "Offerten", "Anläggningen", "Tak och elanslutning", "Vad solelen är värd", "Det här har vi räknat med"),
  en: c("A {{kwp}} system can be justified up to about {{amount}} with a payback time of {{years}} years.", "The roof", "The electrical system", "The quote", "The system", "Roof and grid connection", "What the solar electricity is worth", "What we have assumed"),
  es: c("Una instalación de {{kwp}} puede justificarse hasta unos {{amount}} con un plazo de amortización de {{years}} años.", "El tejado", "La instalación eléctrica", "El presupuesto", "La instalación", "Tejado y conexión eléctrica", "Cuánto vale la electricidad solar", "Lo que hemos supuesto"),
  de: c("Eine Anlage mit {{kwp}} lässt sich bei {{years}} Jahren Amortisationszeit bis etwa {{amount}} rechtfertigen.", "Das Dach", "Die Elektrik", "Das Angebot", "Die Anlage", "Dach und Netzanschluss", "Was der Solarstrom wert ist", "Davon sind wir ausgegangen"),
  fr: c("Une installation de {{kwp}} peut se justifier jusqu’à environ {{amount}} avec un temps de retour de {{years}} ans.", "Le toit", "L’installation électrique", "Le devis", "L’installation", "Toit et raccordement électrique", "Ce que vaut l’électricité solaire", "Ce que nous avons pris en compte"),
  pt: c("Uma instalação de {{kwp}} pode justificar-se até cerca de {{amount}} com um prazo de retorno de {{years}} anos.", "O telhado", "A instalação elétrica", "O orçamento", "A instalação", "Telhado e ligação elétrica", "Quanto vale a eletricidade solar", "O que considerámos"),
  it: c("Un impianto da {{kwp}} può essere giustificato fino a circa {{amount}} con un tempo di rientro di {{years}} anni.", "Il tetto", "L’impianto elettrico", "Il preventivo", "L’impianto", "Tetto e allacciamento elettrico", "Quanto vale l’elettricità solare", "Cosa abbiamo considerato"),
  nl: c("Een installatie van {{kwp}} is te rechtvaardigen tot ongeveer {{amount}} bij een terugverdientijd van {{years}} jaar.", "Het dak", "De elektrische installatie", "De offerte", "De installatie", "Dak en netaansluiting", "Wat de zonnestroom waard is", "Hiermee hebben we gerekend"),
  pl: c("Instalację o mocy {{kwp}} można uzasadnić do kwoty około {{amount}} przy okresie zwrotu {{years}} lat.", "Dach", "Instalacja elektryczna", "Oferta", "Instalacja", "Dach i przyłącze elektryczne", "Ile jest warta energia słoneczna", "Co przyjęliśmy w obliczeniach"),
  no: c("Et anlegg på {{kwp}} kan forsvares opp til omtrent {{amount}} med {{years}} års tilbakebetalingstid.", "Taket", "Det elektriske anlegget", "Tilbudet", "Anlegget", "Tak og strømtilkobling", "Hva solstrømmen er verdt", "Dette har vi regnet med"),
  da: c("Et anlæg på {{kwp}} kan begrundes op til cirka {{amount}} med {{years}} års tilbagebetalingstid.", "Taget", "Elinstallationen", "Tilbuddet", "Anlægget", "Tag og eltilslutning", "Hvad solstrømmen er værd", "Det har vi regnet med"),
  fi: c("{{kwp}} järjestelmä on perusteltavissa noin {{amount}} asti {{years}} vuoden takaisinmaksuajalla.", "Katto", "Sähköjärjestelmä", "Tarjous", "Järjestelmä", "Katto ja sähköliittymä", "Aurinkosähkön arvo", "Näillä oletuksilla laskimme"),
  cs: c("Systém o výkonu {{kwp}} lze při návratnosti {{years}} let obhájit přibližně do {{amount}}.", "Střecha", "Elektroinstalace", "Nabídka", "Systém", "Střecha a elektrická přípojka", "Jakou hodnotu má solární elektřina", "S čím jsme počítali"),
  ro: c("Un sistem de {{kwp}} poate fi justificat până la aproximativ {{amount}} cu o perioadă de recuperare de {{years}} ani.", "Acoperișul", "Instalația electrică", "Oferta", "Sistemul", "Acoperișul și racordul electric", "Cât valorează electricitatea solară", "Ce am luat în calcul"),
  el: c("Ένα σύστημα {{kwp}} δικαιολογείται έως περίπου {{amount}} με χρόνο απόσβεσης {{years}} έτη.", "Η στέγη", "Η ηλεκτρική εγκατάσταση", "Η προσφορά", "Το σύστημα", "Στέγη και ηλεκτρική σύνδεση", "Πόσο αξίζει η ηλιακή ενέργεια", "Τι λάβαμε υπόψη"),
  hu: c("Egy {{kwp}} teljesítményű rendszer {{years}} éves megtérülési idővel körülbelül {{amount}} összegig indokolható.", "A tető", "A villamos rendszer", "Az ajánlat", "A rendszer", "Tető és villamos csatlakozás", "Mennyit ér a napenergia", "Ezzel számoltunk"),
  sk: c("Systém s výkonom {{kwp}} možno pri návratnosti {{years}} rokov obhájiť približne do {{amount}}.", "Strecha", "Elektroinštalácia", "Ponuka", "Systém", "Strecha a elektrická prípojka", "Akú hodnotu má solárna elektrina", "S čím sme počítali"),
  sl: c("Sistem z močjo {{kwp}} je pri vračilni dobi {{years}} let upravičen do približno {{amount}}.", "Streha", "Električna napeljava", "Ponudba", "Sistem", "Streha in električni priključek", "Koliko je vredna sončna elektrika", "Kaj smo upoštevali"),
  hr: c("Sustav snage {{kwp}} može se opravdati do približno {{amount}} uz rok povrata od {{years}} godina.", "Krov", "Električna instalacija", "Ponuda", "Sustav", "Krov i električni priključak", "Koliko vrijedi solarna struja", "Što smo uzeli u obzir"),
  sr: c("Систем снаге {{kwp}} може се оправдати до приближно {{amount}} уз рок повраћаја од {{years}} година.", "Кров", "Електрична инсталација", "Понуда", "Систем", "Кров и електрични прикључак", "Колико вреди соларна струја", "Шта смо узели у обзир"),
  bg: c("Система с мощност {{kwp}} може да се оправдае до около {{amount}} при срок на изплащане {{years}} години.", "Покривът", "Електрическата инсталация", "Офертата", "Системата", "Покрив и електрическо присъединяване", "Колко струва слънчевата електроенергия", "Какво сме приели в изчисленията"),
  uk: c("Систему потужністю {{kwp}} можна обґрунтувати до приблизно {{amount}} за терміну окупності {{years}} років.", "Дах", "Електрична система", "Пропозиція", "Система", "Дах і електричне підключення", "Скільки коштує сонячна електроенергія", "Що ми врахували"),
  tr: c("{{kwp}} gücündeki bir sistem, {{years}} yıllık geri ödeme süresiyle yaklaşık {{amount}} tutarına kadar gerekçelendirilebilir.", "Çatı", "Elektrik tesisatı", "Teklif", "Sistem", "Çatı ve elektrik bağlantısı", "Güneş elektriğinin değeri", "Hesaba kattıklarımız"),
  hi: c("{{kwp}} की प्रणाली {{years}} वर्ष की वापसी अवधि के साथ लगभग {{amount}} तक उचित ठहराई जा सकती है।", "छत", "विद्युत प्रणाली", "कोटेशन", "प्रणाली", "छत और बिजली कनेक्शन", "सौर बिजली का मूल्य", "हमने क्या माना है"),
  id: c("Sistem {{kwp}} dapat dibenarkan hingga sekitar {{amount}} dengan masa balik modal {{years}} tahun.", "Atap", "Instalasi listrik", "Penawaran", "Sistem", "Atap dan sambungan listrik", "Nilai listrik surya", "Asumsi yang kami gunakan"),
  he: c("מערכת של {{kwp}} מוצדקת עד כ-{{amount}} עם תקופת החזר של {{years}} שנים.", "הגג", "מערכת החשמל", "הצעת המחיר", "המערכת", "הגג וחיבור החשמל", "כמה שווה החשמל הסולארי", "מה הנחנו בחישוב"),
  lt: c("{{kwp}} galios sistemą galima pagrįsti iki maždaug {{amount}}, kai atsipirkimo laikas yra {{years}} m.", "Stogas", "Elektros instaliacija", "Pasiūlymas", "Sistema", "Stogas ir elektros prijungimas", "Kiek verta saulės elektra", "Ką įvertinome skaičiuodami"),
  et: c("{{kwp}} süsteem on põhjendatud kuni umbes {{amount}} ulatuses {{years}}-aastase tasuvusajaga.", "Katus", "Elektrisüsteem", "Pakkumine", "Süsteem", "Katus ja elektriühendus", "Kui palju päikeseelekter väärt on", "Millega oleme arvestanud"),
  lv: c("{{kwp}} sistēmu var pamatot līdz aptuveni {{amount}} ar {{years}} gadu atmaksāšanās laiku.", "Jumts", "Elektroinstalācija", "Piedāvājums", "Sistēma", "Jumts un elektrības pieslēgums", "Cik vērta ir saules elektrība", "Ko esam ņēmuši vērā"),
};
