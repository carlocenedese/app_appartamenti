<!-- ARGOMENTO: Settlement and documents -->
<!-- FONTE: 947bdc5ecac25e68 -->

# Settlement and Excel

The settlement (settlement of expenses) compares, for each tenant, the expenses of the period with what they have paid. Here you see the calculation, close it, mark it as sent and record the balance payments, and prepare the Excel files.

The settlement is in the «Settlement» section of every apartment, the Excel files in the «Excel» section. The period (for example «Lease year 2025-26») starts in the month written in the apartment's data; you choose it from the «Period» selector.

## Look at the settlement

When: you want to know how much each tenant owes.

1. Open «Apartments», choose the apartment and press «Settlement».
2. Choose the «Period».
3. Read the boxes at the top: «Costs of the period» (or «Costs of the lease year»), «Flat-rate contribution received», «Difference» (costs minus flat-rate contribution received), «To receive» and «To refund».
4. Below, the «Tenants» table has one row for each of them: «Due», «Paid», «Remaining» and «Status». Press a row to open the details: months of stay, «Share of costs», «Flat-rate contribution received», the «See the bills» link and, if the tenant still has something to record, the € icon («Mark as paid in full»), which opens «Record a balance payment» already on that tenant.

The statuses are «Paid in full», «Partial», «To receive» (the tenant still has to pay), «Overpaid», «To refund» and «To refund with the deposit». The «—» in the total of the remaining amounts is intended: remaining amounts are not added up. The total of «Due» is «—» too: the same figure is already in the «Difference» box.

Further down you find «Bills included, by type» and the «Message to the tenants», ready to send: «Copy the text» copies it, «Save as .txt» saves it. The text of the message stays in Italian, because the tenants read it. You do the sending yourself.

Only the items found in the bank statement go into the settlement. You mark «Paid in full» yourself.

While there are items waiting (for example a bill not debited yet) the calculation is provisional: a note at the top says «Provisional settlement: the period is not closed yet.» with the number of items waiting.

The Home tells you when there is something to do on the settlement (see [Home, Search, Past periods and Settings](15-home-ricerca-storico.md)).

<!-- IMMAGINE: 10-conguaglio/01-cruscotto.png | La scheda Conguaglio con i riquadri e la tabella degli inquilini -->

## A lease year across two contracts

When a contract ends in the middle of a lease year and the new one starts straight after (or a few months later), the lease year has a single settlement, with the months of both contracts, as long as the tenants stay the same. If the tenants change when the contract changes (someone leaves or moves in in exactly that month), the lease year is split into two periods, one for each part, and you find both in the «Period» selector. The same applies to a quarter or a half year.

Example: «Appartamento A», lease year from October, a 3+2 until `03/2027` and a 4+4 from `04/2027`.

- Inquilino Uno and Inquilino Due live there in March and in April: there is a single period, «Lease year 2026-27», from October to September.
- Inquilino Due leaves in March: there are «Lease year 2026-27, until March» (from October to March) and «Lease year 2026-27, from April» (from April to September). Each is closed on its own and has its own Excel; closing the first does not close the second.

Robin looks at who is there in the last month of the old contract and in the first month of the new one. A stay without a **Last month** ends with its contract: you tick whoever stays in **Who stays** when you press **New contract** (they are all ticked already), and Robin carries them into the new contract from `04/2027`; whoever is not ticked Robin counts as having left, and it splits the lease year. In «Bills» the two parts are also shown together, under «Lease year 2026-27».

If months without a contract are left between the two contracts, they belong to the single period; if the lease year is split, they belong to the part before (for example «until May» if the new contract starts in June). A part of one month only is called, for example, «April only».

A stay, a contract or an undo from History that would change the months of a period already closed, or one with a recovery of expenses, is not saved («With these months a closed period, or one with a recovery, would change.»). From the apartment's **Edit**, **Add tenant**, a tenant's **Edit**, **Record a tenant change** and **New contract**, however, the panel lets you choose the new period of the recovery, which is saved together with the change (see [Tenants and contracts](03-inquilini-e-contratti.md)). A closed period that gets longer can be changed after reopening it. If the closed period, reopened or not, is split and one of the parts has exactly its months (for example the lease year closed from October to March that becomes «2026-27, until March»), the closing moves to that part in the same change: same months, same amounts, only the name changes; the recoveries of the period follow it, and «Undo» puts everything back as it was. The Excel file already made keeps its old name. A split that cuts through the closed months, or a closed part that would join the other one, is not saved, not even when reopened.

## Close the settlement

When: the period is over (its last month has passed) and all the payments have arrived. On a period still in progress the button is not there.

