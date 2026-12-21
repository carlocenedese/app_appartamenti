<!-- ARGOMENTO: Property and taxes -->
<!-- FONTE: 5039359c70df2526 -->

# Due dates and taxes

Two pages of the sidebar, in the «Bank and taxes» group: «Due dates and payments» lists the owners' due dates for all the apartments, «Taxes and estimates» compares what you expected to pay with what you have paid. Robin holds no tax rates and does not fill in the F24 (tax payment form): it keeps track of the due dates and looks for the payment in the bank statements.

## Due dates and payments

The page lists the owners' taxes, instalments and other items. An item counts as paid when its debit is matched in the bank statement, or when you mark it as paid by hand.

At the top you choose what to see: «To do», «Paid» or «All», and the «Type» (for example «IMU», «Building fees», «TARI», «Registration tax», «Stamp duty», «Cedolare secca», «F24», «Other item»). The columns are «Item», «Due date», «Amount», «Status», «Payment».

The statuses are: «Paid», «Late», «Different amount», «To reconcile», «Due soon», «Amount to enter» and «Scheduled». A «—» in place of the amount means the amount is not there yet. A late item also appears on the Home.

The building fees instalments and the TARI (waste tax) notices come from their documents: they are not written here. Everything else is written by hand with «Add item»: the IMU (property tax) too, choosing the «Type» «IMU».

### Add an item by hand

When: a due date that Robin does not know, such as the balance payment of the cedolare secca (flat-rate tax on rent) or the registration tax.

1. Open «Due dates and payments» and press «Add item».
2. Choose the «Type»: registration tax, stamp duty, cedolare secca, F24 or other (with «IMU» the fields change: see «IMU of the year» further down). Then choose the «Apartment».
3. Write the «Due date» (dd/mm/yyyy).
4. Write the «Amount», if you know it: it is optional and you can enter it later.
5. If you like, write the «Reference year».
6. For cedolare secca and registration tax you can choose the «Item in the tax table»: where the item is counted in «Taxes and estimates».
7. If the item comes back every year, tick «Repeats every year». Robin does not create the following year's item by itself: you add it with «Repeat».
8. Press «Add item».

Example: the balance payment of the cedolare secca of Appartamento A, € 300,00 by 30/06/2026, reference year 2026.

What happens next: the item appears in «To do». The change goes into the change log and is undone from «History» (see [Undo and repair](13-annullare-e-riparare.md)).

### What to do on a row

On a row you find the button needed at that moment, and the «⋯» menu (named «Actions») with the others:

- «Enter amount»: when the item has no amount. Press «Save amount».
- «Mark as paid»: on an item «Due soon» or «Late» it is the «€» in the row, as in «Bills» (when you move the mouse over it, it says «Mark as paid»); on the others it is in the «⋯». The panel opens under the row and proposes the due date as the «Payment date», or today if the due date is still to come (the date cannot be after today). If you like, write a «Note», for example how you paid: it stays under the name of the item and in the Change log. Press «Mark as paid».
- «Edit»: changes the fields of the item; «Remove the item» removes it, if it is not already paid.
- «Repeat»: creates the following year's item. You write the «Due date», amount and year: Robin does not calculate them.

The building fees instalments and the TARI notices have no «Edit»: they come from their documents. The IMU has «Edit the IMU».

### IMU of the year

When: you have the IMU instalments of an apartment for one year, as you read them on the F24 or get them from the accountant. Robin does not calculate them.

1. Press «Add item» and choose the «Type» «IMU»: the IMU fields appear.
2. Choose the «Apartment» and write the «Year».
3. If one F24 pays the IMU of several apartments, choose in «Paid with» the same F24 as the other apartment: they will have the same instalments.
4. For each instalment write the «expected amount» and the «due date». With «Add an instalment» and «Remove the last instalment» you change the number of instalments.
5. If you only know the total, write the «Total for the year»: Robin does not split it between the instalments (the «i» next to the field says when it compares it with the F24s).
6. Press «Save». If an apartment joins an F24 whose instalment is already paid, Robin says so first, row by row: the expected amount goes from one value to another, the instalment can go back to «To reconcile» and the balance between accounts changes. To write it, press «Save anyway»; if you change a field, Robin warns you again.

