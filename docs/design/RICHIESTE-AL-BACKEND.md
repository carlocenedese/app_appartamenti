# Richieste dalla chat grafica al back-end

Formato di ogni voce:

## R-G1 Titolo breve
- Vorrei: ...
- Perché: ...
- Priorità: alta/media/bassa
- Risposta del coordinatore: (Fattibile / Fattibile con modifiche / Non fattibile) + motivo

## R-G1 Il nome dell'app è Robin
- Vorrei: che il nome mostrato all'utente sia «Robin» al posto di «Bollette» (titolo della finestra, nome del pacchetto desktop, intestazioni di PDF ed Excel). I nomi interni nel codice possono restare come sono.
- Perché: decisione di user1 del 18 novembre 2026; il marchio è il pettirosso (robin). Le linee guida sono in `docs/design/branding/index.html`, tag `design-vesti-robin-v1`.
- Priorità: media
- Risposta del coordinatore:

## R-G2 Entrate e uscite per mese, per appartamento
- Vorrei: per ogni appartamento, il totale delle entrate e delle uscite riconciliate di ciascuno degli ultimi sei mesi, più il saldo di cassa a fine mese.
- Perché: la veste «Banca moderna» mostra un grafico del flusso di cassa e una linea di andamento per appartamento. In `docs/design/vesti/` sono disegnati come esempio, non come dato.
- Priorità: bassa
- Risposta del coordinatore:

## R-G3 Livelli del cruscotto
- Vorrei: sapere quando un appartamento è «a posto», «da fare» o «scaduto» (soglie e ordine dei codici del cruscotto).
- Perché: tutte le vesti mostrano tre livelli con forma e colore; `STATO-BACKEND.md` dice che non sono decisi. La variante «Sorbetto» di Bollino discreto funziona anche senza livelli.
- Priorità: media
- Risposta del coordinatore:
