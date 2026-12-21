<!-- ARGOMENTO: Bills and bank -->
<!-- FONTE: 402684abf827b5c1 -->

# Outgoings and internal transfers

After reconciliation, what is left are the outgoings Robin cannot classify and the transactions between the accounts of the apartments. You find them in «To review · Transactions» (see [Reconciliation](06-riconciliazione.md)). The «Balance between accounts» then says how much one apartment owes another.

## Classify an outgoing

When: a row has the «To classify» status and the «Classify» link. For example a hardware shop expense of € 40,00 on the account of Appartamento A.

1. Press «Classify» in the row. The «Classify the transaction» panel opens under the row, with date, amount and account of the transaction. The «i» next to the title says what classification does.
2. Choose the «Type»: «Utilities», «Taxes», «Building fees», «Mortgage» or «Other». Robin puts the one it proposes at the top. «Mortgage» is the mortgage instalment: an owner's expense, which counts as «Other» and waits for no bill.
3. Choose the «Apartment» the expense belongs to. If it is the account's apartment the balance between accounts does not change and nothing appears under the field (with «It is an F24» ticked Robin says instead where the F24 stays); if it is another one, Robin warns: «It goes into «Balance between accounts»: Appartamento A owes this amount to Appartamento B.»
4. If it is the payment of an F24 (tax payment form) tick «It is an F24» (its «i» repeats what follows). An F24 is always «Taxes» and is confirmed every time: it is not remembered. If it pays the IMU (property tax), confirm it for the account's apartment; then, if the IMU of the year is entered, you assign it to its instalment in «Due dates and payments» (see [Due dates and taxes](09-tasse-e-scadenze.md)).
5. The «Remember this counterparty» box is ticked; its «i» explains it. It means that the other identical outgoings on the same account are classified like this by themselves (those already in the list the next time Robin opens, and the next ones). Untick it if it applies only this time.
6. Press «Classify the transaction». If a choice is missing, Robin writes nothing and says so under the field: «Choose one from the list.» (this holds for every panel of this page). «Cancel» closes the panel without writing.

What happens next: the message is «Transaction classified. It can be undone from History.» (or «Transaction classified and counterparty remembered. It can be undone from History.»). The classification only says what the expense is: it does not create a cost in the settlement and does not record a payment. If it is the debit of a bill or an instalment («Utilities» or «Building fees») that Robin does not have yet, you can wait for the document: when it arrives, Robin proposes to match it instead of the classification. Meanwhile the row appears in «Missing document».

