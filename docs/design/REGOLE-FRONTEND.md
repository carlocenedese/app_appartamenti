# Robin · regole per costruire il front end (29 novembre 2026)

Queste regole valgono per chi scrive l'interfaccia in `apps/desktop`. La fonte è il file Figma «Robin · stile master» (https://www.figma.com/design/opA0ze2GoaeMdNWvWKNuvI):

- pagina **Schermate · Banca Indaco chiaro**: 52 schermate, tema chiaro;
- pagina **Schermate · Banca Indaco scuro**: le stesse 52, tema scuro;
- pagina **Componenti**: i pezzi riusati;
- pagina **Banca moderna · Indaco**: la guida di stile, chiara e scura.

Cosa mostra ogni schermata e a quale sezione della specifica risponde è in `schermate/README.md`. Quello che il front end chiede al core è in `RICHIESTE-AL-BACKEND.md`. Se una schermata e questo documento non coincidono, vale la schermata e questo documento va corretto.

## 1. Token

Nel codice non si scrive mai un colore, una distanza o un raggio a mano: si usa il token. I nomi sono quelli delle variabili Figma; in CSS diventano proprietà personalizzate (`testo/primario` → `--testo-primario`).

### Colori (chiaro | scuro)

| Token                                        | Chiaro                            | Scuro                             | Uso                                                           |
| -------------------------------------------- | --------------------------------- | --------------------------------- | ------------------------------------------------------------- |
| `neutri/fondo`                               | `#F5F6F8`                         | `#0B1220`                         | fondo della pagina                                            |
| `neutri/superficie`                          | `#FFFFFF`                         | `#141C2E`                         | card, tabelle, campi, finestre                                |
| `neutri/incavo`                              | `#F0F2F5`                         | `#1A2438`                         | intestazione di tabella, riga del totale, avviso neutro       |
| `neutri/filo`                                | `#E4E7EC`                         | `#243049`                         | bordi e separatori                                            |
| `neutri/filo-forte`                          | `#C9CED8`                         | `#3A4868`                         | bordo dei campi e dei pulsanti a contorno                     |
| `testo/primario`                             | `#101828`                         | `#E6E9F0`                         | testo                                                         |
| `testo/secondario`                           | `#556070`                         | `#9BA5B8`                         | testo di aiuto, intestazioni di colonna, icone delle azioni   |
| `testo/collegamento`                         | `#4338CA`                         | `#A5ABFF`                         | collegamenti, pulsanti Testo e Secondario                     |
| `accento/base` · `sopra` · `premuto`         | `#4338CA` · `#3B31B2` · `#3730A3` | `#8E95FF` · `#9CA2FF` · `#A9AEFF` | pulsante Primario                                             |
| `accento/su`                                 | `#FFFFFF`                         | `#0B1220`                         | testo e icona sul Primario                                    |
| `secondario/tenue` · `tenue-sopra`           | `#E3E4F6` · `#D5D7F1`             | `#27325F` · `#303D73`             | fondo del pulsante Secondario, e col mouse sopra              |
| `barra/fondo`                                | `#E9EAF7`                         | `#070C16`                         | barra laterale                                                |
| `barra/attiva` · `attiva-testo`              | `#D9DBF3` · `#3730A3`             | `#1A2440` · `#FFFFFF`             | voce attiva                                                   |
| `barra/contatore` · `su-contatore`           | `#4338CA` · `#FFFFFF`             | `#8E95FF` · `#0B1220`             | pallino col numero                                            |
| `avviso/fondo` · `testo`                     | `#101828` · `#FFFFFF`             | `#E6E9F0` · `#0B1220`             | messaggio a comparsa                                          |
| `pericolo/base` · `sopra` · `su`             | `#C4271F` · `#AC221B` · `#FFFFFF` | `#F0635A` · `#F2766E` · `#0B1220` | pulsante Pericolo                                             |
| `stato/in-regola/testo` · `pieno` · `fondo`  | `#16653F` · `#1F8A54` · `#E7F4EC` | `#7BD3A2` · `#4CC38A` · `#12301F` | verde                                                         |
| `stato/da-fare/testo` · `pieno` · `fondo`    | `#7A4B00` · `#C98500` · `#FBF0D9` | `#F2C66D` · `#E6B24A` · `#332811` | giallo                                                        |
| `stato/in-ritardo/testo` · `pieno` · `fondo` | `#A3201A` · `#C4271F` · `#FBE7E5` | `#FF8A80` · `#F0635A` · `#3A1917` | rosso                                                         |
| `stato/rimborso/testo` · `pieno` · `fondo`   | `#3F4A5C` · `#56627A` · `#ECEEF2` | `#B7C2D6` · `#8E9BB5` · `#1F283A` | grigio-blu                                                    |
| `fuoco`                                      | `#4338CA`                         | `#A5ABFF`                         | anello del fuoco da tastiera                                  |
| `simbolo/inchiostro` · `accento`             | `#4338CA` · `#E05A38`             | `#8E95FF` · `#C43917`             | pettirosso                                                    |
| `illustrazione/fondo`                        | `#FFFFFF`                         | `#FFFFFF`                         | fondo delle illustrazioni del benvenuto (uguale nei due temi) |

