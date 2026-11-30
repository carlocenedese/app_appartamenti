# Piano 29: stati comuni (schermata 21)

Terzo pezzo dell'ordine di lavoro di `docs/design/CONTESTO-CHAT-FRONTEND.md`. Ramo
`feat/frontend-stati`, da `main` dopo la PR #98. Fonti: Figma «Schermate · Banca Indaco» 21 (chiara e
scura), componenti «Robin · avviso» e «Avviso»; REGOLE-FRONTEND §4 (avvisi, pulsanti tono su tono)
e §7 (5 secondi); `assessWorkspace`, `repairDiverged`, `raiseDataFormat`, `forkVersions`,
`resolveFork` del core.

## Che cosa entra

1. `folder-status.ts`: sopra ogni schermata, un avviso per ogni motivo per cui la cartella è in
   sola lettura (`ReadOnlyCode`), con il tono, un titolo, una riga e al massimo un pulsante:
   «Aggiorna» (va alle Impostazioni), «Aggiorna i dati», «Ripara», «Scegli la versione»,
   «Ricontrolla». La scelta della versione apre il pannello con le versioni e «Tieni questa».
2. `folder-data.ts`: le stesse azioni sul core.
3. `toast.ts`: il messaggio a comparsa dopo un'azione, 5 secondi, senza prendere il fuoco.
4. Impostazioni: nelle build di sviluppo dentro Tauri, il pannello degli aggiornamenti sotto
   «Aspetto», dove porta «Aggiorna».

## Che cosa resta fuori

Gli altri esempi della schermata 21 appartengono alle loro schermate: riapertura dell'annualità
(08), stato vuoto, documento illeggibile e allarme consumi (03), soglie non impostate (18).

## Decisioni

R417 in `docs/progress.md`.
