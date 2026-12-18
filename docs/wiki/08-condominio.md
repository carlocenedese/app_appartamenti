<!-- ARGOMENTO: Proprietà e tasse -->

# Condominio

Qui tieni le rate del condominio di un appartamento, il preventivo e il consuntivo dell'amministratore. Robin controlla che ogni rata trovi il suo addebito nell'estratto conto.

La scheda «Condominio» è una delle sezioni di ogni appartamento: aprila da «Appartamenti», scegli l'appartamento e premi «Condominio» nella riga delle sezioni. Dalla Home arrivi anche con «Apri il condominio».

## Cosa vedi nella scheda

In alto c'è il selettore «Esercizio» (per esempio «Esercizio 2026-27») con le date da – a dell'esercizio, e a destra i pulsanti «Aggiungi rata» e «Aggiungi documento».

Sotto trovi tre riquadri:

- «Totale dell’unità»: il totale del preventivo o del consuntivo dell'esercizio;
- «Quota conduttore»: la parte che spetta agli inquilini, se il documento la dice;
- «Proprietà»: la parte che resta alla proprietà.

Se il documento non dà una cifra, il riquadro dice «il documento non la dà» e mostra «—».

Poi c'è la tabella «Rate dell’esercizio», con una riga per ogni rata e il «Totale» in fondo:

| Colonna          | Cosa dice                                                        |
| ---------------- | ---------------------------------------------------------------- |
| Rata             | «1ª rata», «2ª rata»… oppure «Straordinaria», con i mesi coperti |
| Scadenza         | il giorno di scadenza                                            |
| Importo rata     | l'importo della rata                                             |
| di cui proprietà | la quota che resta alla proprietà                                |
| Conguaglio       | il conguaglio dell'anno prima, un credito è in rosso             |
| Addebito atteso  | quanto Robin si aspetta di trovare nell'estratto conto           |
| Stato            | un segno, con la legenda al passaggio del mouse                  |

Le colonne «di cui proprietà» e «Conguaglio» compaiono solo se almeno una rata ha un valore.

Gli stati di una rata sono: «Pagata», «Importo diverso», «Da verificare», «Addebitata due volte», «Scaduta senza addebito» e «In programma». Una rata entra nel conguaglio quando il suo addebito è nell'estratto conto.

Sotto la tabella, «Dettagli voce per voce» elenca le voci del documento, ciascuna con la sua quota conduttore. In fondo ci sono due riquadri: «Amministratore» (nome e recapiti, se sono nella rubrica) e «Consuntivo» dell'esercizio.

## Aggiungere una rata

Quando serve: l'amministratore ti ha mandato il piano delle rate dell'esercizio.

1. Apri la scheda «Condominio» dell'appartamento.
2. Premi «Aggiungi rata».
3. Scrivi l'«Esercizio» (per esempio 2026-27, oppure 2026 se comincia nel 2026).
4. Scegli il «Genere»: «Ordinaria» oppure «Straordinaria, tutta della proprietà».
5. Scegli le «Rate nell’anno» e «Quale rata» è questa.
6. Scrivi la «Scadenza» (gg/mm/aaaa).
7. Scrivi l'«Importo rata», senza il conguaglio dell'anno prima.
8. Scrivi la «Quota della proprietà nell’anno»: è il totale dell'anno, uguale in ogni rata dell'esercizio. Può essere anche 0,00.
9. Se serve, scrivi il «Conguaglio dell’anno prima»: con il meno se è un credito.
10. Premi «Aggiungi rata».

Esempio: prima di tre rate dell'esercizio 2025-26, scadenza 10/10/2025, importo 150,00 €, quota della proprietà 18,00 €, conguaglio dell'anno prima 48,00 €. Robin calcola i mesi coperti dalla rata e si aspetta un addebito di 198,00 €.

Cosa succede dopo: la rata compare nella tabella, e la scheda passa all'esercizio che hai scritto. Il messaggio dice «Rata aggiunta. Si annulla da Cronologia.» (vedi [Annullare e riparare](13-annullare-e-riparare.md)). Se la quota della proprietà o il numero di rate non sono uguali a quelli delle altre rate dell'esercizio, il messaggio lo dice: finché non lo sono, il conguaglio non si calcola.

Se il pulsante «Aggiungi rata» non c'è, manca il mese in cui comincia l'esercizio del condominio: lo scrivi nei dati dell'appartamento, con «Modifica» (vedi [Appartamenti e utenze](02-appartamenti-e-utenze.md)).

## Aggiungere il preventivo o il consuntivo

Quando serve: l'amministratore ti manda il preventivo o il consuntivo dell'esercizio.

1. Apri la scheda «Condominio».
2. Premi «Aggiungi documento».
3. Scegli il «Documento»: «Preventivo» o «Consuntivo».
4. Scrivi l'«Esercizio», il «Totale dell’unità» (come 1.240,00) e, se il documento la dà, la «Quota conduttore».
5. Premi «Aggiungi documento».

Cosa succede dopo: i tre riquadri in alto si aggiornano. Nel riquadro «Consuntivo», quando ci sono sia il preventivo sia il consuntivo, vedi la «Differenza col preventivo» e la quota conduttore. Robin dice solo a chi va la differenza, secondo la regola scritta nell'appartamento («al proprietario» o «agli inquilini»): qui non scrive nulla.

## Controllare una rata

Quando serve: vuoi sapere se una rata è stata addebitata.

1. Apri la scheda «Condominio» e scegli l'«Esercizio».
2. Guarda la colonna «Stato» della rata.

Cosa succede dopo: una rata «Scaduta senza addebito» o «Addebitata due volte» compare anche tra le cose da fare della Home. Se un recupero dagli inquilini supera la spesa da cui viene, la scheda lo scrive sotto la tabella: «Un recupero dagli inquilini supera la spesa da cui viene: va corretto.»

## Spese da recuperare

Una spesa pagata dalla proprietà che gli inquilini devono rimborsare. Il recupero entra nel conguaglio solo quando la spesa è pagata.

Questa operazione oggi non ha una schermata dedicata nella scheda «Condominio»: chiedi a chi gestisce Robin. La Home e la chiusura del conguaglio ti dicono quando un recupero aspetta il pagamento.

<!-- IMMAGINE: 08-condominio/01-rata.png | La scheda Condominio con la tabella delle rate -->

## Voci correlate

- [Appartamenti e utenze](02-appartamenti-e-utenze.md)
- [Scadenze e tasse](09-tasse-e-scadenze.md)
- [Conguaglio ed Excel](10-conguaglio-ed-excel.md)
