# Roadmap

## Stöd för 500 kW växelriktare
- [x] Höj fri anslutningsinmatning till 800 A respektive 500 kW/kVA; behåll katalogtaket 500 kW AC, paneltaket 675 kWp och befintliga fas-/PV-regler.
- [x] 104 riktade tester godkända: 500 kW AC via A/kW/kVA, högst 675 kWp/35 % och högst 1 % kapning med timdata. Körande app: 800 A godkänns och bevaras efter omladdning, 801 A stoppas. Typkontroll godkänd; inget publicerat eller provat på fysisk telefon.

## Växelriktare efter kapningsförlust
- [x] Med timdata: samma paneler, minsta växelriktare med högst 35 % överdimensionering (tidigare 30 %) och högst 1 % kapning, en enhet före flera; färre paneler bara när anslutningen kräver det. Utan timdata gäller tidigare regel.
- [x] Visa valet i beräkningsdetaljer och PDF på 29 språk; regeltester tillagda.

## Ta bort hårda handläggningsgränser
- [x] Ta bort hårda landstak för SE/DE/AT/DK och Danmarks historiska 11 kW-information; behåll anslutnings- och fasbegränsningar.
- [x] 107 riktade tester godkända, inklusive alla 43 landsprofiler och rekommendationer över de fyra borttagna taken; typkontroll godkänd. Inget publicerat, ingen fysisk telefonkontroll.

## Årsfält och kvalitetskontroll av alla länder
- [x] Ta bort de tre bostadssnabbvalen, gör årsfältet tydligt och ta bort skuggningstexten från steg 5.
- [x] Alla 29 språk har kompletta registrerade texter och ersättningsvärden; lettisk grammatik och ett blandalfabetiskt serbiskt ord rättade. Ingen professionell modersmålsgranskning.
- [x] 44 nya bestående landstester; verkliga PVGIS-månadsdata för 43 exempelplatser och 129 beräkningar (8/12/20 år) kontrollerade. Egna nätinställningar/priser för 43 länder, särskilda PV-regler för 8. Granskningen hittade GR 15 kVA, IE 16 kVA, JP avtalsampere, förenklade processgränser samt äldre profilmetadata och separat nätnytta; inga lands-/beräkningsregler ändrade. Rättningarna är inte beställda i denna kontroll.
- [x] 1 719 apptester och 16 telefonanpassningstester godkända. Mobilflöde på svenska/engelska/tyska/franska/hebreiska kontrollerat. Granskningsrapport sparad i Files; inget publicerat och ingen fysisk telefonkontroll.

## Tydligare steg 5
- [x] Lyft dygnsval och återbetalningstid; fäll ihop elvärden, egenanvändning och elprisutveckling utan ändrade beräkningsregler.
- [x] Visa enkla prisförklaringar och förifyllt land; öppna prisfält först på uttryckligt val och översätt nya texter till 29 språk.
- [x] 73 riktade tester godkända; svenska mobil-/datorvyer kontrollerade med egna elpriser, hopfällning och byte av elprisantagande. Beräkningsknappen är aktiv i det genomgångna exemplet; inget publicerat.

## Granskning efter designändringarna
- [x] Kontrollera samtliga 29 språk, 795 registrerade text-/listposter och ersättningsvärden; inga saknade poster. Lägg till 58 bestående tester för tilläggstexter och listor.
- [x] Hela testsviten: 1 610 tester godkända; ytterligare 58 språkregistreringstester och 16 native-patchtester godkända. Guide med riktig adress/PVGIS, 15 000 kWh, 20 A, resultat, detaljer, PDF och omladdning fungerar utan sidfel. Separat månadsprov: 12 × 1 000 = 12 000 kWh. 20 separata mobilvyer på engelska, tyska, franska och hebreiska samt datorvy kontrollerade.
- [x] PDF genererad för alla 29 språk, åtta sidor per testfall utan tomma sidor; varje sida visuellt kontrollerad. Hindi/hebreiska PDF:er använder avsiktligt engelska. Sparad energisumma, ekonomisumma och PDF-värden stämmer i genomfört flöde.
- [x] Redovisa begränsningar: användarvillkorens brödtext är bara svenska; integritetstext finns på svenska/engelska. Ingen professionell språkgranskning av alla översättningar eller fysisk telefon-/butiksköpsverifiering. Beräkningsregler och apptexter oförändrade; inget publicerat.

