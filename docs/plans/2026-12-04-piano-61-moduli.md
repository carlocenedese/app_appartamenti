# Piano 61: Moduli

Chiesto da user1 il 4 dicembre 2026 (R453, risposta 2): seconda delle tre schede mancanti. Nessun disegno in Figma.

## Che cosa dà il core

`MODULE_KINDS`, `loadModuleData`, `generateModule`, `moduleFilePath` (sezione 26, R230-R236, R311, R312); `writeModulo` nell'app (R403-R405).

## Che cosa si aggiunge

- Scheda «Moduli»: gli otto moduli, quando servono, l'ultimo già fatto (dal nome del file).
- «Prepara»: inquilino e modello Word scelti, poi solo i dati che le schede non hanno. Il file va nel percorso predefinito, mai sopra un altro.
- `prepareModulo`: che cosa chiede un modello, senza scrivere.

## Che cosa resta fuori

PDF, modelli per lingua e loro cartella, «da firmare», tabella di restituzione dal prospetto, contratto con più inquilini (R234, domande 1, 2, 4, 6, 7, 8): nessuna decisa qui. I dati scritti non si conservano.

## File e test

`modules-data.ts`, `modules.ts`, `documents.ts`, `tauri-store.ts`, `shell-demo.ts`, `trial-folder.ts`, `demo-data.ts`, `bills.css`; `modules.test.ts`.
