# ImportFUX

Erstelle ImportFUX als deutschsprachigen internen Single-User-Prototyp für internationale Fahrzeugumrüstung. Keine öffentliche Veröffentlichung, keine Kundenportale, kein SaaS. Schwarz Anthrazit Rot, hochwertiges Automotive Dashboard, responsive, Sidebar. React TypeScript Tailwind shadcn. Lokale persistente Speicherung, keine externen APIs oder Cloud-Datenbank zunächst. Dashboard mit echten berechneten KPIs, Fahrzeug-CRUD, Suche, Filter, Fortschritt. Initial exakt vier Fahrzeugakten: BMW 760 XI 2023 (vermutlich 760i xDrive G70), Mercedes S-Klasse 560 AMG 2018 (vermutlich W222), Mercedes A-Klasse 35AMG 2025 (W177/V177 ungeklärt), Audi Q8 Prestige 2019 (4M). Keine erfundenen VINs, Herkunftsländer oder bestätigten Ausstattungen; alle unbekannten Felder leer. Zielmarkt Deutschland als editierbarer Standard. Fahrzeugdetail mit Tabs Übersicht, Aufgaben, Codierungen, Ersatzteile, Dokumente, Kosten, Verlauf. Aufgaben CRUD, Status zu prüfen/nicht erforderlich/offen/in Arbeit/wartet/erledigt, Priorität, Notizen, Quellen, Soll/Ist-Zeit, Kosten, Abhängigkeiten. Initial je Fahrzeug Prüfpositionen Infotainment, Navigation, Radiofrequenzen, Ländercodierung, Beleuchtung, Kombiinstrument, Telematik, Zulassung, Abschlussdiagnose. Keine erfundenen konkreten Codierparameter. Wissensdatenbank und wiederverwendbare Vorlagen, Aufgaben aus Vorlage übernehmen, Codierungsprotokoll mit Steuergerät, Tool, Originalwert, Zielwert, Backup, Ergebnis. Teileliste mit OEM Nummer, Lieferant, Bestellstatus, Kosten. Dokumente lokal via IndexedDB, Export/Import Backup, keine öffentliche Freigabe. Alle Buttons funktional, keine leeren Platzhalterseiten. Einstellungen für Kategorien und Länder. Desktop und mobile. Erstelle direkt den klickbaren Prototyp.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://importfux-vehicle-journey.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/df3ef4c8-352f-43e5-b4ac-03fe628d97f6).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
