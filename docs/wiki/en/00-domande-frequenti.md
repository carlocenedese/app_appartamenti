<!-- FONTE: 4e37414a643cd5ee -->

# Frequently asked questions

## Bills

### Where do I put the PDF of a bill?

Put it in the apartment's `Da_smistare` folder (files to sort), inside the group folder, and wait for Dropbox to finish syncing. Robin reads the new PDFs every time it opens; if it is already open, press «Check Da_smistare» next to the title of «To review». If Robin is not sure of the data it read, the bill waits in «To review · Documents». See [Bills](05-bollette.md).

### I don't have the PDF of the bill: how do I record it?

In the apartment's «Bills» tab press «Add bill» and write the data by hand. It counts in the settlement like one read by Robin. When you have the PDF, press the file icon with the «+» («Link the PDF») in its row. See [Bills](05-bollette.md).

### Can I change the utility codes or the contacts from the app?

Trusted suppliers, yes: in the «Building fees» tab, under «Suppliers», you add them with «+ Add supplier» and change or remove them with «⋯». The building manager too: in the same tab, in the «Building manager» box, you add it with «+ Add building manager» and change or remove it with «⋯». Robin learns the utility codes (POD and PDR) when you confirm a bill; you see and remove them in the apartment's «Edit», under «Utility codes» (see [Apartments and utilities](02-appartamenti-e-utenze.md)). See [Contacts and consumption alarm](12-rubrica-e-consumi.md).

### Why does Robin always ask me to confirm the bills?

A bill is recorded by itself only if its supplier is «trusted» and has «Record automatically» on. The supplier becomes trusted the first time you confirm one of its bills as Robin read it, without correcting any field. Check in the «Building fees» tab, under «Suppliers · Utilities (from the bills)»: the supplier's row says «trusted» or «to confirm once», and next to it there is «Record automatically». See [Building fees](08-condominio.md) and [Bills](05-bollette.md).

### I made a supplier trusted, but its bills stay in «To review»: why?

Robin does not record by itself what is already waiting in «To review». If the reading is clean, at the top of the list there is a row «N bills are from trusted suppliers and were read without doubts» with the «Record all N» button, which records them all together. Each one can be undone from History. See [Bills](05-bollette.md).

## Bank and transactions

### Where do I import the bank statement?

In «To review», «Transactions» tab, press «Import bank statement» and choose the «Lista operazioni» (transaction list) as XLSX downloaded from the bank. Robin does not read other formats. If it does not know the account, it asks you for the apartment and the IBAN, only once. See [Accounts and bank statements](04-conti-ed-estratti.md).

### Can I add an apartment without having a bank yet?

Yes. In the «Account» step you can choose «No account for now»; if Robin knows no banks, the step says the account is linked later. The account is created with the first bank statement imported. See [Apartments and utilities](02-appartamenti-e-utenze.md).

### Why is a bank transfer not matched by itself?

Robin matches by itself only what is certain. If for example it has never seen the payer, the bank transfer stays in «To review · Transactions»: you read the reason by moving the mouse over the status of the row. Press «Choose the months» and then «Confirm the proposal». See [Reconciliation](06-riconciliazione.md).

### How do I stop seeing a transaction that does not count?

Tick the row in «To review · Transactions», choose the «Reason» (for example «Private» or «Duplicate») and press «Exclude with reason». If you made a mistake, press «Undo» in the message or use «Send back for review» by opening the transaction from Search. See [Reconciliation](06-riconciliazione.md).

### Robin proposes the wrong bill: what do I do?

In the row of the transaction in «To review · Transactions» open «⋯» and choose «Not this bill». That bill will no longer be proposed for that transaction, which goes back to «To classify». If you made a mistake, «Undo» in the message. See [Reconciliation](06-riconciliazione.md).

### I recorded a repayment by hand and then the bank statement arrived: does it count twice?

No. If the bank transfer is between the same accounts, in the same direction, for the same amount and no more than 5 days from the date you wrote, Robin links it to your repayment by itself and the money counts once. See [Outgoings and internal transfers](07-uscite-e-giroconti.md).

## Undo and correct

### How do I undo something I did by mistake?

Right after the action press «Undo» in the message at the bottom. Later, open «History», press «⋯» on the right of the row you want and choose «Undo»: it also works for what Robin did by itself. Robin never deletes anything from the disk (a PDF already filed and left in `Da_smistare` goes to the Trash, from where you can take it back). See [Undo and repair](13-annullare-e-riparare.md).

### Why does Robin refuse to undo?

The reason is written under the «History» title. Usually other data depend on what you want to remove (undo those first, from the most recent), or the settlement period is closed and must be reopened first. See [Undo and repair](13-annullare-e-riparare.md).

### Robin says «Read-only»: what must I do?

It means Robin can read the folder but not change it. For each reason the notice says what to do, for example update the app or the data, or close the programs that keep some files open. Then press «Check again». See [Getting started](01-primo-avvio.md).

### The period is closed and I must change some data: how do I do it?

Open «Settlement», choose the period and press «Reopen the settlement». Write the «Reason», which stays in the change log. Then the data can be changed again. See [Settlement and Excel](10-conguaglio-ed-excel.md).

## Folders and people

### How do I work on two computers or with another person?

Share the group folder, for example with Dropbox. On the other computer wait until it is synced, open Robin, choose «Open a Robin folder» and then your name. No passwords are needed. See [Getting started](01-primo-avvio.md).

### What happens if two people change the same data?

If Dropbox has not synced, there are two versions of the same data. Robin says so at the top of the screen and stays read-only until you press «Choose the version» and «Keep this one» on the right version. The others are not lost. See [Undo and repair](13-annullare-e-riparare.md).