Categorie (tondo con icona: fondo | segno):

| Categoria  | Chiaro                | Scuro                 |
| ---------- | --------------------- | --------------------- |
| luce       | `#EDE9FE` · `#6D28D9` | `#2A2346` · `#C4B5FD` |
| gas        | `#DDF3F1` · `#0F766E` | `#12302D` · `#5EEAD4` |
| acqua      | `#E0ECFF` · `#1D4ED8` | `#16254A` · `#93C5FD` |
| internet   | `#FCE7F3` · `#BE185D` | `#3A1830` · `#F9A8D4` |
| TARI       | `#F1ECE2` · `#6B5B3E` | `#2E2A22` · `#D6C7A8` |
| condominio | `#EEF0F3` · `#475467` | `#262B33` · `#CBD5E1` |
| affitto    | `#E8EAFD` · `#3730A3` | `#23264A` · `#A5B4FC` |
| banca      | `#E6F1F7` · `#0B5C8A` | `#11293A` · `#7DD3FC` |
| imposte    | `#F3EEE7` · `#7A4B12` | `#33281A` · `#E8C08A` |

Grafico dello Storico: incassi affitto `#3730A3` | `#A5B4FC`, incassi bollette `#A5B4FC` | `#4F46E5`; costi bollette `#1E293B` | `#E2E8F0`, condominio `#475569` | `#94A3B8`, imposte `#94A3B8` | `#475569`, straordinarie `#CBD5E1` | `#334155`.

### Misure

- Distanze: solo 0, 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64.
- Raggi: piccolo 8, medio 10, grande e card 14, pulsante 24 (a pillola), categoria tondo.
- Pagina: margine laterale 32, sopra e sotto 20, tra le sezioni 22. Card: margine interno 16. Righe di elenco: 12 sopra e sotto.
- Barra laterale larga 240, voce alta 36; una voce che non sta in una riga va a capo e la sua riga cresce, non si taglia mai. Campo alto 44. Pulsante alto 44 (grande) o 36 (piccolo), margine laterale 20 o 14.
- Ombre: nessuna sulle card ferme (bordo `neutri/filo` da 1 px). L'ombra compare solo sulle card cliccabili al passaggio del mouse, sui menu, sui suggerimenti e sulle finestre.

### Caratteri

Il carattere di sistema, nessun file di caratteri nel pacchetto e niente caricato da rete (scelta di user1 del 30 novembre 2026: così non serve nessuna licenza). In Figma le schermate restano in Inter, che fa da segnaposto: SF Pro è un carattere locale del Mac e gli strumenti che modificano il file non lo sanno impaginare. Inter e SF Pro hanno misure vicine; le larghezze vanno comunque ricontrollate nell'app vera.

```css
font-family:
  system-ui,
  -apple-system,
  'Segoe UI',
  sans-serif;
font-variant-numeric: tabular-nums; /* importi, date, colonne di cifre */
```

Su macOS esce SF Pro, su Windows Segoe UI: l'app si vede un po' diversa sui due sistemi, ed è voluto. Cifre tabellari negli importi e nelle date.