What happens next: the instalments appear among the due dates as «IMU · instalment 1/2 2026». «Remove the IMU of the year» removes it. It is undone from «History»; so is joining an F24 whose instalment is already paid, if the F24 was on the instalment before.

### Assign the paid F24 to an instalment

When: you have paid the F24 and its debit is in the bank statement.

1. In the row of the IMU instalment open the «⋯» menu and choose «Assign F24».
2. Choose the F24 (day, amount and the account it was debited from). If there is more than one, Robin does not pick one for you.
3. Press «Assign».

4. The «Remember the group» box is already ticked: the next F24s of that account with the same counterparty will be proposed for this instalment, always to confirm. Untick it if it applies only this time. The rule is removed from «Settings».

When Robin recognises an F24 thanks to a remembered rule, it says so in the list: «… · recognised by Robin». If there is only one for that instalment, it is already chosen for you; if there is more than one, you choose.

What happens next: if the amount matches the expected one, the instalment counts as paid; otherwise it stays unpaid and the row says why («debit of a different amount», «F24 different from the expected amount», «F24 found, the expected amount is missing»). A small difference is tolerated: the tolerance is changed in [Home, Search, Past periods and Settings](15-home-ricerca-storico.md). From the «⋯» menu you can also choose «Edit the IMU».

<!-- IMMAGINE: 09-tasse/02-scadenze.png | L'elenco delle scadenze con quelle in ritardo in evidenza -->

## Taxes and estimates

The page compares, for each taxpayer and for one year, the start-of-year estimate with what you have paid and with what is still expected. It fills in nothing and calculates no tax.

At the top you choose the «Year». If there is more than one taxpayer, choose the «Taxpayer»: their apartments appear below. The main button is «Export for the accountant».

The table has one row per item: «Cedolare secca», «IMU», «Registration tax and renewals», «TARI», «Building fees, owner’s share». The columns are «Item», «Start-of-year estimate», «Paid so far», «Still expected», «Difference» and «Status». The difference reads like this: paid plus still expected, minus the estimate. Under the rows there is the **Total** row: it adds up, column by column, the items that have an amount. If an amount is missing for some item, Robin writes «1 amount missing» or «3 amounts missing» under the figure; if there is none at all, the cell has «—». The «Difference» of the Total is the sum of the differences of the rows that have one. What is paid comes from the bank statement and from what you marked as paid by hand; what is still expected comes from «Due dates and payments». Under the estimate of each row Robin says where it comes from: «your estimate», «copied from 2025» (taken with «Copy») or «partly copied from 2025» if only some apartments come from the year before. One limit: if you type an estimate equal to the previous year's, it stays «your estimate» even after «Copy», because Robin does not rewrite a figure that does not change.

The statuses are «On track», «Discrepancy», «Difference confirmed» and «To verify». To find out why Robin cannot compare an item that is «To verify», hover over its sign in the «Status» column, or reach it with Tab: one reason per row appears (for example «the start-of-year estimate of at least one apartment is missing»). Under the name of the item stay the rows with an amount and, for a «Difference confirmed», your note («Note: …»); «Change the note» is in the «⋯» of the row.

### Write the start-of-year estimate

When: at the start of the year, for each item.

1. Open «Taxes and estimates» and choose the «Year» and the «Taxpayer».
2. In the row of the item press «⋯» and choose «Estimate».
3. For each apartment write how much you expect to pay in the year (0,00 too: zero is an estimate). Empty means no estimate. Sometimes the contracts propose a figure: you write it yourself, if it is right.
4. Press «Save».

What happens next: the row is recalculated. To compare an item, every apartment needs an estimate. It is undone from «History».

### Copy the previous year's estimates

When: the estimates are similar to last year's.

1. Above the table you find the «Copy the 2025 estimates» button (the year before the one chosen). It appears only if the year before has estimates for the taxpayer's apartments. If there is no estimate at all for the current year, the button sits inside a warning that says so.
2. Press it. If some apartments already have estimates, Robin says so and asks for confirmation with «Copy and replace».