Money received from a new payer may be a supplier giving some money back: its row has «Choose the months» and, in the «⋯» menu, «Classify». With «Classify» the direction of the balance is turned round («Appartamento A owes this amount to Appartamento B» where A is the account's apartment).

To remove the classification: «Undo» in the message, or from History, with «⋯» and «Undo» on the row «Classificate le uscite…» or on the one of the transaction. The undo goes back to the transaction in «To review» and puts the remembered rules back as they were; if the classification had «Remember», the same «Undo» also sends the outgoings Robin had classified by itself with that rule back to «To classify». Robin refuses if the outgoing pays an item of «Due dates and payments», is the expense of a recovery, or is assigned to a tax: first that link must be removed. If you changed one of those outgoings afterwards (for example with «Change apartment»), Robin refuses and says so: first undo that change from History, then try again. If the expense must be repaid by the tenants, see [Building fees](08-condominio.md).

## An outgoing to a tenant

When: you gave money back to a tenant (a deposit, a settlement, overpaid rent).

1. In the row of the outgoing press «Classify» and then, in the choice at the top of the panel «Expense · Payment to a tenant», choose «Payment to a tenant». The choice is there only if the account's apartment has tenants. The «Payment to a tenant» panel opens, with date, amount and account of the transaction; the «i» next to the title says what it records.
2. Choose the «Tenant».
3. Choose «What»: «Deposit returned», «Settlement refunded», «Deposit and settlement together», «Refund of overpaid rent» or «Other».
4. What effect each choice has is said by the «i» next to «What». For a settlement, a refund or «together» also choose the «Month». For «together» write «Deposit returned» and «Settlement refunded»: together they must make the amount of the transaction.
5. If the refund is above the credit of that month, Robin warns («Note: the transaction is above the credit of …») and asks for a «Note» with the reason.
6. Press «Record the payment». «Expense», in the same choice, goes back to the «Classify the transaction» panel.

What happens next: the message is «Payment to the tenant recorded. It can be undone from History.» This payment is not remembered: you confirm it every time. If the settlement refunded falls in a closed period, the balance payment must also be recorded in «Settlement» (see [Settlement and Excel](10-conguaglio-ed-excel.md)).

With «Deposit returned» and with «Deposit and settlement together», if the settlement of the exit period is closed, Robin marks by itself the part of the settlement the deposit covers, in the same operation: the message says how much is left to mark, and a single «Undo» removes the payment and the balance payment, as long as you do nothing else on the closed settlement. If afterwards you reopened the period, closed it again or marked it «sent», first undo those operations in History, from the most recent, and then the return. If after the closing the data of the period changed (a late bill, for example), undoing the closing is refused until you first undo those changes. If the period is not closed yet, the balance payment is recorded at the closing (see [Deposit and Word forms](11-caparra-e-moduli.md)). If there is no bank transfer because you keep the deposit, use «Deposit withheld» in the statement.

If the counterparty is an account a tenant pays from, the row says «Note: the counterparty is an account a tenant pays from.» If it is a return of deposit or of settlement, do not classify it as an expense.

## Internal transfer between two accounts

When: an account sends money to another account of the group. Robin sees an outgoing transaction on one and an incoming one on the other, and joins them into an internal transfer, that is a single movement of money between your own accounts.

How it recognises it: if the bank statement shows the IBAN of another account of the group, or if on the other account there is a transaction of the opposite amount a few days apart and the names are the owners'. That is why it is better to import the bank statements of all the accounts before classifying the outgoings to an owner.

A row with the text «Internal transfer from Appartamento A to Appartamento B» has the «To confirm» status and the «Confirm» link.

1. Press «Confirm». The «Confirm the internal transfer» panel opens, with date, amount and the two accounts. If Robin does not have the other transaction yet it says so («Robin cannot find the other transaction in the bank statements.»); the «i» next to it explains when it is linked by itself.
2. Choose the «Purpose»: «Repayment between accounts» (counts in «Balance between accounts» as a repayment from the first account to the second: Robin writes it under the field), «Mortgage» or «Other» (they do not touch the balance). The «i» next to «Purpose» repeats it. You say the purpose: Robin does not make it up. If the two accounts belong to the same apartment, no purpose touches the balance.
3. If more than one transaction on the other account can be the other part, choose the «Transaction on the other account». Its «i» says what to do if none is the right one.
4. If the row is the other part, arrived late, of an internal transfer already recorded, choose in «This transaction»: «It is the other transaction of the internal transfer of …» or «It is another internal transfer». Its «i» explains the difference.
5. For future internal transfers between the same two accounts there is the «Remember these two accounts» box, explained by its «i»: the other internal transfers between them, as long as they have a single purpose, are recorded by themselves with that purpose.
6. Press «Confirm the internal transfer».

What happens next: the message is «Internal transfer confirmed. It can be undone from History.» If between the same two accounts there is already a repayment recorded by hand for the same amount, and its date is no more than 5 days from this one, the panel warns: if it is the same movement, undo it from History before confirming, or confirm it as «Other» without «Remember these two accounts», otherwise it would count twice.

If the transaction is a false proposal (it is not an internal transfer), remove it with «Exclude with reason», usually «Private».

### Change the purpose of an internal transfer

When: you confirmed a wrong purpose.

1. Open «History».
2. On the most recent row of the confirmed internal transfer press «⋯» and choose «Change the purpose…»: the purpose menu appears under the row. Choose the purpose and press «Change the purpose» (Esc hides it).

What happens next: «Purpose changed.» and «It can be undone from here.» Only that internal transfer changes. If you had remembered the two accounts, the next internal transfers also take the new purpose; those already recorded by Robin keep the earlier purpose. If the internal transfer already has its other part linked, «Undo» is refused: use «Change the purpose».

## A repayment that does not go through a bank statement

When: a movement of money without a bank transaction, for example in cash.

1. In the menu on the left open «Balance between accounts».
2. Press «Record repayment». The button is there only if the accounts belong to at least two apartments.
3. Choose the «From account» (of who repays) and the «To account» (the one that had paid). If you choose two accounts of the same apartment Robin says «The two accounts belong to the same apartment: no balance would change.»
4. Write the «Amount» and the «Date».
5. Press «Record repayment».

What happens next: the message is «Repayment recorded. It can be undone from History.» and the balance goes down at once. An internal transfer read from a bank statement is confirmed in «To review»: recorded here as well it would count twice.

**Example.** `user1` gives € 50,00 in cash: «From account» of Appartamento A, «To account» of Appartamento B, «Amount» 50,00, «Date» 01/08/2026.

### If you wrote the repayment by hand and then the bank statement arrives

When: you recorded by hand a repayment of € 300,00 from Appartamento B to Appartamento A (for example on 3 March) and then the bank statement brings the real bank transfer.

You don't have to do anything. The next time it opens, Robin links the bank transfer to your repayment by itself, if it is between the same accounts, in the same direction, for the same amount and no more than 5 days from the date you wrote (a bank transfer of 5 March is linked, one of 20 March is not). The money counts only once. The repayment keeps its date and its purpose: if you had chosen «Repayment between accounts» and «Mortgage» was remembered for that pair, what you wrote applies. If the bank statement has more than one possible bank transfer, Robin does not choose: the internal transfer proposal stays, with the warning.

If before the link there were already your repayment and an internal transfer Robin had recorded by itself for the same bank transfer (the balance counted € 600,00 instead of € 300,00), the next time it opens Robin joins them: the double internal transfer disappears and the balance goes back to € 300,00. An internal transfer you confirmed yourself is not touched.

To unlink: in «History» press «⋯» on the row «Riconciliati i giroconti…» and choose «Undo». The repayment goes back to being by hand, without the transactions, and those go back to «To review». To remove the repayment completely, undo its row in the same way.

## Balance between accounts

When: you want to know how much one apartment owes another, after the shared expenses and the internal transfers.

1. In the menu on the left open «Balance between accounts».
2. Each card is a pair of apartments. The title says who owes whom, for example «Appartamento B owes Appartamento A», with the amount. Below, the items that make it up: each row has the date, what it is and the amount. On the bills there is the «Document» button.
3. The list starts from the last time **nothing was owed**, that is the last day the balance went back exactly to 0,00 (read at the end of the day). Above the items the card writes «Items since nothing was owed, on …»: older items are no longer listed, but the balance already counts them. If the balance never went back to zero, all the items are there.
4. At zero balance the card says the last internal transfer or the last repayment, and does not list the items.

If something is not clear yet, at the top there is the sentence «N items still to clarify: the balance may change.» It means for example an F24 not yet split between the apartments, or an F24 an apartment paid for itself but which could also pay the IMU of another (see [Due dates and taxes](09-tasse-e-scadenze.md)). With a single apartment the page says «At least two apartments are needed for a balance between accounts.»

The balance counts the expenses matched or recognised in the bank statements, the internal transfers recorded as repayments and the repayments recorded by hand.

## Related pages

- [Reconciliation](06-riconciliazione.md)
- [Settlement and Excel](10-conguaglio-ed-excel.md)
- [Undo and repair](13-annullare-e-riparare.md)