1. Open «Settlement» and choose the «Period».
2. Press «Close the settlement».
3. Read the confirmation «Close the settlement · Lease year 2025-26?». It says that the amounts will not change any more, that the stays, contracts, bills, instalments and payments of the period can no longer be changed (the deposit can), that what comes later goes into the supplementary settlement and that it is undone with «Reopen the settlement».
4. Press «Close the settlement», or «Cancel».

What happens next: the message says «Settlement closed.». If there is rent not received, it stays in the settlement as «Rent not received»; if some rents were overpaid, the message says they must be decided in «To review».

If something is missing, Robin does not close and writes «The settlement cannot be closed yet:» with one row for each thing that is missing. For example: a tenant's rent or flat-rate contribution for a month with the figure missing; a bill with supplier, amount and dates, «awaiting payment», «to verify» or «different amount»; a building fees or TARI instalment. Almost every row is a link: it takes you where you fix it (the tenant's page, «Bills», «Building fees» or «Due dates and payments»). If the apartment has a shared TARI, the debit of the December notice is also needed: «TARI notice for December: awaiting payment.»

## Closed period: read-only

When a period is closed, what the settlement counted cannot be changed. The tabs of the apartment show a note, for example «The 2025-26 settlement is closed: to change what counted, reopen it from Settlement 2025-26.» (in «Bills» it says «Closed period: to change it, reopen it from Settlement.»), with a link to the tab, and the buttons that would change that data are turned off. A bill or a payment that arrives after the closing stays free instead, and goes into the supplementary settlement.

In «Settlement» a closed period shows three steps: «Closed on 05/12/2026», «To send» (then «Sent on …») and «Paid in full: 0/2». Under the steps the note says «Closed period: to change it, reopen it with «Reopen the settlement».», and the button is below it.

## Mark as sent

When: you have sent the settlement to the tenants.

1. In the closed period, next to «To send» press «Mark as sent».

What happens next: the step becomes «Sent on …» and the message says «Settlement marked as sent.».

## Record a balance payment

When: a tenant has paid what they owed (all or part of it), or you have refunded what was due to them (all at once or in instalments).

1. In the closed period press «Record a balance payment». Or open the tenant's row in the table and press the € icon: the panel opens under the row, already on that tenant.
2. Choose the «Tenant». The list says how much is still to be paid or refunded and, if there is already a partial balance payment, also how much is «recorded».
3. In «Amount» Robin writes everything that is left, and below it says «Left to record € 550,00». For a partial balance payment write the amount received or refunded.
4. Write the «Date» (dd/mm/yyyy, not after today).
5. Press «Mark as paid in full».

Example: Inquilino Uno owes € 550,00 and has paid € 300,00 of it. Write 300,00 in «Amount».

What happens next: with the whole amount the message says «Balance payment recorded for ….», the tenant's status becomes «Paid in full» and the «Paid in full» step counts one more. With a part the message says «Partial balance payment recorded for …: € 250,00 left.» and the tenant stays in the list with what is left. You can record more balance payments, one after the other: they add up to the total, and the period is paid in full only when the total is reached. If a supplementary settlement arrived after the closing, the amount pays the settlement first and then the supplementary one. It is undone from «History» or with «Undo» in the message (see [Undo and repair](13-annullare-e-riparare.md)).

Things to know:

- Robin refuses an amount larger than what is left, under the field: «Write at most € 250,00: record anything more as a payment, not as a balance payment.» If the field is empty or zero it says «Write an amount greater than zero, like 67,00.».
- It also applies to the tenant's credits: if you refund them in instalments, you record each instalment.
- If a tenant has a part to pay and a part to receive (settlement and supplementary settlement of opposite sign), Robin offsets them and shows the difference in the panel. An amount smaller than the difference reduces it: the smaller part is recorded in full, the larger one for the amount plus the smaller part, and the message says how much is left. Example: a settlement of € 20,00 in your favour and a supplementary settlement of € 500,00 to refund; if you refund € 10,00, € 470,00 is left to refund. An amount equal to the difference records both; more than the difference is refused. If the debt and the credit cancel each other out, «Mark as paid in full» records them without an amount.
- «Paid in full: n/m» in the steps counts only those recorded in full.
- The «Remaining» column of the table does not change with the recorded balance payments: it is always what is due minus the settlement payments. What is left to record you see in the panel.
- A tenant who leaves with a credit does not appear in the panel until the deposit is returned. After it is returned they appear, with what is left to record.

## Reopen a closed period

When: a piece of data is wrong, or a bill has changed, and the period is already closed.