What happens next: the previous year's estimates take the place of the year's ones. An item without an estimate in the year before stays as it is. It is undone from «History».

### A discrepancy

When an item is in «Discrepancy», a box appears above the table that lines up estimate, paid and still expected, and asks: «Is this right, or does something need changing?» You have three ways:

- «Looks right»: write a note that explains why the difference is right and press «Confirm the difference». The row becomes «Difference confirmed» and the warning goes away. If the difference changes, Robin warns you again. With «Change the note», in the «⋯» of the row, you correct the note.
- «Change the estimate»: opens the same panel as «Estimate».
- «Change the IMU of the year»: takes you to «Due dates and payments», where the IMU instalments are written.

### Assign the «Taxes» outgoings

When: a debit has been recognised as a tax, but Robin does not know which item it goes to.

1. Under the table you find the list `2026 «Taxes» outgoings`, with day, transaction, amount and «Assigned to». While an outgoing is «to assign», Robin does not know which item it goes to: cedolare secca, IMU and registration tax stay «To verify».
2. Press «Assign» (or «Split» for an F24 that also pays an IMU instalment, «Change» for a choice already made).
3. Choose «What it pays»: «Cedolare secca or registration tax» or «Other» (in this case write in short what it is, for example «bollo»).
4. For each part choose the item, the year of the tax and the amount. With «Add a part» and «Remove the last part» you change the number of parts: together they must make the amount of the outgoing.
5. Press «Save».

What happens next: Robin counts each part in the «Paid so far» of its item and its year. «Remove the assignment» removes it. It is undone from «History».

### An F24 confirmed for the wrong apartment

When: you confirmed an F24 for Appartamento A, but it had been paid for Appartamento B.

1. In «Taxes and estimates», in the list `«Taxes» outgoings`, find the row of the F24, open «⋯» and choose «Change apartment». The choice is there on F24s that are not yet on an IMU instalment and have no parts; «Assign» is beside it.
2. Choose the «Apartment».
3. Read «What changes»: before writing, Robin says how the balance between accounts of the two apartments changes.
4. Press «Change».

What happens next: the message is «F24 moved to Appartamento B. It can be undone from History.» If the F24 is already on an IMU instalment, is assigned as a tax or pays an item of «Due dates and payments», Robin does not change it and says why: first remove that link.

### An F24 paid for itself

An F24 that an apartment pays for itself, from its own account, does not count among the items «still to clarify» of «Balance between accounts» and does not move money between the apartments. There is one exception: if that apartment has the IMU of that year in the same F24 group as other apartments, that F24 could also pay their part. Until you assign it to an instalment in «Due dates and payments», it stays among the items to clarify and the balance says «the balance may change». An F24 for which you have already said what it pays (assigned in «Taxes», or used to pay an item of «Due dates and payments») also leaves at once.

**Example.** The € 800,00 F24 from the account of Appartamento A pays the IMU of Appartamento A (€ 500,00) and of Appartamento B (€ 300,00). Until it is on the instalment, the A–B balance is not closed. When you assign it, Appartamento B owes € 300,00 to Appartamento A.

### The file for the accountant

Press «Export for the accountant». Robin saves the file of the year's taxes and a message says where: «File for the accountant saved in …». The file never replaces one that already exists.

<!-- IMMAGINE: 09-tasse/01-imu.png | La tabella di Tasse e stime con una discrepanza -->

## Statutory interest rate and F24 tolerance

The statutory interest rate is used for the interest on the deposit; the tolerance for the IMU F24 says how far an F24 can differ from the expected instalment and still count. Both are written in «Settings»: see [Home, Search, Past periods and Settings](15-home-ricerca-storico.md). Robin does not look up the rate by itself: you write it, one year at a time.

## Related pages

- [Building fees](08-condominio.md)
- [Settlement and Excel](10-conguaglio-ed-excel.md)
- [Home, Search, Past periods and Settings](15-home-ricerca-storico.md)
