# Smed-OBD – Bluefy (gratis)
 
**App:** https://smed-obd-i2kp.onrender.com

Mål: ekte diagnostikk for Mitsubishi Outlander 2011 CW1W 2.2 DI-D 4N14 med KONNWEI KDIAG, Bluetooth fra iPhone i Bluefy, og godkjente lesekommandoer via Render-bro. Vibecode kreves ikke.

## v0.34 (utviklingsgren) – ECU-kommunikasjonsvakt

- Kontrollerer faktisk, kommandotilhørende ECU-svar hvert 250 ms i aktiv Bluefy-forgrunn (monoton klokke). Verken ELM `OK`, `NO DATA`, feilformat eller urelaterte svar nullstiller klokken; korrekt negativt ECU-svar teller som signal, ikke som sensordata.
- Holder ordinære full-LIVE-avlesninger med minst 700 ms pause etter svar. Ved 1500 ms taushet sendes en tidligere bekreftet, lokal, lesebeskyttet `010C` RPM-forespørsel når adapteren er ledig. Denne påvirker ikke full-LIVE-inventar eller støttemaskefremdrift. Ingen nye diagnoseøkter, skrivekommandoer eller `3E`-kommandoer.
- Ved 3000 ms uten ECU-svar vises og loggføres avvik, og en kontrollert ny lesing forsøkes når transporten er ledig. Hvis en live-kommando ikke får ELM-prompt innen 3000 ms etter utsending, sperres den gamle BLE-strømmen og eksisterende automatisk gjenoppretting benyttes. Aldri en ny forespørsel oppå en aktiv en. Faktisk responstid, Bluetooth, iOS-tidsstyring og adapterens behandling kan overskride 3-sekundersmålet; dette er ikke en garantert fysisk frist.
- Måler også pågående brudd ved uventet BLE/CAN-frakobling frem til neste bekreftede svar. Statuslinje og lokal JSON-eksport viser lengste observerte gap, antall 3-sekundersavvik og tidsstemplete hendelser (siste 500). Stopper under pause, manuelt frakoblet, bakgrunn og service.
- Render-broens HTTP-venting blokkerer ikke lokal LIVE-lesing; en faktisk fjernkommando reserverer fortsatt transporten eksklusivt. Oppstart på nett skal ikke forsinke lokal avlesning.
- 31/31 lokale syntetiske tester bestått (`node --test motorwatch*.test.mjs`), inkludert simulert klokke, riktig svarvalidering, keep-alive, 3-sekundersavvik, hengende kommando, pause/frakobling og nettventing. Krever fysisk KDIAG/Bluefy-test før produksjonssetting.
- Referanse: ISO 15765-3:2004, tabell 3 (S3 Client anbefalt 2000 ms, S3 Server 5000 ms i ikke-standard diagnoseøkt), ikke verifisert som eksakt 4N14-tidsgrense: https://cdn.standards.iteh.ai/samples/33618/db213b956eb042d9963b0f15cfe34388/ISO-15765-3-2004.pdf

## v0.33 (utviklingsgren) – ett trykk for full live-avlesning