1. Open «Settlement», choose the period and press «Reopen the settlement».
2. Write the «Reason»: it is required and goes into the change log with today's date.
3. Press «Reopen the settlement».

What happens next: the message says «Settlement reopened: the calculation is provisional again.». The data can be changed again. The earlier closing stays in Past periods, with the marks of sending and of payment. When you close it again, Robin fixes a new calculation. A reopened period appears in Past periods as «Reopened, to close again».

A closing can also be removed with «Undo» in History, if nothing has changed since: the settlement goes back to provisional. First the operations that came later (for example «Mark as sent») are undone, starting from the most recent.

## The supplementary settlement

When: after the closing a late bill arrives or a cost changes.

The note «dopo la chiusura c'è un conguaglio supplementare» appears in the top row of the Excel (in Italian, like the whole file), and the Home points out the supplementary settlements to do. To record the balance payment you use the same «Record a balance payment» as above, partial too. In the list of the panel you see, for each tenant, how much is still to be paid or refunded.

If no tenant has an amount, the difference concerns only the owners (for example a cost that arrived later, for months with no tenants): there is nothing to record. The note on the Home goes away with «Reopen the settlement» and a new closing; after that «Mark as sent» is needed again.

If the supplementary settlement is made only of overpaid rent and moved into the closed months (a credit of the tenant), it is recorded like any other supplementary settlement: Robin used to refuse it.

## Flat-rate contribution to verify and rent not received

The Home counts the «flat-rate contributions to verify» and the «rents not received». Today there is no screen to record the outcome of a flat-rate contribution to verify: ask whoever looks after Robin.

## The Excel files

When: you want the file to send to the tenants or the one for the owners only.

1. Open «Apartments», choose the apartment and press «Excel».
2. Choose the «Period».
3. Press «Create» on the «Excel for the tenants» card or on «File for the owners only». The sheets of the Excel for the tenants are «Bollette», «Conguagli», «Affitti versati» and «Versamenti conguaglio»: the files are in Italian.
4. The message says «Excel saved in …». With «Open» you open the file in the computer's program.

Each card shows the name of the file; the folder it is in is behind the «i» next to the name.

From the «Settlement» tab, the «Go to the Excel tab» link leads here, on the same period. The file for the owners only is in `Riservato_proprietari` (owners only) and never goes to the tenants.

In the «Bollette» sheet the «Nota» column of the TARI row gives the number and the date of the notice, if Robin read them, the months assigned, the debit and the share of this apartment. It does not name the other apartments or what one account owes another.

The file for the owners only has two sheets: «Condominio», with the building fees instalments, and «TARI». «TARI» has a row for each notice of this apartment with months in the period and the debit already matched: number, dates, months assigned, debit, bank fee, account that paid and, for each apartment on the notice, its part on the notice and its share of the debit. If a notice has a utility that is not in Robin, its part and its share are in the last two columns before the note. The «Nota» column explains it all in one sentence, including who owes how much to whom. If something needed is missing for a notice (the same cases in which there is no «i» in «Bills»), there is no row. Number, date and period of the notice stay empty if Robin does not have them. A notice with months in two periods appears in full in both files: if you add the two files up, count it only once.

While there are items waiting, the first row of each sheet says «Conguaglio provvisorio: voci in attesa 2». When the period is closed it says «Conguaglio chiuso il 05/12/2026», followed by sending and balance payments. At the bottom of each sheet there is «Generato il» with today's date.

The file for the accountant, with the year's taxes, is something else: it is created from the «Taxes and estimates» page (see [Due dates and taxes](09-tasse-e-scadenze.md)).

<!-- IMMAGINE: 10-conguaglio/02-excel-inquilini.png | La scheda Excel con le due schede dei file -->

## Make an Excel again: the versions

If you make an Excel that already exists, the button becomes «Create again», more discreet, after «Open». Robin keeps the earlier file in `_app/excel_versioni` and writes the new one in its place. The message says «Excel saved in …. The one before is in _app/excel_versioni. If the Excel was open, close it without saving and open it again.» The versions are never deleted.

If there is nothing new, the message says «The Excel in … is already up to date: there was nothing new to save.» and nothing changes.

If Robin cannot replace the file, usually because it is open in another program, it says so: close it and try again. The earlier version is already safe.

Corrections are made in Robin: Robin does not read what you change by hand in the Excel.

## Related pages

- [Bills](05-bollette.md)
- [Due dates and taxes](09-tasse-e-scadenze.md)
- [Deposit and Word forms](11-caparra-e-moduli.md)
- [Undo and repair](13-annullare-e-riparare.md)
