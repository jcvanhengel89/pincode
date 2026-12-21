# Pincode

[Open de spelbegeleider](https://jcvanhengel89.github.io/pincode/). Gebruik vier fysieke dobbelstenen met de cijfers 0 tot en met 9 en één gedeeld scherm. Een partij heeft één tot vier spelers en geen tijdslimiet.

## Spelen

Kies het aantal spelers en het niveau. Bij **Makkelijk** krijgt elke speler vier verschillende cijfers. Bij **Moeilijk** mag een cijfer vaker voorkomen. Je worp mag op beide niveaus dubbele cijfers bevatten. De app genereert een aparte spelcode voor iedere speler.

1. De speler die aan de beurt is gooit en kiest de volgorde. Tik de vier cijfers in. Op een computer werken ook de cijfertoetsen, Backspace en Enter.
2. Tik op **Toon hints**. De worp blijft naast de hints beschikbaar. **Juist** telt cijfers op de juiste plek. **Elders** telt goede cijfers die op een andere plek staan. Ieder cijfer uit de worp telt maximaal één keer. Je kunt de worp corrigeren tot iemand een keuze vastlegt.
3. Geef de telefoon door. Tik bij je naam op **Raden** of **Overslaan**. Een bevestigde gok staat vast. De uitslagen verschijnen zodra iedereen heeft gekozen. Na drie foute gokken ben je uitgeschakeld. Overslaan kost geen poging.
4. Tik op **Ronde afronden**. Als je iemands beurt overslaat, vraagt de app om bevestiging. Alle spelers die deze ronde hun code goed raadden winnen samen. Met **Nog een potje** behoud je de namen en het niveau en worden nieuwe codes getrokken.

## Op je telefoon

Open de link met internet en wacht op **Offline beschikbaar**. Op de iPhone kun je in Safari via het deelmenu **Zet op beginscherm** kiezen. Gebruik daarna steeds dezelfde app of browser om te hervatten. Via het pijltje rechtsboven controleer je op updates. Instellingen bevat vier kleurenschema's, de optie om het scherm wakker te houden en de testcontrole voor de spelleider.

De spelcodes, de voortgang van één partij en de voorkeuren staan in de lokale browseropslag. Gebruik één tabblad. Bij een opslagprobleem verschijnt een waarschuwing. Verwijder geen websitegegevens als je het spel wilt hervatten. Alleen **Instellingen → Testcontrole → Codes bekijken** toont de spelcodes. Dit is een gezelschapsspel. Gebruik geen echte bank- of toegangscodes.

## Ontwikkeling

De app heeft geen externe afhankelijkheden of bouwstap. Controleer met Node.js 22 of nieuwer.

```sh
npm test
npm run check
python3 -m http.server 8080
```

Open lokaal via http://localhost:8080/. GitHub Pages publiceert de hoofdmap van main. Houd de lijst van offlinebestanden in service-worker.js actueel. Verhoog bij wijzigingen de cacheversie en de zichtbare versie. index.html is het startpunt. Oude bladwijzers naar app.html gaan door naar de startpagina. De oorspronkelijke opslagsleutels pincode_pwa_v1 en pincode_settings_v1 blijven in gebruik.