## Adress och köpförberedelse
- [x] Rätta ändrad adress, misslyckad kartadress och samtidiga platsval; visa bekräftad plats och återförsök.
- [x] Begränsa väntan på köpförberedelse och visa begripligt fel med Försök igen utan att tappa svar; släpp även väntskärmen vid fel.
- [x] Kontrollera samma platsregel i återupptagen guide, soldata, resultat, PDF och historik: dessa läser bekräftad plats eller oförändrad lokal rapport. Webben och telefonen delar köpförberedelsen; kvittofunktionen lagrar ingen plats. Tidigare betalda rapporter och butiksverifiering är orörda.
- [x] 17 riktade tester godkända; mobilprov med riktig adress, misslyckat kartval, återförsök, hela guiden och tidsgräns följd av rapport i förhandsvisningen. Senaste kontrollen godkänd; inget publicerat. Telefonprov kräver nytt appbygge.

## Appstartannons på steg 1
- [x] Låt en sparad guide inte längre avbryta lanceringen: App Open får visas på steg 1 vid kallstart, men bara fram till första interaktionen.
- [x] Lägg till regressionstest för båda vägarna: 1 585 apptester godkända och build OK; ingen publicering.
- [ ] Bekräfta annonsvisning på steg 1 i nya telefonbyggen: kräver fysisk iPhone/Android.

## Appstartannonsstatistik
- [x] Registrera bekräftad visning och utebliven annons med begränsade stopporsaker, endast iOS/Android och utan samtyckesvärden; försök utan native-bekräftelse redovisas separat.
- [x] Testa utskick, dubbelskydd och oförändrade annonsregler: 1 582 apptester och 16 native-tester godkända, 8/8 patchfiler matchar; webbhändelser avvisas och sidan laddar. Ingen publicering.
- [ ] Bekräfta statistik från telefon: kräver nya telefonbyggen och publicerad mottagning efter godkännande.

## Kontrollerade Premium-återförsök
- [x] Ersätt låst misslyckad readiness med delade, begränsade återförsök: två försök, 1 s paus, 5 s felspärr och 15 s väntetid; låset behålls för pågående arbete efter timeout.
- [x] Testa sena butiksstarter, anropsfel, samtidighet, stopp efter maxförsök och oförändrad kallstartsregel; 1 532 apptester och 16 native-tester godkända.
- [ ] Bekräfta återhämtning på iPhone: kräver ny TestFlight-version; köpflödet och native-butiksstartens engångsskydd är orörda.

## Premium-orsaker och dold diagnostik
- [x] Granska Premium-kedjan: ofärdig butiksstart, inaktuell serverstatus eller anropsfel ger okänd status; lokal readiness återförsöks inte. Telefonens exakta gren är ännu inte bekräftad; inga köp-/annonsregler ändrade.
- [x] Begränsa diagnostikpanelen till utvecklings-/native Debug-versioner, aldrig release inklusive TestFlight; 1 522 apptester och 16 native-tester godkända.

## Premium-fel vid läsning av annonsintegritet
- [x] Separera sparad native-status från Premium-fel vid explicit uppdatering; behåll annonsspärr och övrig samtyckeslogik.
- [x] Spåra senare automatiska avläsningar (utan Premium-kontroll) respektive explicit återförsök; lägg till regressioner för båda och iOS/Android.
- [ ] Bekräfta rättningen på iPhone: kräver ny TestFlight-version; nuvarande telefonbygge uppdateras inte automatiskt.

## TestFlight statusdiagnostik
- [x] Spåra uppdatering, native-snapshot, ATT-status, behörighetskontroll och köfel utan ändrad samtyckeslogik.
- [x] Visa säker lokal stegdiagnostik och bevara faktisk UMP-felkod; 1 511 apptester och 16 native-skripttester godkända, 8/8 patchfiler matchar.
- [x] Telefonens entitlement_unavailable bekräftar Premium-spärr före snapshot; native-stegen lyckas vid senare läsning.

## Annonsintegritet F1–F4
- [x] Rätta snapshot efter uppdatering, tydlig uppdateringsvarning, faktisk formulärtillgänglighet och separat formulärfel.
- [x] Lägg till permanenta regressioner, kör hela testsviten och verifiera båda native-patcharna utan publicering.
- [ ] Verifiera Googles formulär och sparade val på telefon: kräver nya iOS-/Androidbyggen och fysiska telefoner.

