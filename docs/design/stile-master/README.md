# Robin · stile master (22 novembre 2026)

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

| Quota | Ruolo | Dove |
|---|---|---|
| 60 | neutri: fondo, superficie, incavo, fili | pagine, card, elenchi |
| 30 | secondario: barra laterale o sua tinta (`secondario/base`), pulsante secondario (`secondario/tenue`) | struttura |
| 10 | accento (`accento/base`) | pulsante primario, voce attiva, collegamenti, fuoco |

Stati e pericolo stanno fuori dalla regola e compaiono sempre con segno e parola.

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