| Stile                                | px                      | Peso            |
| ------------------------------------ | ----------------------- | --------------- |
| Titolo 1                             | 28                      | 600             |
| Titolo 3 (nome dell'appartamento)    | 20                      | 600             |
| Titolo 2 (titolo di sezione)         | 18                      | 600             |
| Cifra grande                         | 52                      | 600             |
| Cifra                                | 24                      | 600             |
| Corpo                                | 15                      | 400 (forte 600) |
| Voce                                 | 14,5                    | 500             |
| Piccolo                              | 12,5                    | 400             |
| Sovratitolo, intestazione di colonna | 12, maiuscolo, spaziato | 600             |
| Pulsante                             | 15                      | 600             |

## 2. Tema chiaro e scuro

- I due temi cambiano solo i valori dei token: nessun componente ha regole sue per lo scuro.
- La scelta sta in **Impostazioni · Lingua e aspetto**, card «Aspetto», controllo a tre voci **Chiaro | Scuro | Come il computer** (schermata 18); «Come il computer» segue il tema di macOS o Windows (`prefers-color-scheme`). Vale per questo computer, non per il gruppo.
- Il cambio è immediato, senza riavvio (così dice il testo della card).
- Contrasto da rispettare in entrambi i temi: testo almeno 4,5:1 sul suo fondo; icone, fili dei campi e anello del fuoco almeno 3:1.
- Le illustrazioni del benvenuto (01-1…01-5) hanno colori fissi e restano uguali nei due temi.

## 3. Struttura della finestra

- Larghezza minima 1024 px (richiesta R-G8). Le schermate sono disegnate a 1440 e si stringono fino a 1024; a 1024 la barra laterale piena diventa a sole icone da sola, senza cambiare la scelta salvata: allargando la finestra torna piena (piano 85, R510, al posto di R478). Chi la usa la riduce, la nasconde o la riapre con il pulsante o con ⌃⌘S (Mac) e Ctrl \ (Windows). Esempi in `schermate/larghezza-1024`.
- Barra laterale a sinistra: Home, Da rivedere (con contatore), Appartamenti; sotto «Banca e fisco»: Scadenze e pagamenti, Saldo tra conti, Tasse e stime. In fondo la riga dell'account (nome, «Sincronizzato · …») con l'icona delle regolazioni: apre le Impostazioni.
- Barra in alto: selettore dell'appartamento (e dell'anno dove serve), ricerca con Ctrl K.
- Dentro un appartamento: briciole, nome, schede (Affitti e pagamenti, Bollette, Conguaglio, Inquilini, Condominio, Moduli, Excel, Storico), selettore dell'annualità.
- Scorrere in verticale va bene: niente colonne laterali messe solo per evitare lo scorrimento, niente cifre ripetute.

## 4. Componenti

### Pulsanti

- **Primario** (pieno indaco): uno solo per schermata. Una finestra aperta sopra la pagina conta per sé.
- **Secondario** (fondo `secondario/tenue`, testo `testo/collegamento`): azioni di pari peso accanto al Primario o dentro le card. È l'unico stile secondario (R601 (1)): niente pulsanti a contorno al suo posto.
- **Contorno**: solo le frecce tonde ‹ › tra i documenti di «Da rivedere» (R601 (1)). **Testo**: azioni minori nelle righe. **Pericolo**: solo per cancellare.
- **Tono** (Attenzione, Problema, Tutto bene): solo per Secondario e Testo piccoli dentro un avviso a fascia dello stesso colore. Testo `stato/…/testo`; fondo del Secondario `stato/…/pieno` al 16% (26% col mouse sopra, 32% premuto); il Testo ha fondo solo col mouse sopra (14%) e premuto (20%).
- Stati di ogni pulsante: normale, mouse sopra, premuto (scala 0,98), fuoco da tastiera (anello 2 px `fuoco` a 2 px di distanza), disattivato (opacità 42%).
- **Pulsante icona** (componente): Semplice piccolo (32 px, icona 18 px, `testo/secondario`). Ogni pulsante a sola icona ha un nome per i lettori di schermo e un suggerimento al passaggio del mouse.
- **Icone d'azione** (R601 (4)): quando c'è un'icona chiara, un'azione è un'icona con il suggerimento della casa (`iconAction`: matita «Modifica», cestino «Togli», PDF, cartella, annulla, €, esporta, più, chiudi, «⋯»), non una parola cliccabile; stessa icona per la stessa azione ovunque. Resta una parola dove l'icona non direbbe che cosa fa (R602, R603, R604 elencano i casi).