## Samtyckesupplägg som Mr. B Yatzy
- [x] Inför utfällbar ruta, tre native-lästa sparade samtyckesval och gemensam formulärknapp.
- [x] Översätt nya texter i 29 språk och verifiera native-patch, 1 491 apptester, 15 skripttester och exempelvisning utan publicering.
- [ ] Bekräfta sparade val och formulär på iOS och Android: kräver nya telefonbyggen och fysiska telefoner.

## Avgränsade samtyckesrättningar
- [x] Låt Visa val och Ändra samtycke hantera första UMP-formuläret konsekvent.
- [x] Lägg till permanenta tester för native-läsning, registrering och upprepad patchning på iOS och Android.
- [x] Kör hela testsviten utan publicering: 1 477 apptester och 14 native-skripttester godkända.
- [ ] Bekräfta formulärvisning på iOS och Android: kräver nytt telefonbygge och fysisk telefon.

## Annonsintegritet i inställningar
- [x] Rätta explicit uppdatering och öppning av samtyckesval när kallstarten inte hann hämta UMP-status.
- [x] Bevara okänd personanpassning och skilj okända integritetskrav från att val inte krävs; 1 469 tester godkända och webbsidan utan körfel.
- [ ] Bekräfta Googles samtyckesruta på fysisk telefon i nytt appbygge: kräver telefon och signerad version.

## ATT och samtyckesstatus
- [x] Direkt, serialiserad native-ATT efter UMP, utan Premium-frågor eller dubbla dialoger.
- [x] Faktiska statusavläsningar och tre samtyckesknappar med översättningar.
- [x] Full testsvit och dokumenterad verifiering utan publicering.
- [ ] Fysiska nyinstallations-, samtyckes-, ATT- och återkomstprov samt signerade telefonbyggen: kräver Mac/Xcode, Android SDK och iPhone/Android.
- [ ] Stäng av AdMobs förklarande IDFA-meddelande och verifiera UMP-konfigurationen: kräver åtkomst till AdMob-kontot.

## AdMob release-rättningar
- [x] Samordna Premium, samtycke, startbehörighet och integritetsval med permanent diagnostik och tester.
- [x] Inför reproducerbara native-rättningar för samtyckesfel, annonsinvalidering och verklig cacheålder; uppdatera Androids native-pluginregistrering och bevara Billing.
- [x] Kontrollera separata annonsdomäner och förbered app-ads.txt utan publicering.
- [x] Kör regressionstester och dokumentera fysisk releaseverifiering samt butikskontroll som saknar åtkomst.
- [ ] Full native-sync, signerade byggen och fysiska annons-/Premium-prov: kräver nytt webbundle, Android SDK respektive Mac/Xcode och telefoner.
- [ ] Verifiera butikernas faktiska Marketing URL/utvecklarwebbplats och AdMob-kontots IDFA-/UMP-/app-ads-status: saknar autentiserad konsolåtkomst.

## iOS SKAdNetwork
- [x] Lägg in Googles aktuella lista utan att skriva över befintliga ID:n.
- [x] Verifiera upprepade körningar, återskapat projekt och iOS-sync; dokumentera Mac-kommandot (8 tester + XML-kontroll; Xcode-körning görs på Mac).

- [x] Isolera varför adressökning misslyckas i TestFlight.
- [x] Inför en stabil, versionsoberoende native geocoding-endpoint.
- [x] Åtgärda previewns typkontrollfel och verifiera endpointen.
- [x] Reproducera den fysiska iPhonens request i publicerade produktionsloggar.
- [x] Lägg till verifierbar route-version, strikt native-parsning och säker diagnostik.
- [ ] Verifiera produktions- och native-build samt publicerad endpoint.
- [x] Byt IAP till pluginets officiella Capacitor 8-brygga med StoreKit 2.
- [ ] Verifiera StoreKit-priser i en ny signerad TestFlight-build.

## Google Play Billing (Android)
- [x] Migration: store-, google_purchase_token- och google_order_id-kolumner med unikt index.
- [x] Serververifiering mot Google Play Developer API (src/lib/google-play.server.ts).
- [x] Köpflöden på Android: engångsköp + Premium årsvis via Google Play, delar iOS-kvittoflödet.
- [x] versionCode 2, tester och typkontroll gröna.
- [x] Köprutten och Google-kopplingen testade i drift: OAuth 200, API svarar.
- [ ] Väntar på att Play Console-behörigheten sprider (upp till 24 h): 401 permissionDenied just nu.
- [ ] Signerad AAB byggd på användarens dator och testad mot Googles interna testspår.

