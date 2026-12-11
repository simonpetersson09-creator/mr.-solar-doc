import type { SupportedLanguage } from "./languages";

/** Flat keys merged into `report.fields`, so the screen and the PDF share them. */
type InverterChoiceCopy = {
  inverterChoice: string;
  inverterChoiceRatio: string;
  inverterChoiceLoss: string;
  inverterChoiceSmallest: string;
};

const c = (
  inverterChoice: string,
  inverterChoiceRatio: string,
  inverterChoiceLoss: string,
  inverterChoiceSmallest: string,
): InverterChoiceCopy => ({ inverterChoice, inverterChoiceRatio, inverterChoiceLoss, inverterChoiceSmallest });

export const inverterChoiceTranslations: Record<SupportedLanguage, InverterChoiceCopy> = {
  sv: c("Val av växelriktare", "{{kw}} kW skulle ge {{pct}} % överdimensionering (gräns 35 %).", "{{kw}} kW skulle kapa {{loss}} % av årsproduktionen (gräns 1 %).", "Minsta växelriktaren som passar."),
  en: c("Inverter choice", "{{kw}} kW would mean {{pct}} % oversizing (limit 35 %).", "{{kw}} kW would clip {{loss}} % of annual production (limit 1 %).", "Smallest inverter that fits."),
  de: c("Wahl des Wechselrichters", "{{kw}} kW ergäben {{pct}} % Überdimensionierung (Grenze 35 %).", "{{kw}} kW würden {{loss}} % der Jahresproduktion abregeln (Grenze 1 %).", "Kleinster passender Wechselrichter."),
  da: c("Valg af inverter", "{{kw}} kW ville give {{pct}} % overdimensionering (grænse 35 %).", "{{kw}} kW ville afskære {{loss}} % af årsproduktionen (grænse 1 %).", "Mindste inverter, der passer."),
  no: c("Valg av vekselretter", "{{kw}} kW ville gi {{pct}} % overdimensjonering (grense 35 %).", "{{kw}} kW ville kappe {{loss}} % av årsproduksjonen (grense 1 %).", "Minste vekselretter som passer."),
  fi: c("Invertterin valinta", "{{kw}} kW tarkoittaisi {{pct}} % ylimitoitusta (raja 35 %).", "{{kw}} kW leikkaisi {{loss}} % vuosituotannosta (raja 1 %).", "Pienin sopiva invertteri."),
  nl: c("Keuze omvormer", "{{kw}} kW zou {{pct}} % overdimensionering geven (grens 35 %).", "{{kw}} kW zou {{loss}} % van de jaarproductie afkappen (grens 1 %).", "Kleinste passende omvormer."),
  fr: c("Choix de l'onduleur", "{{kw}} kW donnerait {{pct}} % de surdimensionnement (limite 35 %).", "{{kw}} kW écrêterait {{loss}} % de la production annuelle (limite 1 %).", "Plus petit onduleur adapté."),
  es: c("Elección del inversor", "{{kw}} kW supondría un {{pct}} % de sobredimensionamiento (límite 35 %).", "{{kw}} kW recortaría el {{loss}} % de la producción anual (límite 1 %).", "El inversor más pequeño que encaja."),
  it: c("Scelta dell'inverter", "{{kw}} kW darebbe un sovradimensionamento del {{pct}} % (limite 35 %).", "{{kw}} kW taglierebbe il {{loss}} % della produzione annua (limite 1 %).", "L'inverter più piccolo adatto."),
  pt: c("Escolha do inversor", "{{kw}} kW daria {{pct}} % de sobredimensionamento (limite 35 %).", "{{kw}} kW cortaria {{loss}} % da produção anual (limite 1 %).", "O menor inversor adequado."),
  pl: c("Wybór falownika", "{{kw}} kW dałoby {{pct}} % przewymiarowania (limit 35 %).", "{{kw}} kW obcięłoby {{loss}} % rocznej produkcji (limit 1 %).", "Najmniejszy pasujący falownik."),
  cs: c("Volba střídače", "{{kw}} kW by znamenalo {{pct}} % předimenzování (limit 35 %).", "{{kw}} kW by ořezalo {{loss}} % roční výroby (limit 1 %).", "Nejmenší vhodný střídač."),
  sk: c("Voľba meniča", "{{kw}} kW by znamenalo {{pct}} % predimenzovania (limit 35 %).", "{{kw}} kW by orezalo {{loss}} % ročnej výroby (limit 1 %).", "Najmenší vhodný menič."),
  sl: c("Izbira razsmernika", "{{kw}} kW bi pomenilo {{pct}} % predimenzioniranja (meja 35 %).", "{{kw}} kW bi odrezalo {{loss}} % letne proizvodnje (meja 1 %).", "Najmanjši ustrezen razsmernik."),
  hr: c("Odabir izmjenjivača", "{{kw}} kW značilo bi {{pct}} % predimenzioniranja (granica 35 %).", "{{kw}} kW odrezalo bi {{loss}} % godišnje proizvodnje (granica 1 %).", "Najmanji odgovarajući izmjenjivač."),
  sr: c("Izbor invertora", "{{kw}} kW značilo bi {{pct}} % predimenzionisanja (granica 35 %).", "{{kw}} kW odseklo bi {{loss}} % godišnje proizvodnje (granica 1 %).", "Najmanji odgovarajući invertor."),
  hu: c("Inverter kiválasztása", "{{kw}} kW {{pct}} % túlméretezést jelentene (határ 35 %).", "{{kw}} kW az éves termelés {{loss}} %-át vágná le (határ 1 %).", "A legkisebb megfelelő inverter."),
  ro: c("Alegerea invertorului", "{{kw}} kW ar însemna o supradimensionare de {{pct}} % (limită 35 %).", "{{kw}} kW ar tăia {{loss}} % din producția anuală (limită 1 %).", "Cel mai mic invertor potrivit."),
  bg: c("Избор на инвертор", "{{kw}} kW биха дали {{pct}} % преоразмеряване (граница 35 %).", "{{kw}} kW биха отрязали {{loss}} % от годишното производство (граница 1 %).", "Най-малкият подходящ инвертор."),
  el: c("Επιλογή μετατροπέα", "{{kw}} kW θα έδιναν {{pct}} % υπερδιαστασιολόγηση (όριο 35 %).", "{{kw}} kW θα περιέκοπταν το {{loss}} % της ετήσιας παραγωγής (όριο 1 %).", "Ο μικρότερος κατάλληλος μετατροπέας."),
  et: c("Inverteri valik", "{{kw}} kW annaks {{pct}} % üledimensioneerimist (piir 35 %).", "{{kw}} kW kärbiks {{loss}} % aastatoodangust (piir 1 %).", "Väikseim sobiv inverter."),
  lv: c("Invertora izvēle", "{{kw}} kW nozīmētu {{pct}} % pārizmērošanu (robeža 35 %).", "{{kw}} kW nogrieztu {{loss}} % no gada ražošanas (robeža 1 %).", "Mazākais piemērotais invertors."),
  lt: c("Keitiklio pasirinkimas", "{{kw}} kW reikštų {{pct}} % perdimensionavimą (riba 35 %).", "{{kw}} kW nukirptų {{loss}} % metinės gamybos (riba 1 %).", "Mažiausias tinkamas keitiklis."),
  tr: c("İnverter seçimi", "{{kw}} kW, %{{pct}} aşırı boyutlandırma demek olurdu (sınır %35).", "{{kw}} kW, yıllık üretimin %{{loss}} kadarını kırpardı (sınır %1).", "Uygun en küçük inverter."),
  uk: c("Вибір інвертора", "{{kw}} кВт дали б {{pct}} % перевищення потужності (межа 35 %).", "{{kw}} кВт обрізали б {{loss}} % річного виробництва (межа 1 %).", "Найменший відповідний інвертор."),
  he: c("בחירת ממיר", "‏{{kw}} kW היו נותנים {{pct}}% הגדלת יתר (גבול 35%).", "‏{{kw}} kW היו קוטמים {{loss}}% מהייצור השנתי (גבול 1%).", "הממיר הקטן ביותר שמתאים."),
  hi: c("इन्वर्टर का चयन", "{{kw}} kW से {{pct}} % ओवरसाइज़िंग होगी (सीमा 35 %)।", "{{kw}} kW वार्षिक उत्पादन का {{loss}} % काट देगा (सीमा 1 %)।", "सबसे छोटा उपयुक्त इन्वर्टर।"),
  id: c("Pilihan inverter", "{{kw}} kW berarti kelebihan ukuran {{pct}} % (batas 35 %).", "{{kw}} kW akan memotong {{loss}} % produksi tahunan (batas 1 %).", "Inverter terkecil yang sesuai."),
};

/** Shared by the result screen and the PDF; returns null for profile choices. */
export function inverterChoiceText(
  choice: { rule: "loss" | "profile"; smallerAlternative: { totalAcKw: number; dcAcRatio: number; lossShare: number | null; blockedBy: "ratio" | "loss" } | null } | undefined,
  copy: Readonly<Record<string, string | undefined>>,
  format: (value: number, digits: number) => string,
): string | null {
  if (!choice || choice.rule !== "loss") return null;
  const alt = choice.smallerAlternative;
  if (!alt) return copy["inverterChoiceSmallest"] ?? null;
  const template = alt.blockedBy === "ratio" ? copy["inverterChoiceRatio"] : copy["inverterChoiceLoss"];
  if (!template) return null;
  return template
    .replace("{{kw}}", format(alt.totalAcKw, 1))
    .replace("{{pct}}", format((alt.dcAcRatio - 1) * 100, 1))
    .replace("{{loss}}", format((alt.lossShare ?? 0) * 100, 1));
}
