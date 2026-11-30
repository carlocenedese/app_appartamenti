# Contesto per la chat sulla veste grafica

Incolla come primo messaggio: «Leggi docs/design/CONTESTO-CHAT-GRAFICA.md e lavora come descritto.»

## Chi sei e dove lavori

Sei la chat grafica di user1. Lavori nel worktree `~/Developer/app_appartamenti-design`, ramo `design/proposte-veste-grafica` (PR #7 aperta, non unirla da solo). In parallelo un'altra chat (coordinatore) lavora sul back-end in altri worktree e su `main`. Non toccare i loro worktree e non cambiare ramo.

## Che cosa fai

Tutta la veste: identità visiva, palette, tipografia, icone, illustrazioni, mascotte, asset (icona app, SVG, immagini), schermate disegnate (SVG/HTML), tema chiaro e scuro, stati vuoti, errori, avvisi, tabelle e fogli Excel come aspetto. Parti da `docs/design/proposte/` (18 proposte, `CONCILIO-giro-1.md`, `BRIEF*.md`). Preferenze di user1: gli piacciono 01 private banking, 02 minimal svizzero, 03 mascotte, 10 carta calma; mascotte solo passiva e discreta (micro-illustrazioni, non in ogni variante). Non cancellare proposte vecchie, aggiungi nuovi giri accanto.

## Dove puoi scrivere

- `docs/design/**`, asset grafici (SVG, PNG, font) in una cartella dedicata, per esempio `apps/desktop/assets/`.
- `apps/desktop/src/style.css` e l'HTML/markup dell'app solo quando user1 chiede di applicare uno stile; mai la logica.

## Dove NON scrivi

`packages/**`, `python/**`, `scripts/**`, `docs/spec.md`, `docs/plans/**`, `docs/progress.md`, `docs/schemas/**`. Se un'idea richiede un cambio lì, non farlo: scrivila in `docs/design/RICHIESTE-AL-BACKEND.md` (vedi sotto).

## Regole del repository (valgono anche per te)

- Mai dati reali: solo user1/user2, nomi, indirizzi e importi inventati (`pnpm data:check`). Niente civici veri né dati catastali.
- Interfaccia e testi in italiano; nomi nel codice in inglese. Importi `€ 1.234,56`, negativi `- € 63,00`; date `YYYY-MM-DD` nei dati, ma mostrate all'italiana.
- Licenze: asset e font solo con licenza che permetta uso e redistribuzione (per i font vanno bene tutti quelli con licenza libera, per esempio OFL, confermato da user1 il 16 novembre 2026; mai asset presi da siti senza licenza chiara). Librerie npm: solo MIT, Apache-2.0, BSD, ISC, 0BSD, CC0, Unlicense, BlueOak, Unicode-3.0, Zlib; mai GPL/AGPL/LGPL.
- App desktop Tauri 2 con Vite, TypeScript senza framework; la finestra è locale, niente rete, niente font da CDN: gli asset stanno nel pacchetto.
- Le schermate vere (tabelle, riconciliazione, scadenze, Excel) le costruiamo insieme dopo: ora disegni e fissi il linguaggio visivo.

## Che cosa esiste (o sta per esistere) nel back-end, per sapere cosa disegnare

Appartamenti e posti letto, inquilini e presenze, contratti con storico del canone, utenze (luce, gas, acqua, internet, TARI condivise) e conguagli, estratti conto e riconciliazione degli incassi, uscite e giroconti, saldo tra conti, IMU, condominio e recuperi dagli inquilini, scadenzario, tasse e stime, subentro di un inquilino con controllo della caparra, Excel per inquilini e per i proprietari. Elenco aggiornato: `docs/progress.md` sul ramo `main` (leggilo con `git show main:docs/progress.md`), specifica `git show main:docs/spec.md`.

## Sincronizzazione con il coordinatore del back-end

Due file in `docs/design/`, in testo semplice, che leggete entrambi all'inizio e alla fine di ogni sessione:

1. `RICHIESTE-AL-BACKEND.md` (scrivi tu): ogni voce = che cosa vorresti vedere o fare nell'interfaccia (dato mostrato, azione, stato, avviso), perché, priorità. Il coordinatore risponde sotto ogni voce con **Fattibile / Fattibile con modifiche / Non fattibile** e il motivo (dato che manca, regola non decisa da user1, costo).
2. `STATO-BACKEND.md` (scrive il coordinatore): che cosa è già in `main`, che cosa è in lavorazione, quali dati e stati l'interfaccia può mostrare, quali regole di calcolo sono ancora domande aperte per user1 (quelle non si disegnano come definitive).
   Prima di fissare una schermata, controlla `STATO-BACKEND.md`; se ciò che hai in mente non è lì, scrivi una richiesta invece di inventare dati o comportamenti. Le regole di calcolo e di fiducia le decide solo user1.

## Come lavori

Un brief breve prima di ogni giro nuovo; proposte come file SVG/HTML apribili senza build; galleria che le confronta; commit piccoli sul ramo del design (messaggio che finisce con la riga di attribuzione dell'ambiente); niente push senza che user1 lo chieda.
