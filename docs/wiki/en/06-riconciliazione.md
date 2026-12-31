<!-- ARGOMENTO: Bills and bank -->
<!-- FONTE: 597bca958021569c -->

# Reconciliation

Reconciliation brings together the transactions of the accounts and what Robin knows: rents and deposits expected, bills, instalments, outgoings and internal transfers. It matches by itself what is certain and proposes the rest to you in «To review · Transactions».

## What Robin does by itself

Every time it opens, Robin matches the debits of bills and instalments by itself, records the rents it recognises, classifies the outgoings whose rule it remembers and recognises the internal transfers already confirmed other times. Then it says so with a message, for example «Robin matched a debit and recorded a rent payment by itself: you will find them in History.»

If it cannot, the message is «Robin could not match the transactions: look at the status of the folder.» See [Undo and repair](13-annullare-e-riparare.md).

What Robin does by itself can be undone (see below). What is not certain waits for your confirmation, and does not go into the data until you give it.

## Look at the transactions to review

When: you have imported a bank statement (see [Accounts and bank statements](04-conti-ed-estratti.md)) and want to know what is waiting.

1. In the menu on the left open «To review» and then the «Transactions» tab. Next to the word «Transactions» a number says how many transactions are waiting for your confirmation, the rows set aside by an import included: until you confirm them, they do not go into the data.
2. Read the list. The columns are «Date», «Transaction», «Amount» and «Robin’s proposal». Under the name there is the account («Appartamento A account»).

Each row has a status sign in the «Robin’s proposal» column (the words of the signs are in the legend, the «i» of the column heading), and usually an action written as a link; if there is a second one, it is in the «⋯» menu of the row:

| Status             | What it means                                                                                    | Action                                  |
| ------------------ | ------------------------------------------------------------------------------------------------ | --------------------------------------- |
| «To confirm»       | Money received, a match to a bill or an instalment, or an internal transfer waiting for your yes | «Choose the months», «Match», «Confirm» |
| «Different amount» | The debit is not the one expected for the bill                                                   | «Match»                                 |
| «To classify»      | An outgoing or an incoming payment Robin does not know about                                     | «Classify»                              |
| «To exclude»       | A more recent bank statement does not show the transaction                                       | «Exclude»                               |

Beside the sign Robin writes the proposal, for example the tenant, «Outgoing» or «Internal transfer from … to …»; with more than two possible tenants it writes «Tenant to choose». Why the row is waiting you read by moving the mouse over the sign, or reaching it with Tab: for example «payer never seen before», «the month is already paid» or «the supplier is not in the description», and the names of the possible tenants. If there are no transactions, the page says «No transactions to review here.» Robin does not look at the bank's categories («Affitti incassati», «Bonifici ricevuti»): only what you confirm counts (the «i» next to the title reminds you).

At the top two notices without buttons may appear; the «i» beside their title says what they mean. «Missing document» lists the outgoings classified «Utilities» or «Building fees» that do not have their bill or instalment yet: they do not count in the settlement until the document arrives and is matched. «Bank fees of closed periods» lists the bank fees of bills of a closed period, which are not counted.

Also at the top, the list «Rows set aside» has the rows of a bank statement that look like duplicates or are still pending, each with «Keep» and «Exclude»: see [Accounts and bank statements](04-conti-ed-estratti.md).

## Confirm money received

When: a bank transfer from a tenant arrives and Robin is not sure which months it pays.