- Knapp **Start LIVE – alle måleparametere** starter en ny lokal kjøretur med full lesing og åpner den vanlige BLE-enhetsvelgeren om KDIAG ikke er tilkoblet. Stopp-knappen pauser all motorvaktlesing etter eventuelt pågående svar.
- Leser først SAE Mode 01 støttemasker (0100 og annonserte videre sider). Poller alle annonserte dataparametere i disse maskene, også når det foreløpig kun finnes rådekoding.
- Forsøker alle 75 kjente Mitsubishi 21xx-leseblokker fra katalogen, og gjentar kommandogrupper som har svart positivt. Eksplisitte negative svar markeres som avvist; ubekreftede forsøk gjentas maksimalt to ganger uten positivt svar, ikke tolket som null eller sikker manglende støtte. En mislykket støttemaske vises som ufullstendig kartlegging.
- Ingen ukjente produsentspesifikke adresser, andre ECU-er/moduler, DTC-funksjoner, remote-allowlist-endringer, service eller skriving inngår i full LIVE. Standardens annonserte 01xx lesing er lokal og dynamisk tillatt kun etter positiv støttemaske.
- Hver avlesning tidsstemples; får dekodede verdier der korrekt format og formel er kjent, ellers rådata. Kandidatprofilen for Mitsubishi er fremdeles ikke fullt verifisert, og overlappende flaggbytes tolkes ikke uten bitkart. UI viser progresjon, positive svar, dekodingsstatus, avviste svar og uavklarte grupper. Kjøreturlogg inkluderer et full-live inventar ved lokal JSON-eksport.
- Sequential, ett kommandoomløp om gangen, med minst ~700 ms kjølepause etter svar i full LIVE. Faktisk tempo er avhengig av KDIAG/ECU, svarforsinkelser, bridge og iOS. Ingen samtidig avlesning, ingen garanti for alle fysiske sensorer. Bluefy i forgrunnen.
- **20/20 lokale syntetiske tester bestått** (`node --test motorwatch-extended.test.mjs motorwatch-all-live.test.mjs`), inkludert faktisk motorvaktlesing med simulert ELM, støtte- og negative svar, pause og én-kommando-regler. **Ikke testet med fysisk KDIAG og ikke publisert.**
- Kilde for standard Mode 01 og PID-støttemasker: SAE J1979 (https://www.pgmfi.org/files/sae_obdii_j1979_200204.pdf). Se ECU-KOMMANDOKATALOG.md for produsentspesifikke kandidatblokker.

## v0.32 (utviklingsgren) – utvidet motorvakt

- Ny av/på-knapp i motorvakt. Når aktiv veksles basislesing med utvidet lesing; Bluefy må være aktiv, KDIAG og CAN tilkoblet. Ikke rask akselerasjonslogging. Av som standard ved ny sidelasting.
- **Oljetemperatur `015C`**, ECU-beregnet moment og førerønske `0161/0162`, referansemoment `0163`, og VGT mål/faktisk posisjon `0171`: sjekker støttemaske `0140` og ved annonsert videre støtte `0160`. Ingen gjetting eller gjentatt prøving på ikke-støttede PID-er. Faktiske VGT-posisjoner vises kun hvis svarflagget oppgir feltstøtte.
- `2159` vises kun som rå flaggblokker (oljetrykkbryter/regenereringsstatus); bitkart for denne ECU er ikke verifisert. Ingen analog oljetrykkverdi i bar er tilgjengelig/verifisert. Råverdier er ikke et grunnlag for oljetrykkvarsling.
- ECU-momentmål (`211E`), røykgrense/innsprøytningsmengde (`214A`), tomgangsmoment og læringsstatus (`21BE`), tomgangsmål (`2101`), EGR mål/faktisk (`2147`) og innsprøytningstidspunkt (`214B`) er kandidatdekoding fra 2016-profilen; kontroll mot 1860B61405 gjenstår.
- `21B0–21B9`: lærte småinnsprøytningsverdier per sylinder ved fem trykknivåer, ikke sanntids sylinderbalanse. Ingen kjent/verifisert PID for faktisk løpende individuell injektorkorreksjon.
- Historikk som før: lokal tidsmerket rå/dekodet logg, siste 2400 måleforsøk; ingen automatisk skyopplasting. Utvidet lesing pauser med motorvakten og under service, totalskann, opptatt bro eller bakgrunn. Ingen ECU-skriving eller endring i broens allowlist.
- Lokal test: `node --test motorwatch-extended.test.mjs` (10 syntetiske tester), hele JavaScript-klienten parsingskontrollert. **Ikke fysisk testet, ikke publisert.**
- Referanser: SAE J1979 tabeller B77–B79 og B93 (https://www.autonerdz.com/yabbfiles/Attachments/1979v3.pdf); Mitsubishi 2011 4N1 ledningsoversikt (oljetrykkbryter og VGT-solenoid: https://www.jdmfsm.info/Auto/Japan/Mitsubishi/Outlander/CW%20Outlander%20%282007-2012%29/2011%20Outlander%20CW%20Service%20Manual/SEARCH/2011/80/html/M180100040439100ENG.HTM).

## Versjon v0.29 (tidligere publisert)

- `index.html`: Bluefy-app. Web Bluetooth mot KONNWEI (FFF0 / FFF1 / FFF2), ELM-CAN init, totalskann hver ny manuell BLE-tilkobling, 123 lesekommandoer og lokal logg.
- `ECU-KOMMANDOKATALOG.md`: 4N14-katalog, datadefinisjoner og kildehenvisninger.
- `bridge/server.mjs`: HTTPS/Render-bro med separat enhetstoken og agenttoken, lesekø, skanneventlogg og begrensede tilganger.
- `4n14-egr-dpf.html`: Illustrert referanse for service-/DPF-relaterte komponenter.
- `README.md`: Denne prosjektstatusen.

## v0.29 – Mitsubishi MUT-III No.43 oljeinitialisering

- **Ny funksjon:** Engangsprosedyre **Utfør MUT-III No.43 oljeinitialisering** (Mitsubishi 4N1 Special Function → Initialization → No.43 Engine oil exchange service).
- Brukeren bekrefter at olje og filter er skiftet og faktisk nivå er kontrollert. ECU-kontroller `010C` (0 rpm), `010D` (0 km/t) og `2117` (oljeindikator) utføres før skriving.
- Appen starter Mitsubishi utvidet diagnoseøkt med `1092`, krever positiv `5092`, sender `30540700` **nøyaktig én gang**, og krever positiv `7054` før den kontrollerer `2117` på nytt.
- En lokal engangslås lagres **før** skriveforsøket. Feiler lagring, sendes ingen skrivekommando. Automatisk gjentakelse ved reconnect er sperret.
- Fjernkommandobroen pauses under oljeinitialisering og startes ved fullføring. Ingen automatisk DPF-regenerering eller DTC-sletting inngår.
- Kilder: Mitsubishi fabrikkmanual (No.43) https://mmc-manuals.ru/manuals/outlander_iii/online/Service_Manual_2013/2014/00/html/M100101780011100ENG.HTM og åpen kildekode/MPS-Android https://github.com/edgarsenrarocha/MPS-Android .
- Programmering og JavaScript-syntaks er kontrollert. **Ingen fysisk ECU-verifikasjon er utført i v0.29.** Positivt svar alene er ikke dokumentasjon på at P252F er slettet.

## v0.29 – rask tilkobling uten ny totalskann

- Ved Bluetooth-tilkobling initialiseres CAN og Render-broen starter direkte dersom enhetstokenet er registrert. Tidligere 123/123-avlesning beholdes; ingen ny totalskann kjøres automatisk.
- Ny knapp **Kjør full totalskann (123)** gir eksplisitt oppstart ved behov. Appen pauser aktiv Render-kommandobro under skanningen og forsøker å starte den igjen etter fullføring.
- **P252F – rask kontroll** er fortsatt tilgjengelig som separat, målrettet leseoperasjon.
- Endringen er kontrollert med JavaScript-parsing og statisk kontroll av oppstartsflyt. Fysisk KDIAG-test gjenstår.

## v0.29 – automatisk tilkoblingsstatus til Smed

- Bluefy sender signerte statusforespørsler over HTTPS med **SMED_DEVICE_TOKEN** når KONNWEI kobles til/fra, totalskann/P252F-hurtigkontroll starter, leseprogresjon oppdateres og skann fullføres.
- Render lagrer de siste 25 hendelsene i minnet; agent-kontakten kan lese dem gjennom **GET /agent/device-status** med agent-token. Hendelsene logges også som **SMED_DEVICE_EVENT**.
- Appen viser om statusmelding ble levert.
- **Viktig begrensning:** Bluefy kan sende status til Render automatisk, men nettsiden kan ikke starte en ChatGPT-samtale eller varsle assistenten direkte i sanntid. Jeg kan kontrollere disse registreringene via Render-verktøy når samtalen er aktiv. Ingen urealistiske løfter om push-varsel.

## v0.29 – ny P252F-hurtigdiagnose

- Knappen **Les P252F / oljedata nå** henter åtte kjente lesekommandoer: `2117`, `2118`, `2110`, `2111`, `2112`, `03`, `07`, `0A`.
- Oljeindikator (#198) vises fra rått 2117-svar med dokumentert referanseformel.
- Lagrer separat P252F-rapport på iPhone, med lokal TXT-eksport.
- Sender også skanneblokker til eksisterende autentisert Render-bro hvis device-token er konfigurert.
- Pauser fjernbroen under lokal diagnose og starter den på nytt etterpå. Krever aktiv Bluefy for BLE.
- **Ingen tilbakestilling / ECU-skriving** utføres. P252F-rutinen er fortsatt ikke verifisert.

## v0.29 – ny funksjonalitet

Appen lagrer siste totalskann lokalt og tilbyr:
- **Last ned siste totalskann (JSON)** med alle råsvar.
- **Last ned diagnoseoppsummering (TXT)** med olje (2117), DPF (2110/2111/2112), generelle DTC-koder, NO DATA og tidsavbrudd.
- **Tidligere skanninger** med tidspunkt, fullføringsgrad og antall opplastinger.

Dataene overføres fortsatt til Render under totalskann. Rådata lagres på telefonen. Gjeldende spesialreset for P252F er ikke bekreftet eller aktivert.

## Hovedbegrensning i Bluefy / iOS

En nettside i Bluefy kan bli suspendert når en annen iOS-app blir aktiv. JavaScript har ikke rett til å kreve kontinuerlig Bluetooth- og HTTPS-aktivitet i bakgrunnen. Appen forsøker å beholde eller gjenoppta BLE-tilkoblingen når Bluefy kommer i forgrunnen, men dette er **ikke garantert**. For langvarig live-diagnose må Bluefy normalt forbli åpen og aktiv. Dette er ikke en betalingsmur og kan ikke låses opp med en omvei i HTML.

## Teststatus

- Verifisert tidligere på fysisk bil med v0.22: automatisk 123/123 gjennomgått og overført til Render (10. november 2026). «123/123» betyr gjennomgåtte kommandoer, ikke 123 støttede målepunkter.
- v0.29: JavaScript parsingskontroll **bestått**; rapportens regulæruttrykk og linjeskift korrigert. Syntetisk test: rått `2117`-svar `61 17 FF 64 64 00 00` dekodes til 1550 cc. Fysisk test gjenstår. Nye eksportknapper og rapportlogikk er **ikke testet fysisk på Bluefy ennå**.
- Produsentspesifikk Mitsubishi Engine Oil Exchange Service/P252F reset er fortsatt **ikke bekreftet**. Standard OBD Mode 04 (sletting) krever dobbel lokal godkjenning og er ikke lik oljeinitialisering.

## Videre utvikling

Neste prioritet: verifisere rapporteksport og brostatus på fysisk iPhone; deretter undersøke eksakt og sikker MUT-III oljeinitialisering på ECU HW 1860B614 / SW 1860B61405. Ingen ukjente skriverutiner sendes automatisk.
