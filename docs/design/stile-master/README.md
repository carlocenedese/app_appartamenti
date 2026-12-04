# Robin · stile master (22 novembre 2026)

## Scelta del 23 novembre 2026

user1 tiene due varianti, entrambe in chiaro e scuro:

- **Casa chiara · Sistema** (`casa-a`)
- **Banca moderna · Indaco** (`banca-a`)

In `token.json` le due varianti hanno `"scelta": true`.

**Simbolo.** Resta solo Geometria italiana. In Casa Sistema la Linea viva è stata sostituita.

**Barra di Indaco chiaro.** Ora è tono su tono: fondo indaco chiaro `#E9EAF7`, testo scuro, voce attiva `#D9DBF3` con testo indaco `#3730A3`. Nel tema scuro resta blu notte.

- Il 30% diventa la barra indaco chiara. Il pulsante secondario usa una tinta appena più piena, `#E3E4F6`.
- L'accento del simbolo passa a `#E05A38`, perché `#E86140` sulla barra chiara arrivava solo a 2,8:1.

Contrasti nuovi: barra 14,9:1, testo secondario della barra 5,3:1, voce attiva 7,3:1, secondario 14,1:1, accento del simbolo 3,7:1 sul bianco e 3,1:1 sulla barra.

**Archivio.** Le altre sei varianti stanno nella pagina Figma «Archivio · varianti non scelte». Non sono aggiornate. I loro modi restano nella raccolta «Variante», e anche le forme Linea viva restano nel componente Simbolo per non rompere le tavole d'archivio.

**Simbolo che rimpicciolisce.** Dal 23 novembre i tratti del simbolo sono forme piene, quindi si riducono in proporzione.

**Schermate (24 novembre 2026).** Nuovi componenti e la barra laterale di Indaco a 240 px: vedi `docs/design/schermate/README.md`.

## Prima versione (22 novembre 2026)

Vesti portate avanti: **Casa chiara** e **Banca moderna**, con tutte e quattro le varianti, in chiaro e scuro.

- Figma: https://www.figma.com/design/opA0ze2GoaeMdNWvWKNuvI (team edu).
- Pagine:
  - Copertina
  - Componenti
  - Casa chiara (8 tavole)
  - Banca moderna (8 tavole)
- PDF: esportati da Figma, uno per veste. Non stanno nel repository perché pesano circa 25 MB l'uno.
- `token.json`: valori di ogni variante e tema.
  - Colori, misure, caratteri e forme dei componenti.
  - Esito del controllo di contrasto (`lightCr`, `darkCr`).

## Come è fatto

- **Raccolta «Variante»** (8 modi): colori `chiaro/…` e `scuro/…`, misure, famiglie e pesi dei caratteri.
- **Raccolta «Tema»** (Chiaro, Scuro): i ruoli usati dai componenti, collegati ai colori della variante.
- **Raccolta «Scala»**: spazi 0–64 a passi di 4.
- **Stili di testo**: Titolo 1-3, Cifra grande, Cifra, Corpo, Corpo forte, Voce, Piccolo, Sovratitolo, Pulsante, Etichetta. Carattere, peso e corpo vengono dalla variante.

Per cambiare veste a una schermata si scelgono i due modi sulla cornice.

## Regola 60 · 30 · 10

| Quota | Ruolo                                                                                                | Dove                                                |
| ----- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| 60    | neutri: fondo, superficie, incavo, fili                                                              | pagine, card, elenchi                               |
| 30    | secondario: barra laterale o sua tinta (`secondario/base`), pulsante secondario (`secondario/tenue`) | struttura                                           |
| 10    | accento (`accento/base`)                                                                             | pulsante primario, voce attiva, collegamenti, fuoco |

Stati e pericolo stanno fuori dalla regola e compaiono sempre con segno e parola.

Eccezione dal 24 novembre 2026 (scelta 6): nelle colonne Stato delle tabelle resta solo il segno, con una «i» su «Stato» che apre la legenda. Le date, i conteggi e i motivi restano scritti accanto al segno. Fuori dalle tabelle vale ancora segno e parola.

## Decisioni mie, da confermare

- **Colore secondario «tenue».** È nuovo.
  - Casa usa la tinta della voce attiva.
  - Banca usa una tinta della barra scura in chiaro e la voce attiva in scuro.
  - In Private l'oro resta un dettaglio (filetti, contatore, sovratitoli), non un secondo accento.
- **Stato «sopra» dei pulsanti.**
  - Si scurisce se il testo sopra è chiaro, si schiarisce se è scuro.
  - Prima il tono si mescolava col colore del testo e, in Casa Sistema scuro, il contrasto scendeva a 4,0:1.
- **Pulsante «Pericolo».** Il testo sopra è bianco oppure il colore di fondo, quello che contrasta di più.
- **Accenti del simbolo.** Sono quelli del secondo giro (`vesti/simbolo-2.js`).
- **Contrasti.**
  - Le soglie sono 4,5:1 per i testi e 3:1 per i segni.
  - Tutte le coppie controllate superano la soglia in tutte le 16 combinazioni di variante e tema.

## Correzione trovata strada facendo

In Banca Private scuro, i colori del rimborso nel tema scuro non andavano sostituiti con quelli del tema chiaro. `app.js` applica i token nell'ordine giusto, quindi la pagina delle vesti era già corretta. L'errore stava solo nel mio primo script di estrazione, che è stato corretto.