## Avgränsad profilrättning
- [x] Bevara ursprung, hantera äldre osäkra månader och skilj manuell upplysning från gräns.
- [x] Uppdatera 29 språk och verifiera beräkning, sparande och rapport. Ingen publicering.

## Rapport i alla språk
- [x] Unicode-typsnitt i PDF: grekiska, ukrainska och kyrilliska återges korrekt; hindi-rapport görs på engelska.
- [x] Ursprungskolumnen i rapporten krymper/radbryts så långa översättningar inte krockar med värdet.

## Google Play-material
- [x] Skapa och kontrollera appikon, feature graphic och fem matchande appskärmbilder för sv-SE och en-US.


## Separat timjämförelse
- [x] Separat timmodell, gemensam PVGIS-cache och fyrprofilsväljare.
- [x] Regressionstester, jämförelsetabell och dokumenterade UTC-månadsantaganden.
- [x] Begripliga schablonkurvor med diagram, timtabell och exakt dygnsnormalisering.

## Betalningsåterförsök och profilnamn
- [x] Skydda verifiering mot samtidiga återförsök och testa låset.
- [x] Använd even för båda profilvägarna utan ändrade beräkningar.

## Annonsintegritet i TestFlight
- [x] Sparade val visades som okända när UMP-statusen aldrig uppdaterades efter tidig interaktion; uppdateringen körs nu varje start för gratisanvändare.
- [ ] Bekräfta i ny TestFlight-build att raderna visar sparade val.

## Köpsidans nya utformning
- [x] Bygg godkänt förslag med ljusa rapport-/Premiumrutor och enbart kW i storleksraden; behåll butiksköp och verifiering.
- [x] Kontrollera faktisk presentation på mobil/dator med lokal exempelrapport och simulerade butikspriser; 8 riktade tester godkända. Visa bild utan publicering; telefonköp inte testat.

## Resultatsidans utformning
- [x] Anpassa rapporten till köpsidan och steg 3–5 med ljusa ytor, tydliga siffror och fast PDF-knapp; behåll beräkning och köpskydd.
- [x] Mobil- och datorvisning kontrollerad med lokalt beräknat exempel; detaljer öppnas och PDF-knappen körs utan synliga fel. 37 riktade tester godkända; inget publicerat eller telefonköp testat.

## PDF-nedladdning i preview
- [x] Tillåt direkt PDF-nedladdning i datorns förhandsvisning; bevara Safaris visningsalternativ och befintliga telefonflöden.
- [x] PDF-knappen laddar ner en giltig åttasidig PDF i en inbäddad Chromium-vy utan sidfel; 15 riktade tester godkända.

## Tydligare årstids- och dygnsval
- [x] Ge årstidsvalen samma tvåkolumnsdesign som dygnsvalen; behåll hopfällning, sparade val och beräkning.
- [x] Förtydliga rubriker på alla 29 språk; svensk mobilvy och sparat årstidsval kontrollerade, 76 riktade tester godkända.

## Förenkla steg 3
- [x] Lyft årsförbrukningen, fäll ihop snabbvalen och visa endast valt inmatningssätt med möjlighet att byta.
- [x] Behåll valfri årstidsfråga efter giltigt årsvärde och ta bort dess stora förhandsdiagram.
- [x] Nya texter på alla 29 språk; manuell inmatning, uppskattning, byte mellan sätt och ofullständig import kontrollerade i mobilvy; 73 tester godkända.

## Elräkning i månadsvyn
- [x] Flytta elräkningsvalet från årsvyn till öppnad månadsvy, före månadsfälten; behåll importresultat och återförsök i samma yta.
- [x] Nio riktade tester godkända; mobilprov importerade 12 × 1 000 kWh och sparade 12 000 kWh med imported-ursprung på nästa steg utan sidfel eller horisontell överlappning. Inget publicerat.

## Dämpad gul i PDF-rapporten
- [x] Byt rapportens gula till Mjuk solgul (#F6DE7A) utan att ändra appens färger; kontrollera en nedladdad PDF.

## Utökad anonym loggning
- [x] Steg klart/tillbaka/lämnat med tidsintervall, något ifyllt, valt sätt, visade fel, köputfall, rapport/historik öppnad, språkbyte och Återställ köp; endast förbestämda koder.
- [x] Appversion på varje rad, lämnad betalsida med tidsintervall och fel när butikspriset saknas.
- [ ] Lägg samma rad om statistik på den separata juridikwebbplatsen (solar-doc-terms) – görs där, inte i det här projektet.
