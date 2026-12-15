# Cartelle dei gruppi: cambiare, aggiungere, passare da una all'altra

Data: 15 dicembre 2026. Richiesta di user1 dopo la prova di v0.1.0; scelta di user1: **A, una cartella alla volta**.

## Perché

Oggi ogni computer ricorda una sola cartella del gruppo (`folder` e `userId` in `machine-settings.json`). Se la scelta all'inizio è sbagliata, o la cartella è stata spostata, non c'è un comando per cambiarla: bisogna cancellare il file delle impostazioni. Chi ha appartamenti condivisi con persone diverse, in cartelle diverse, non può tenerle entrambe. user1: «è importante dare la possibilità di aggiungere una seconda cartella nel caso in cui una persona abbia appartamenti condivisi in diverse cartelle e anche la possibilità di cambiarla … se è sbagliata oppure la cartella ha cambiato posizione».

## Obiettivi

1. Più cartelle di gruppo note a questo computer, **una aperta alla volta** (scelta A).
2. Passare da un gruppo all'altro senza toccare file.
3. Aggiungere una cartella: creare un gruppo nuovo o entrare in uno esistente (gli stessi passi del primo avvio).
4. Cambiare la posizione di una cartella spostata, rinominata o su un altro disco, accettando **solo lo stesso gruppo**.
5. Togliere una cartella dall'elenco, senza cancellare nulla dal disco.

## Non obiettivi

- Vista unica di più gruppi (scelta B, scartata): Home, Tasse e stime, IMU e Saldo tra conti restano per gruppo, come oggi.
- Spostare dati o appartamenti da un gruppo all'altro.
- Cancellare `_app` o altri file da una cartella tolta dall'elenco.
- Revocare l'accesso del sistema a una cartella tolta (il permesso di `persisted-scope` non ha revoca; resta come oggi, `docs/rules/disco-app.md`).

## Anti-obiettivi (sarebbe un fallimento anche se funziona)

- Un gruppo aperto per sbaglio al posto di un altro, o un `userId` di un gruppo usato in un altro.
- «Cambia posizione» che accetta una cartella con un altro gruppo, o una cartella vuota su cui poi si crea un gruppo nuovo.
- Percorsi delle cartelle scritti nella cartella condivisa (restano solo in `machine-settings.json` di questo computer).
- Un Robin vecchio che, dopo l'aggiornamento, perde la cartella o «chi sono io».

## Vincoli

- I dati del gruppo non cambiano: `DATA_FORMAT` resta 15. Cambia solo `machine-settings.json` (schema `looseObject`: un Robin vecchio conserva i campi nuovi quando riscrive il file).
- Interfaccia in italiano, nomi dei gruppi e delle persone, mai id. Stati con icona e legenda (regole del 27 novembre).
- `packages/core` resta puro; il lavoro è in `apps/desktop`.
- Su Windows e macOS i percorsi si confrontano in NFC; l'identità di un gruppo è il suo `workspaceId` (`_app/workspace.json`), non il percorso.
- La Guida (`docs/wiki`) si aggiorna con le schermate nuove.

## Approcci considerati

- **A. Una cartella alla volta, elenco nelle impostazioni del computer (scelto da user1).** Un elenco di gruppi noti; quello aperto resta in `folder` e `userId`, così il resto dell'app e un Robin vecchio non cambiano. Passare a un altro gruppo = salvare la sua cartella e il suo `userId`, poi ricaricare la finestra (il riquadro si monta una volta per pagina, `mountFrame` in `main.ts`).
- **B. Tutti i gruppi insieme.** Scartato da user1: Robin dovrebbe leggere più gruppi insieme e decidere dove scrive ogni modifica.
- **A senza elenco** (solo «Cambia cartella» che sostituisce quella salvata): più piccolo, ma non copre la seconda cartella; scartato.

## Disegno

### Impostazioni del computer

`machine-settings.json` aggiunge `groups`: l'elenco dei gruppi noti, ciascuno `{ folder, workspaceId, name, userId }`.