### Tabelle

- Intestazione su `neutri/incavo`, in stile Sovratitolo. Righe separate da `neutri/filo`. Riga del totale su `neutri/incavo`.
- Testo a sinistra, importi a destra, colonne di stato e conteggi brevi al centro.
- **Stato: solo icona**, centrata nella colonna. Il titolo della colonna ha una «i» che apre la legenda al passaggio del mouse e al fuoco da tastiera (componenti «Info legenda» e «Suggerimento legenda»). L'icona ha sempre il nome dello stato per i lettori di schermo.
- Una sola azione per riga; le altre nei tre puntini. Niente bollino di stato che ripete quello che dice l'azione.
- Una riga che si apre ha la freccia a destra in fondo alla riga.
- **Azioni di riga** (Scadenze, piano 44): nella cella solo l'azione che il segno chiede, come icona d'azione se ce n'è una chiara, altrimenti come parola (`row-action`, R601 (4); «Segna pagata» è la «€» di `iconAction('markPaid')`, come in «Bollette»: R605); le altre nel menu «⋯» in fondo alla riga (`rowMenu` in `payables.ts`: Esc chiude, frecce su e giù, l'elenco è `fixed` perché il riquadro della tabella scorre). Una riga senza azioni non ha «⋯».

### Stati

Una forma per significato, mai il colore da solo, e lo stesso significato in tutte le schermate (R432, `apps/desktop/src/signs.ts`):

| Segno                          | Significato                                                              | Stati che lo usano                                                                                                                                          |
| ------------------------------ | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Spunta nel tondo               | a posto, niente da fare                                                  | Incassato, Pagata, Saldato, Normale, In regola, Letto con sicurezza, In linea                                                                               |
| Spunta tenue                   | a posto, accanto alla voce principale della riga o con una particolarità | Caparra versata (accanto agli affitti), Versato in più, Cessionario, Differenza confermata                                                                  |
| Mezzo tondo                    | in parte, o diverso dall'atteso                                          | Parziale, Caparra diversa da quella attesa, Importo diverso, Da riconciliare, Discrepanza                                                                   |
| Triangolo                      | tocca a te                                                               | Da verificare, Da controllare, Da confermare, Da classificare, Da escludere, Da incassare, Caparra non impostata, Da fare, In scadenza, Importo da inserire |
| Quadrato con punto esclamativo | in ritardo, o manca                                                      | Non incassato, Caparra non versata, In ritardo                                                                                                              |
| Tondo vuoto                    | si aspetta, niente da fare ora                                           | In attesa di pagamento, Si restituisce con la caparra, Provvisorio, Programmata, In arrivo, In uscita                                                       |
| Freccia indietro               | soldi da restituire                                                      | Da restituire                                                                                                                                               |
| «—»                            | niente da segnare                                                        | Non ancora dovuto, Fuori conguaglio, Uscito, Trattenuta (caparra), Nessuna nota, Dopo l'uscita, Non presente                                                |

- La forma più specifica vince sul triangolo: uno stato che è insieme «diverso dall'atteso» e «tocca a te» (Importo diverso, Parziale, Caparra diversa) prende il mezzo tondo.
- «In ritardo» vince su ogni altra forma della stessa voce, come nei livelli della Home: una scadenza passata con un addebito di importo diverso prende il quadrato, e la differenza si legge nella colonna accanto (R436).
- Una legenda ha una sola voce per forma: gli stati che la condividono stanno insieme («Da verificare · Da controllare») e la parola precisa è sul segno, al passaggio del mouse e per i lettori di schermo.
- Il livello di una card o di una riga della Home e degli Appartamenti (in regola, da fare, in ritardo: R415) dice l'urgenza dell'insieme delle cose da fare, non lo stato di una singola voce: una caparra non versata è un quadrato nella sua riga degli Affitti e conta come «da fare» nella card.
- Un nuovo stato prende la forma del suo significato; non si disegnano forme nuove senza aggiornare questa tabella. Fuori dalle tabelle il segno ha accanto la parola.