1. In the row of the bank transfer press «Choose the months». The «What confirming does» panel opens under the row. The «i» next to the title says how Robin proposes the months.
2. If Robin does not know who paid, the panel says «Robin does not know who paid.»; its «i» explains that neither the name nor the amount lead to a tenant. Choose the tenant from the list. If they are not there, first add them to the apartment (see [Tenants and contracts](03-inquilini-e-contratti.md)).
3. Robin proposes the uncovered months, from the oldest, as buttons with the month's name (for example «April 2026»). A month already paid is off («· already paid»). Press a month to remove or add it.
4. Read the row that sums up, for example «€ 410,00 = 1 month of rent and flat-rate contribution of Inquilino Uno». If some euros are left, it says «€ 50,00 left: choose another month.» A bank transfer that pays two months is split by choosing two months.
5. If the payer is new, there is the «Remember this payer for Inquilino Uno» box. Its «i» says what it does: the next identical bank transfers are recorded by themselves, with Undo. It is already ticked if Robin guessed the tenant (untick it if you don't want Robin to remember who pays); if you chose the tenant yourself, it is not ticked: tick it if you want Robin to remember who pays.
6. Press «Confirm the proposal». «Cancel» closes the panel without writing.

What happens next: the message says «Bank transfer recorded for Inquilino Uno.» with «Undo». If a month turns out to be already paid or the tenant was not there, the message adds «Check April 2026: already paid.» The bank transfer disappears from the list. A confirmation can change the other proposals: the list is read again by itself.

**Example.** A bank transfer of € 410,00 from Inquilino Due. Robin proposes April 2026. Press «Choose the months», check that «April 2026» is chosen and press «Confirm the proposal». The next time, the same payer is matched by itself.

Money received that is not rent (for example a supplier giving you some money back) also has «Classify», in the «⋯» menu of the row: see [Outgoings and internal transfers](07-uscite-e-giroconti.md).

## Match a debit to a bill or an instalment

When: Robin found the debit of a bill in the bank statement, but is not sure.

1. In the row read the proposal: the name of the bill or of the instalment, the amount expected and the difference, if any (for example «(+ € 0,80)»), and the reason.
2. If it is right, press «Match».

If the bill proposed is not the right one, choose «Not this bill» in the «⋯» menu of the row (it is on every row with a proposal; when «Match» is not there, it is directly in the row). The message says that bill will no longer be proposed for this transaction; if the transaction was not classified yet, the row goes back to «To classify» as an outgoing. «Undo» in the message, or in History, puts it back as a proposal.

What happens next: the message is «Matched to» followed by the name of the bill and by «It can be undone from History.» and the debit is seen in the apartment's «Bills» tab. If Robin says «matching it removes the classification given by hand», the outgoing had already been classified and now becomes a match. An instalment of a different amount is not matched: the row has no «Match» link.

If Robin does not propose a match, today you cannot choose a transaction for a bill by hand from this screen. This operation has no screen: ask whoever looks after Robin.

## Exclude a transaction

When: a transaction must not be counted, for example a private withdrawal or a duplicate.

On a «To exclude» row press «Exclude»: the panel opens under the row with the proposed «Reason» already chosen; press «Exclude the transaction». For the other transactions, or for several rows together:

1. Tick the box at the start of the row (also more than one row).
2. Under the list the bar appears: the text says how many transactions you have chosen. If the list is longer than the window the bar stays at the bottom, over the rows; if it covers the row just ticked, the list scrolls the little that is needed to show it. With no ticks there is no bar. Choose the «Reason»: «Duplicate», «Not booked», «Not real» or «Private». If the row has the «To exclude» status, the reason proposed is already chosen.
3. Press «Exclude with reason».

What happens next: the message is «Transaction excluded.» (or «3 transactions excluded.») with «Undo». If some transaction cannot be excluded (maybe it is already used elsewhere), it stays in the list and the message says so. An excluded transaction does not count in the data. To bring it back: «Undo» in the message, or from History, or open the transaction with Search (⌘K on Mac, Ctrl K on Windows), where there is the «Send back for review» button.

## Undo money received or a match

When: Robin matched a wrong payment by itself, or you confirmed money received by mistake.

1. Open «History» in the menu on the left.
2. Find the row («Riconciliati gli incassi…», «Abbinate le voci…», «Classificate le uscite…», «Riconciliati i giroconti…», or the one you wrote): press «⋯» on the right of the row and choose «Undo».

What happens next: the transactions go back to «To review · Transactions». For payments the undo says «Undone: the transactions go back to To review.» If some things changed afterwards, it says «Undone in part» and those stay as they are. Robin may refuse: for example other data depend on the transaction (undo those rows first), the period is closed (reopen it first) or the folder needs checking. The payer you had made Robin remember with the confirmation is removed.

## Record a payment the bank statement does not show

When: a rent or a deposit that does not go through the account (for example cash). If the bank transfer comes with a bank statement, confirm it in «To review»: recording it here as well would count it twice (the «i» next to the title of the panel reminds you).

1. In the apartment's «Rents and payments» tab, or on the tenant's page, press «Record a payment».
2. In «What» leave «Rent», or choose «Deposit».
3. For a rent choose the «Tenant» and the «Month» (on the tenant's page the tenant is already that one and is not chosen): Robin proposes the 5th of the month as the date (today, if the 5th has not come yet) and the rent plus the flat-rate contribution of that month as the amount. For a deposit there is no month: choose the «Tenant» and Robin proposes today's date and the tenant's «Expected deposit». Change them if the payment is different. The «Note» is optional.
4. Press «Record the payment».

What happens next: the message is «Payment recorded. It can be undone from History.» or «Deposit recorded. It can be undone from History.». The deposit counts like one that arrived with a bank transfer: in the rents table, in the list of tenants and in the statement. A second deposit for the same tenant is not recorded: Robin says «The deposit of … is already recorded.»

**Several rents together.** In the same panel press «+ Add a payment»: a row is added with the same tenant as the row above and the month after, with date and amount proposed as above. Change what you need; «×» removes a row. With more than one row «What» and «Note» disappear: the deposit and the note are recorded on their own, with one row. On a tenant's page the rows are all of that tenant. Next to the button Robin shows the total of the rows, for example «€ 1.500,00 in total» (it is not there until every amount is written correctly). Press «Record the N payments»: Robin records them one after the other, as if you recorded them one at a time, and says for example «3 payments recorded. It can be undone from History.». «Undo» in the message removes them all; in History there is a row for each payment. If Robin refuses one (for example an identical one is already recorded), it records the others and the message says which one and why, like «Anna V., November 2026: An identical payment is already recorded.»; if it refuses them all the panel stays open.

Faster, for a rent (the «i» next to «Months of …» reminds you too): on the tenant's page click a **Not received** or **To verify** month. Under the box of the month «Payment for» opens with the month, already filled in with the date of the 5th and the rent plus the flat-rate contribution of that month; change them if needed and press «Confirm the payment». It is the same recording, with the same message, and is undone from History. Months with «—», and those whose rent Robin does not know, do not open; in a month of a closed settlement the payment counts in the supplementary one.

To change the month or remove a payment, on the tenant's page open the month of the payment: «Correct a payment» opens. Write the «Reason» (it stays in the log), change the month and if needed a «Second month», and press «Save the correction». For a payment that came from a bank transfer the button is «Detach from the transaction»: it removes all the payments of the same bank transfer and the bank transfer goes back to «To review». More details in [Tenants and contracts](03-inquilini-e-contratti.md).

## Example of a full round

1. You import the bank statement of Appartamento A and the one of Appartamento B (see [Accounts and bank statements](04-conti-ed-estratti.md)).
2. Open «To review · Transactions». Robin has already matched some bills by itself.
3. For each deposit and for the first rent of each tenant press «Choose the months» and «Confirm the proposal».
4. The next time Robin opens, the payments of the same tenants are matched by themselves.
5. You classify the outgoings left and confirm the internal transfers (see [Outgoings and internal transfers](07-uscite-e-giroconti.md)).
6. You tick the private withdrawal and press «Exclude with reason» with the reason «Private».
7. The list says «No transactions to review here.»

## Related pages

- [Accounts and bank statements](04-conti-ed-estratti.md)
- [Outgoings and internal transfers](07-uscite-e-giroconti.md)
- [Undo and repair](13-annullare-e-riparare.md)
