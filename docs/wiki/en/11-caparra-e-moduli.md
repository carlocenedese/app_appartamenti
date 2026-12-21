<!-- ARGOMENTO: Settlement and documents -->
<!-- FONTE: d2a3e3f46adaa39f -->

# Deposit and Word forms

Here you find the deposit return statement for when a tenant leaves, and the forms (promise, tenant change, notice to leave, contract…) that Robin prepares from your Word templates.

## The deposit received

A tenant's deposit is recorded in two ways: by confirming the bank transfer in «To review», or, if it does not go through the account, with «Record a payment» and «What: Deposit» (see [Reconciliation](06-riconciliazione.md)). Only one per tenant. In the **Deposit** column of «Rents and payments» and of the list of tenants, a deposit paid has the empty green sign (**Deposit paid**); it becomes solid green (**Deposit paid, documents in order**) when the tenant's folder has the deposit form and its signed copy (or «Signed form received»). If the folder is not there or cannot be read, the sign stays empty.

## The deposit statement

When: a tenant is leaving and you want to know how much to give back or how much to ask for.

1. Open «Apartments», choose the apartment, then «Tenants» and the page of the tenant who is leaving.
2. If the exit is known, at the top there is the «At the exit, on 30/09/2026» box, which says whether the balance is to receive or to transfer; the figure is in the statement. Press «See the statement».
3. In the «Payments» tab read the «Deposit statement», row by row, with the «Balance, to transfer» or «Balance, to receive» at the bottom.
4. To take from the sum an expense that is not in the data (for example a final cleaning) press «Add a deduction». Write the «Item» and the «Amount» and press «Add».
5. With the «Remove the deductions added» trash can (on hover it says «Remove») you go back to the starting calculation.

Example: deposit paid € 300,00, «Final cleaning» € 60,00: the statement recalculates the balance. A deduction you add is not saved: it is only for this statement.

What happens next: the statement writes nothing in the data. The message says «Statement updated.». The interest counts only the months with a contract in progress and the rent paid: a month that the bank statements show as unpaid is left out, the months without statements count. The interest uses the statutory interest rate of the year: if it is missing, the statement says so and the «Write it in Settings» link takes you to write it (see [Home, Search, Past periods and Settings](15-home-ricerca-storico.md)).

The actual return, the bank transfer, is recorded as an outgoing to the tenant (see [Outgoings and internal transfers](07-uscite-e-giroconti.md)).

## The return marks the settlement

When: you have recorded the return of the deposit and the settlement of the tenant who is leaving is already closed.

Robin marks the settlement by itself for the part the deposit covers, in the same operation as the return: a single «Undo» removes both. The deposit and the statutory interest pay the settlement first (and its supplementary settlement), then the deductions. The money you have actually transferred already is taken from the deposit.

Example: deposit € 500,00, interest € 2,00, settlement € 550,00, a deduction of € 30,00, no bank transfer. € 502,00 of the settlement is covered; € 48,00 of settlement and € 30,00 of deductions are left.

What happens next: if the deposit covers everything, the message says «Settlement 2025-26 marked as paid in full with the deposit.». If it covers only part, it says «Settlement 2025-26 partly paid with the deposit: € 48,00 still to record in «Settlement».», and the difference is still to be paid. The settlement payments that have already arrived still count.

If the tenant who is leaving has a credit, Robin marks up to what you have actually transferred. What is left, for example a deduction you wrote only in the statement, you record yourself with «Record a balance payment»: after the return the tenant is back in the list with what is left.

If the exit period is not closed yet, the message says «The balance payment of the settlement is recorded by itself when you close the period.»: the balance payment is written at the closing, and the closing message adds «The balance of … is marked with the deposit.». After such a closing, to undo the return you first undo, in History, the closing and what came after it, starting from the most recent: undoing the closing also removes the balance payment marked with the deposit. If the data of the period changed after the closing, undoing the closing is refused until you first undo those changes (with the deposit, «Reopen the settlement» does not free the return). Until you do, Robin says «The deposit already marked the settlement at the closing: in History, first undo the closing and what came after it, then the return.»

A single «Undo» works as long as you do nothing else on the closed settlement. If after the return you pressed «Reopen the settlement», closed it again, marked it «sent» or checked the flat-rate contribution or the rent of that period, the return cannot be undone straight away from History (Robin says that other data depend on that payment): first you undo those operations, again in History, starting from the most recent, and then the return.

If the exit period has been reopened when you record the return, the message says nothing about the balance payment: it is written by itself at the next closing, as above.

## Deposit withheld

When: you keep the whole deposit and there is no bank transfer to make.

1. In the statement press «Deposit withheld». The button is there only when the balance is zero or still to be received (not when you have to give money back to the tenant).
2. Check the «Date» (today, not after today).
3. Press «Record».