- `folder` e `userId` restano **il gruppo aperto** (come oggi).
- Ogni volta che un gruppo si apre (l'`onReady` del primo avvio), Robin aggiorna o aggiunge la sua voce: chiave **il percorso** (`folder`), con `workspaceId`, `name` (dal gruppo) e `userId` aggiornati. Così un file senza `groups` (oggi) si riempie da solo al primo avvio, senza migrazione a parte.
- Due voci possono avere lo stesso `workspaceId` (una copia della cartella, come una cartella di prova): restano due voci, distinte dal percorso. _(Scelta mia: con la chiave `workspaceId` una copia di prova sostituirebbe la cartella vera.)_
- `setupStep` resta legato al gruppo aperto: cambiare gruppo lo toglie, come oggi `moved()`.

### Impostazioni › «Cartella e utenti» › «Cartelle dei gruppi»

La scheda «Cartella del gruppo» diventa «Cartelle dei gruppi»:

```
Cartelle dei gruppi
● Appartamenti Padova            in uso
  /Users/…/Dropbox/App Bollette · tu sei Elena
  [Cambia posizione]
○ Casa al mare
  /Users/…/Dropbox/Mare · tu sei Elena
  [Apri] [Cambia posizione] [Togli dall'elenco]
[Aggiungi cartella]
Cartella leggibile e scrivibile · formato dei dati 15   (riga di stato di oggi, del gruppo in uso)
```

- **Apri**: salva cartella e `userId` della voce come gruppo aperto e ricarica la finestra. All'avvio Robin apre la cartella come oggi (controlli, «Sola lettura», «Non trovo la cartella»). Se quel `userId` non è tra le persone del gruppo, chiede «Chi sei?» come oggi.
- **Aggiungi cartella**: apre la scelta della cartella del primo avvio (`first-run-other`, piano 85: «Scegli la cartella del gruppo», con il collegamento «Crea il gruppo» e «Indietro» che torna al gruppo di prima). Il gruppo scelto o creato diventa quello aperto e entra nell'elenco.
- **Cambia posizione**: finestra di scelta della cartella; Robin legge `_app/workspace.json` della cartella scelta e la accetta solo se il `workspaceId` è quello della voce. Altrimenti, senza salvare nulla:
  - un altro gruppo: «Questa cartella contiene un altro gruppo («Nome»). Scegli la cartella di «Nome della voce».»
  - nessun gruppo: «Questa cartella non contiene un gruppo di Robin. Scegli la cartella spostata di «Nome della voce».»
  - non leggibile: il messaggio di oggi di «Non trovo la cartella».
    Accettata: aggiorna il percorso della voce; se è il gruppo aperto aggiorna anche `folder` e ricarica la finestra.
- **Togli dall'elenco**: solo per un gruppo non aperto; chiede conferma («Robin dimentica questa cartella su questo computer. I file restano dove sono.»). Il gruppo aperto non si toglie: si apre prima un altro.
- Il pulsante «Aggiungi cartella» c'è anche con un solo gruppo; «Apri» e «Togli» solo con più di uno.

### Selettore del gruppo nella barra laterale

Con più di un gruppo nell'elenco, sotto il marchio della barra laterale compare il nome del gruppo aperto con un menu dei gruppi noti (stessa veste dei selettori in alto, regola del 27 novembre: menu ⋯/selettori). Sceglierne un altro = «Apri». Con la barra solo icone o nascosta il selettore non si vede: resta Impostazioni. _(Scelta mia: posizione e forma; da rivedere in Figma se user1 vuole.)_

### «Non trovo la cartella di Robin»

Oggi: «Scegli un'altra cartella» e «Riprova». Aggiunte:

- **«Cerca la cartella spostata»**: come «Cambia posizione» per il gruppo salvato (solo lo stesso gruppo).
- Con altri gruppi nell'elenco, una riga per ciascuno: «Apri «Nome»».

«Scegli un'altra cartella» resta com'è (entrare in un gruppo esistente).

### Cartella sbagliata all'inizio

Si fa con quanto sopra: «Aggiungi cartella» per la giusta, poi «Togli dall'elenco» per la sbagliata. Robin non cancella la sottocartella `_app` che aveva creato; la Guida dice come toglierla a mano se la cartella non doveva diventare un gruppo.

## Casi decisi dopo la lettura del costruttore (scelte mie)

1. **«Cerca la cartella spostata» senza voce nell'elenco** (un file di prima, il gruppo mai aperto dopo l'aggiornamento: nessun `workspaceId` salvato). Robin accetta una cartella che contiene un gruppo, ma prima chiede conferma con il nome trovato: «Ho trovato il gruppo «Nome». È la cartella spostata?». Una cartella senza gruppo resta rifiutata.
2. **Il percorso scelto è già un'altra voce** (per esempio la copia di prova): rifiutato senza salvare, «Questa cartella è già nell'elenco come «Nome»: aprila da lì.».
3. **«Chi sei?» dopo «Apri»**: la voce segue sempre quello che `onReady` riceve; il `userId` scelto o creato sostituisce quello della voce di quella cartella, mai di un'altra.
4. **Nome del gruppo**: letto da `_app/workspace.json` (`name`) ogni volta che il gruppo si apre e salvato nella voce; per i gruppi non aperti si mostra l'ultimo nome salvato.
5. **«Apri» controlla prima**: legge `_app/workspace.json` della cartella della voce; se non si raggiunge o il `workspaceId` è diverso, dice perché in Impostazioni e non cambia il gruppo aperto. Solo se va bene salva e ricarica.
6. **Il selettore nella barra laterale** è in questo lavoro, come ultimo passo; la veste si potrà rivedere in Figma dopo.

## Lasciato a chi costruisce

- Nomi interni di funzioni e file; forma esatta del menu nella barra laterale con i componenti esistenti.
- Come la finestra di scelta della cartella e la lettura di `workspace.json` si condividono tra «Cambia posizione» e «Cerca la cartella spostata».
- Test: impostazioni (lettura, voce aggiornata all'apertura, copia con lo stesso `workspaceId`), «Cambia posizione» (stesso gruppo, altro gruppo, vuota, illeggibile), «Togli», selettore, «Non trovo la cartella»; tutto con `TZ` diversi come ogni test.
