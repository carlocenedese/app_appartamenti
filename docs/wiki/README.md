# Wiki di Robin

Istruzioni passo passo per le operazioni dell'app. Le pagine `NN-nome.md` sono la **Guida** dentro Robin: la voce sopra la riga dell'utente, nella barra laterale (R528). Questo file non si vede nell'app: è per chi scrive la guida.

## Come è ordinata

- `00-domande-frequenti.md`: le domande più comuni, in gruppi per argomento (`##` il gruppo, `###` la domanda), con una risposta breve e il collegamento alla pagina che spiega. Nell'app viene dopo «Come si fa»: ogni argomento è chiuso e si apre sulle sue domande; le sue «Voci correlate» chiudono la pagina.
- `01`–`15`: come si fanno le cose. Nell'app sono raggruppate per argomento: la prima riga di ogni pagina dice il suo, `<!-- ARGOMENTO: Bollette e banca -->`. Le pagine dello stesso argomento hanno numeri vicini.
- Ogni pagina finisce con `## Voci correlate` e un elenco di collegamenti ad altre pagine.

| Argomento              | Pagine                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------ |
| Primi passi            | 01 Primo avvio, 02 Appartamenti e utenze, 03 Inquilini e contratti                               |
| Bollette e banca       | 04 Conti ed estratti conto, 05 Bollette, 06 Riconciliazione, 07 Uscite e giroconti               |
| Proprietà e tasse      | 08 Condominio, 09 Scadenze e tasse                                                               |
| Conguaglio e documenti | 10 Conguaglio ed Excel, 11 Caparra e moduli Word                                                 |
| Strumenti              | 12 Rubrica e allarme consumi, 13 Annullare e riparare, 14 Aggiornamenti, 15 Home, Cerca, Storico |

## Regole per scrivere

- Descrivere l'app com'è: ogni etichetta tra «» (pulsante, titolo, messaggio) deve esistere così nel codice (`apps/desktop/src`, `packages/core/src`). Niente comandi da terminale.
- Le regole di calcolo ancora da decidere con user1 non si scrivono come decise.
- Solo dati inventati: «Appartamento A», «Inquilino Uno», `user1`, l'IBAN d'esempio `GB82 WEST 1234 5698 7654 32`, importi di fantasia. Niente nomi, indirizzi o dati catastali veri.
- Solo questa sintassi, l'unica che la Guida mostra (un test lo controlla, `apps/desktop/test/guide.test.ts`): titoli `#`, `##`, `###`; paragrafi; elenchi `- ` e `1. ` su un livello; tabelle a barre; `**grassetto**`; `` `codice` ``; blocchi ` ```text ` per gli alberi di cartelle; collegamenti solo ad altre pagine, `[Bollette](05-bollette.md)`. Niente immagini, HTML, citazioni, corsivo, indirizzi web o `#ancore`.

## La Guida in inglese

Le pagine inglesi stanno in `en/`, con lo stesso nome del file italiano: stesso indirizzo nell'app (`#/guida/05-bollette`) e collegamenti uguali. Nella lingua inglese la Guida mostra la pagina di `en/`; se manca, quella italiana con in cima «This page is not in English yet» (R597).

- Prima riga `<!-- ARGOMENTO: <argomento in inglese> -->` (non nelle domande frequenti), poi `<!-- FONTE: <impronta> -->`: le prime 16 cifre esadecimali dello SHA-256 dei byte della pagina italiana da cui è tradotta (`shasum -a 256 docs/wiki/05-bollette.md | cut -c1-16`).
- Stessa sequenza di titoli, stessi collegamenti nello stesso ordine, stessa divisione per argomento, stessa sintassi; l'ultima sezione è `## Related pages`.
- Le etichette tra «», anche in inglese, sono quelle dei cataloghi inglesi (`apps/desktop/src/*.text.ts`); i riepiloghi di «Cronologia», le parole dell'Excel, i nomi delle cartelle, IMU, TARI, F24 e cedolare secca restano italiani. Le parole sono quelle di `docs/glossary-schermate.md`.
- **Mantenimento:** chi cambia una pagina italiana cambia nella stessa PR anche quella inglese e la sua impronta. `apps/desktop/test/guide.test.ts` lo controlla: una pagina italiana cambiata senza quella inglese, o un'etichetta inglese che le schermate non mostrano, fa fallire il test.

## Immagini

Le immagini non ci sono ancora. Ogni pagina ha i punti dove andranno, scritti come commento HTML, che non si vede:

```markdown
<!-- IMMAGINE: 05-bollette/01-da-smistare.png | La cartella Da_smistare con un PDF appena inserito -->
```

Per mostrarle, la Guida dovrà prima imparare a disegnarle: oggi un `![…](…)` fa fallire il test. Per vederle tutte:

```bash
grep -rn "IMMAGINE:" docs/wiki
```

Nelle immagini, solo dati inventati come quelli degli esempi.
