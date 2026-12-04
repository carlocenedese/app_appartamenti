# Piano 27: ossatura del front end di Robin

Primo pezzo dell'ordine di lavoro in `docs/design/CONTESTO-CHAT-FRONTEND.md`. Ramo
`feat/frontend-ossatura`, da `main` (dopo la PR #96). Fonti: Figma «Robin · stile master» (componenti
«Barra laterale», «Barra in alto», «Scheda», card «Aspetto» della schermata 18, pagine chiara e
scura), `docs/design/REGOLE-FRONTEND.md` §1–§3 e §6–§7.

## Che cosa entra

1. **Token** (`apps/desktop/src/tokens.css`): tutti i colori di REGOLE §1 come proprietà
   personalizzate (`testo/primario` → `--testo-primario`), chiari su `:root` e scuri su
   `:root[data-theme='dark']`; distanze, raggi, misure e stili dei caratteri. Un test controlla che
   ogni colore chiaro abbia il suo valore scuro.
2. **Tema** (`theme.ts`): scelta `light | dark | system` salvata in `machine-settings.json` (campo
   `theme`, facoltativo; se manca vale Chiaro). «Come il computer» segue `prefers-color-scheme` e
   cambia da solo quando cambia il sistema. Controllo a tre voci della card «Aspetto» (schermata 18),
   con effetto immediato.
3. **Finestra** (R-G1, R-G8): titolo «Robin», `minWidth` 1024, apertura a 1280 × 800.
4. **Ossatura** (`shell.ts`, `shell.css`): barra laterale da 240 px (Home, Da rivedere con contatore,
   Appartamenti, «Banca e fisco», riga dell'account che apre le Impostazioni), barra in alto con il
   selettore dell'appartamento, briciole, nome e schede dell'appartamento. Le pagine sono indirizzi
   `#/…` (`parseRoute`, `routeHash`): non toccano `#primo-avvio` e `#utenze-demo`.

## Che cosa resta fuori

- Le schermate (Home dal piano successivo): l'ossatura consegna un contenitore vuoto.
- `productName` e i nomi dei file di rilascio: `build.yml` e `scripts/release.mjs` contengono
  «App Bollette» nei percorsi; quella PR la approva user1.
- La ricerca (R-G4 senza risposta), «Sincronizzato · …», il selettore dell'anno e dell'annualità, il
  sottotitolo dell'appartamento: il core non dà ancora questi dati o appartengono alle schermate.

## Decisioni

R410–R414 in `docs/progress.md`.

## Verifica

Test happy-dom come `first-run.test.ts`; `pnpm lint`, `pnpm typecheck`, `pnpm test` anche con
`TZ=Pacific/Auckland` e `TZ=America/Los_Angeles`; confronto con Figma a 1440 e a 1024, nei due temi.