### Robin says «Robin cannot find its folder»: what do I do?

The folder cannot be reached: the disk is disconnected, the folder was moved, or Dropbox is off or has not finished syncing. Check and press «Try again». If the folder was moved, press «Find the moved folder» and choose its new place (only the folder of the same group is accepted). Or «Choose another folder». See [Getting started](01-primo-avvio.md).

### I have apartments in two folders shared with different people: how do I do it?

Robin opens one group at a time, but remembers as many as you like. In Settings, on the «Group folders» card, press «Add folder» and follow the steps of «Open a Robin folder». Then you switch from one group to the other with the «Group» selector under the logo in the sidebar (it is there with two or more groups and not with the icon bar), or with «Open» in Settings. Each group has its own data: Home, Taxes and estimates and Balance between accounts are not added up across groups. See [Getting started](01-primo-avvio.md) and [Home, Search, Past periods and Settings](15-home-ricerca-storico.md).

### How do I change the image of a person, an apartment or a supplier?

Press the image: for a person in Settings, under «People in the group»; for an apartment next to its name, at the top of its page; for a supplier in its row in «Building fees · Suppliers». Choose the robin in one of the nine colours, «Initial» (only for people) or «Upload photo». The choice is saved at once and is undone with «Undo» in the message. With the folder read-only the image cannot be changed. See [Home, Search, Past periods and Settings](15-home-ricerca-storico.md).

## Settlement and tenants

### How do I close the settlement?

When the period has ended and all the payments have arrived, open «Settlement», choose the «Period» and press «Close the settlement». If something is missing, Robin does not close and tells you what is missing, with a link to fix it. See [Settlement and Excel](10-conguaglio-ed-excel.md).

### How do I prepare the Excel file for the tenants?

Open the apartment, press «Excel», choose the «Period» and press «Create» on «Excel for the tenants». If you make it again, the button becomes «Create again» and Robin keeps the earlier file. Robin does not read what you change by hand in the Excel file. See [Settlement and Excel](10-conguaglio-ed-excel.md).

### Does Robin send the messages to the tenants itself?

No. Robin only prepares the text, for example the reminder or the settlement message, and you do the sending. Press «Copy the text» and paste it where you want to send it. See [Tenants and contracts](03-inquilini-e-contratti.md).

### How does Robin prepare a Word form?

Put the Word templates in the `Modelli` folder with «Import templates». Then, in the apartment's «Forms» tab, press «Prepare» on the form you need, choose the tenant and the template and press «Create the form». See [Deposit and Word forms](11-caparra-e-moduli.md).

### Can I record the deposit by hand?

Yes, if it does not go through the account: press «Record a payment», in «What» choose «Deposit», then the tenant. Robin proposes today's date and the «Expected deposit». It is recorded only once per tenant and is undone from History. See [Reconciliation](06-riconciliazione.md).

### The contract has ended: can I make a new one with a different length?

Yes. Open the apartment, go to «Tenants» and press «New contract», to the right of «Add tenant». Choose the type (even different from the earlier one), check the first month, which Robin proposes after the end of the last contract, and write the last one. In «Who stays» the tenants of the earlier contract are already ticked: whoever stays moves into the new one with the same rent. The earlier contract stays as it is. If the new one starts in the middle of a lease year, that lease year has a single settlement, or two if the tenants change at the change of contract. See [Apartments and utilities](02-appartamenti-e-utenze.md) and [Settlement and Excel](10-conguaglio-ed-excel.md).

### How do I see how much of the deposit to return to a tenant who leaves?

Open the page of the tenant who leaves and press «See the statement». In the «Payments» tab you read the «Deposit statement» and you can add a deduction, which is only used for that statement. See [Deposit and Word forms](11-caparra-e-moduli.md).

### I received only part of the settlement: how do I record it?

In the closed period press «Record a balance payment» (or the € icon in the details of the tenant's row), choose the tenant and write in «Amount» how much you received. Robin says how much is left; the period is paid in full only when the total arrives. More than what is left cannot be recorded: it must be recorded as a payment. See [Settlement and Excel](10-conguaglio-ed-excel.md).

### I kept the whole deposit: what do I do?

Open the page of the tenant who leaves, press «See the statement» and then «Deposit withheld». Robin records the return at € 0,00 and marks the settlement for the part the deposit covers; a single «Undo» removes everything. The button is there only when the balance is zero or still to be received. See [Deposit and Word forms](11-caparra-e-moduli.md).

## Search and past periods

### How do I find a bill or a tenant?

Press ⌘ K on Mac, Ctrl K on Windows, and write a name, a supplier, a date or an amount. The results are in groups and open with Enter. See [Home, Search, Past periods and Settings](15-home-ricerca-storico.md).

### Where do I see the past years of an apartment?

Open the apartment and press «Past periods»: it has a row for each settlement period, with its status. With «Compare two lease years» you put two years side by side. See [Home, Search, Past periods and Settings](15-home-ricerca-storico.md).

### How do I know when a due date or a tax is late?

The Home page lists the «To do», the late ones first. The owners' due dates are in «Due dates and payments», where each item has its status. See [Due dates and taxes](09-tasse-e-scadenze.md).

## Updates

### How do I update Robin?

Press «Update» in the notice, or open «Settings» and scroll down to the «Updates» card; press «Check now» and, if there is a new version, «Install and restart». Your data stay, because they are in the group folder. See [App updates](14-aggiornamenti.md).

## Related pages

- [Getting started](01-primo-avvio.md)
- [Bills](05-bollette.md)
- [Undo and repair](13-annullare-e-riparare.md)
- [Home, Search, Past periods and Settings](15-home-ricerca-storico.md)