### Avvisi

- **A fascia** (fondo `stato/…/fondo`, larghi quanto il contenuto): a sinistra il pettirosso «Robin · avviso» da 40 px nel tono dell'avviso (giallo all'erta, rosso preoccupato, verde contento), poi titolo e una riga di testo, a destra al massimo un pulsante tono su tono.
- **Neutro** (fondo `neutri/incavo`, icona «i»): informazioni che non chiedono un'azione urgente.
- **Messaggio a comparsa** (in basso, fondo `avviso/fondo`): conferma di un'azione fatta, col pettirosso contento da 28 px e, quando si può, «Annulla». Non prende il fuoco e va annunciato ai lettori di schermo.
- Sotto i 20 px il pettirosso non si legge: lì si usa il Segno di stato.

### Card

- Bordo `neutri/filo`, raggio 14, niente ombra.
- Card cliccabile: nessun collegamento «Apri»; tutta la card è il bersaglio. Col mouse sopra e col fuoco: bordo indaco e ombra. Le card di una riga hanno la stessa altezza.
- Riquadro riassuntivo: etichetta piccola, cifra da 24 px, sotto al massimo una riga di spiegazione.
- «Riquadro saldo» (Home): componente con saldo di cassa, data dell'ultimo aggiornamento e flusso di cassa degli ultimi 6 mesi.

### Campi

- Etichetta sempre visibile sopra il campo, aiuto sotto. Mai il solo testo segnaposto.
- Obbligatori: «_» dopo l'etichetta e «_ Campo obbligatorio» in fondo al blocco.
- Errore: bordo `pericolo/base` e messaggio sotto il campo che dice cosa correggere.

### Filtri

- Fino a 3 scelte, bottoncini (`chip-toggle`); oltre, un menu (R603, scelta 18). Si contano le scelte possibili del filtro, non quelle presenti nella lista in quel momento: lo stesso filtro non cambia forma con i dati. «Scadenze e pagamenti» ha 3 stati (Da fare · Pagate · Tutte): bottoncini; «Bollette» ha 6 stati: menu.

### Percorsi a passi

- Con la barra dei passi (subentro 14, nuovo appartamento 20): niente «Passo x di y» scritto. Passando il mouse su un passo compare cosa succede lì (componente «Suggerimento passo · subentro»). Si va avanti e indietro con «Indietro» (secondario) e «Avanti» (primario) a parole, come nel primo avvio, e «Annulla» in ogni passo (R601 (2), al posto delle frecce tonde). Al primo passo «Indietro» non c'è.
- Primo avvio 01a–01c (piano 97, R525): «PASSO x DI y · NOME» scritto sopra una barra a segmenti (uno per passo, indaco quelli raggiunti, nascosta ai lettori di schermo perché il testo dice già tutto) e pulsanti «Indietro» e «Avanti» a parole. Il benvenuto (01-1…01-5) ha i pallini, «Salta», «Indietro» e «Avanti».
- «Salva ed esci» sta in alto a destra: un percorso interrotto si riprende dallo stesso passo.

### Caricamento

Una pagina che legge mostra sagome grigie con la forma di quello che arriverà (`placeholder` di home.css; `skeleton` in skeleton.ts per tabella, documento, elenco e testo), subito e ferme: nessuna animazione, nessuna attesa aggiunta prima di disegnare la pagina (R606, scelta di user1 del 21 dicembre 2026, al posto di R577). La frase di caricamento è solo per i lettori di schermo (`role="status"`, nascosta alla vista).

### Barra della selezione