What happens next: the message says «Deposit recorded as returned at € 0,00.», with the settlement marked for the part the deposit covers, as above. It is undone from «History», and a single «Undo» removes the return and the balance payment marked. On the Tenants page the deposit has the sign «—» («Deposit withheld»).

In some cases the statement cannot be calculated, and Robin says why:

- no deposit paid and confirmed;
- the exit is not known yet: the last month of the stay is missing;
- the statutory interest rate of a year of the stay is missing;
- a period of the tenant has been reopened: the statement is calculated once it is closed again;
- the deposit has already been returned, or partly returned (in this case Robin does not calculate what is left);
- there are several separate stays in the same apartment: Robin does not know which one the deposit belongs to.

If the statement is calculated but there are months without a bill in the account, it says «Provisional settlement»: the bill that arrives later is asked for separately. An expense to recover that is not paid yet is not in the balance, and the items «To verify, not in the balance» are listed separately.

<!-- IMMAGINE: 11-caparra/01-prospetto.png | Il prospetto di restituzione della caparra -->

## The tenant's personal data

Tax code, place and date of birth, residence and identity document are needed for the forms. You see them in the «Data» tab of the tenant's page and change them with «Edit» (see [Tenants and contracts](03-inquilini-e-contratti.md)). They stay in the part reserved for the owners: they never go into the Excel files or the messages.

## Forms from a Word template

When: you have to prepare a document for a tenant starting from your own Word file.

The forms are listed below. The documents Robin writes stay in Italian, like your templates.

| Form                                      | When it is used                                            |
| ----------------------------------------- | ---------------------------------------------------------- |
| Deposit and commitment (contract promise) | A new tenant reserves the room, before signing             |
| Tenant change and deposit                 | A new tenant takes the place of one moving out             |
| Deposit or confirmation                   | A new tenant pays the deposit, or confirms it on a renewal |
| Rent commitment                           | Renewal: highest rent of the room for the next year        |
| Notice of a price increase                | Renewal with new rents                                     |
| Confirmation of notice to leave           | A tenant leaves before the end of the contract             |
| Deposit return and key handover           | A tenant leaves                                            |
| Student lease contract                    | New contract or extension                                  |

### Put the templates in the Modelli folder

Robin looks for the templates only in the group's `Modelli` folder. Each template is a Word file (`.docx`) written by you, with the fields between double curly brackets, such as `{{inquilino}}`: Robin replaces them with the data. The text of the template does not change.

1. Open the apartment's «Forms» tab.
2. At the top, beside the line «Word templates are looked for only in the Modelli folder.», press «Import templates» and choose the Word files to copy into the `Modelli` folder.

The «Import templates» button is there only in the app. Today there is no screen for an empty sample template to start from: ask whoever looks after Robin.

### Prepare a form

1. Open «Apartments», choose the apartment and press «Forms».
2. In the row of the form press «Prepare». Each row also says the «Last» form made, with date and tenant.
3. Choose the «Tenant» (with the period of the stay) and the «Word template». Robin remembers the last template used for this apartment.
4. Press «Continue». Robin reads the template and says how many values are missing: «Template read: nothing is missing.», «Template read: one value to write.» or «Template read: 3 values to write.»
5. In the second step the «From the records» list says what Robin already has. Write the values that are missing, such as the start date or the length, for this document only; write «—» if a value does not exist.
6. If the template prints the contract's advance payment for expenses, you can write an «Advance payment for expenses, if different from the contract» and a «Note on the advance payment».
7. Press «Create the form».

Example: a promise needs, among other things, the start date (2025-10-01), the length of the contract in months (12) and the date by which to sign.

What happens next: the message says «Form saved in …». The file goes into the tenant's folder, `Contratti/<annualità>/Inquilini/<nome>`; the contract into `Contratti/<annualità>/Contratto`. Robin only makes the Word file: you make the PDF from there.

If a form of today already exists, Robin does not replace it: move or rename it to make a new one. If the template has a placeholder written wrongly or not closed with `}}`, Robin says so and does not create the file.

From a tenant's page, in the «Documents» tab, the «Prepare the deposit form» button takes you to the «Forms» tab with the «Deposit or confirmation» form (or «Tenant change and deposit», for a tenant who takes over) already open for that tenant.

<!-- IMMAGINE: 11-moduli/01-modello-word.png | Il modello Word con i segnaposto tra doppie graffe -->

## Related pages

- [Tenants and contracts](03-inquilini-e-contratti.md)
- [Settlement and Excel](10-conguaglio-ed-excel.md)
- [Outgoings and internal transfers](07-uscite-e-giroconti.md)
