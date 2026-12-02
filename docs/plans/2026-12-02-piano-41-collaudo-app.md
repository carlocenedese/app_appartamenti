# Piano 41 · Collaudo di tutta l'app (2 dicembre 2026)

Tre agenti hanno provato nel browser, con i dati inventati, tutte le schermate fatte finora (cornice, Home, Appartamenti, Da rivedere, Movimenti, Notifiche, schede 06–09), a 1440 e 1024, in chiaro e in scuro. user1: «Sì, correggi», vocabolario unico dei segni «sì», dati inventati coerenti «sì», bollette negative accettate, nessun tetto agli importi. Registro R431 (difetti), R432 (segni), R433 (dati inventati).

Tre giri, uno dopo l'altro, ciascuno con il suo ramo e la sua PR.

## A · Difetti (ramo `fix/collaudo-app`)

Medi, con i passi del collaudatore:

1. **Campo in errore senza fuoco visibile** (tutti i moduli). Importo «abc», Tab, Maiusc+Tab: resta solo il bordo rosso. Atteso: bordo rosso e anello del fuoco insieme, in chiaro e in scuro.
2. **«Escludi con motivo» che non esclude niente** parla nel messaggio a comparsa col pettirosso contento e perde le selezioni. Atteso: errore nella pagina, selezioni tenute, fuoco sul pulsante.
3. **Riga viola sotto il contenuto** dopo ogni cambio di pagina: è l'anello del fuoco di `main`. Atteso: nessun anello su `main`.
4. **«Salta per ora» con un solo documento** ridisegna lo stesso documento vuoto. Atteso: pulsante spento; con più documenti quello che si è scritto resta quando si torna sul documento.
5. **«Effetto della conferma» non si chiude** e non dice di quale bonifico parla. Atteso: «Annulla», Esc, il bonifico nominato, la riga evidenziata, il fuoco che torna su «Scegli i mesi».
6. **Errori lontani dal pulsante**: «Conferma la proposta» (errore sopra la tabella) e «Annulla» delle Notifiche (errore sopra la lista). Atteso: accanto al pulsante.
7. **Appartamenti, vista Tabella, a 1024**: scorre di lato e la colonna «Apri» è nascosta. Atteso: ci sta.
8. **Appartamento inesistente**: il selettore in alto è vuoto. Atteso: «Tutti gli appartamenti».
9. **Condominio, Moduli, Excel, Storico vuoti.** Atteso: una riga che dice che la scheda non c'è ancora, come le pagine della barra laterale.
10. **Dal Conguaglio alle Bollette**: «Vedi le bollette di Marco» e le righe per tipologia aprono le Bollette del periodo in corso, senza filtro. Atteso: i collegamenti ci sono solo quando le Bollette mostrano lo stesso periodo, e il testo è «Vedi le bollette» (le Bollette non hanno un filtro per inquilino).
11. **Card della Home «Conguaglio 2025-26»** apre il periodo ricordato. Atteso: il periodo che nomina (`#/appartamenti/<id>/conguaglio/<periodo>`: l'indirizzo vince una volta, poi resta la scelta fatta nella scheda).

Bassi: fuoco tagliato sulle righe delle tipologie del Conguaglio; indirizzo sbagliato che mostra la Home tenendo l'indirizzo; «Fine del periodo» prima dell'inizio segnalata solo alla conferma; alla conferma il fuoco sul primo errore a schermo; documento senza PDF messo da parte senza messaggio; le due schede di Da rivedere con la stessa testata; caselle dei Movimenti in un bersaglio di 32 px; a 1024 i bollini di stato che vanno a capo; titolo del pannello «Segna un saldo» col nome del periodo.

Fuori: i filtri delle Bollette senza «Tipologia:» e «Stato:» dopo la scelta; «non si salva» detto uguale in tutta la versione di sviluppo; la nota degli Appartamenti che rimanda a Impostazioni › Appartamenti e regole (schermata 18); a 1024 il numero della bolletta che va a capo; «seleziona tutti» nei Movimenti; il rifiuto di «Abbina» sopra la tabella; l'ordine delle righe diverso tra Affitti e Inquilini; card e tabella degli Appartamenti che scrivono il periodo in due modi; la legenda a sinistra della «i»; il titolo della finestra; «Apri le scadenze» (la pagina 15 non c'è ancora). Le domande per user1 sono nel registro.

## B · Vocabolario dei segni (ramo `feat/segni-unici`)

Un modulo solo con il significato di ogni segno; REGOLE-FRONTEND «Stati» esteso con la spunta tenue e il «—»; nessuna legenda con due voci dallo stesso segno; un test per tutte le legende. Le schermate Figma 04, 06, 07 e 09 cambiano di conseguenza: annotato in R432 per la chat della grafica.

## C · Dati inventati coerenti (ramo `chore/demo-coerente`)

Un elenco di inquilini per appartamento (nomi, posti, affitto, forfait, presenze) e un solo «oggi»; Affitti, Bollette, Conguaglio e Inquilini ne derivano; gli Inquilini passano da `tenantsView`.