Compare con la prima spunta e prima non occupa spazio. In «Movimenti» sta dopo la tabella e resta sul bordo in basso della finestra, sopra le righe, finché l'elenco continua: la riga appena spuntata, se la barra le compare sopra, viene portata sopra la barra, le altre non si muovono; in fondo all'elenco la barra è sotto l'ultima riga. Il conto è detto da uno stato che c'è già prima della barra, l'errore di un'esclusione sta nella barra, e il messaggio a comparsa sale sopra la barra finché c'è (R606).

### Sezioni che si aprono

Le cose vecchie stanno chiuse: nell'Excel (13) le versioni precedenti sono nella riga «Archivio · N versioni precedenti» e la tabella compare solo aprendola.

## 5. Importi, date, numeri

- Importi sempre con i centesimi: `€ 1.234,56`, `€ 0,00`. Negativi `- € 63,00`, sempre in `stato/in-ritardo/testo`.
- Un totale a cui manca un importo ancora da inserire si scrive «—».
- Card del Saldo tra conti (16): l'importo è in `stato/in-regola/testo` se è zero, in `stato/da-fare/testo` se è maggiore di zero; nessuna icona.
- Frazioni con la barra, ovunque: «4/4», «2/5 saldati», «3/5 inquilini da saldare» (scelta di user1 del 30 novembre 2026).
- Date `gg/mm/aaaa`; mesi a parole nei testi («ottobre 2026»).
- Il front end non calcola: mostra i valori che arrivano dal core, in centesimi interi, e li formatta soltanto.

## 6. Accessibilità e tastiera

- Tutto si raggiunge e si usa da tastiera, nell'ordine in cui si legge. L'anello del fuoco non si toglie mai dai comandi. Sole eccezioni: `main`, che prende il fuoco dopo un cambio di pagina perché la tastiera continui da lì, non lo mostra (non è un comando; R431); allo stesso modo il titolo di ogni schermata del primo avvio (R525).
- Bersagli di almeno 32 px nelle righe e 44 px per le azioni principali.
- Suggerimenti e legende compaiono anche col fuoco da tastiera, non solo col mouse, e si chiudono con Esc.
- Finestre e pannelli: il fuoco entra all'apertura, resta dentro e torna al punto di partenza alla chiusura; Esc chiude.
- Interfaccia e messaggi in italiano; nomi nel codice in inglese. Nessun dato personale nei log.

## 7. Comportamenti confermati da user1 (30 novembre 2026)

Non vengono da una schermata: le ho proposte io e user1 le ha confermate.

- Il messaggio a comparsa sparisce da solo dopo 5 secondi.
- La verifica di un campo parte quando si esce dal campo, non a ogni tasto.
- Animazioni tra 150 e 300 ms, solo su opacità e posizione; con «riduci movimento» attivo nel sistema si spengono.
- Al primo avvio il tema è Chiaro (anche ora che c'è «Come il computer»). La scelta si salva nelle impostazioni locali del computer, non nella cartella condivisa.
- Bersagli di almeno 32 px nelle righe e 44 px per le azioni principali (le misure del componente «Pulsante icona»).

## 8. Da decidere

- **Testi dei suggerimenti sui passi 1, 2 e 3 del subentro:** user1 li tiene «per ora» (30 novembre 2026): provvisori, non definitivi. Il passo 2 ora dice «fino al mese di uscita compreso», come la sezione 17 della specifica.
- **Conguaglio provvisorio di chi esce:** per i mesi di cui la bolletta non è ancora arrivata, Robin stima o lascia fuori? Nella 14.2 ci sono solo le bollette, con la nota che una bolletta tardiva si chiede a parte. È una regola di calcolo: decide user1.

## 9. Cosa non è ancora disegnato

- Gli stati di caricamento e di errore di ogni singola schermata. Ci sono il modello e due esempi sulla Home: 02c (caricamento, blocchi grigi al posto di testi e cifre) e 02d (cartella non raggiungibile), più gli stati della 21. Le altre schermate seguono lo stesso modello.
- I passi 2–5 di «Inizia da zero» e la fine di quel percorso.
- Il prototipo cliccabile esiste solo per le schermate chiare.
- La pagina scura è una copia di quella chiara: dopo ogni giro di modifiche alle schermate chiare va rigenerata (ultima volta il 30 novembre 2026, 52 schermate, confronto nodo per nodo senza differenze).
