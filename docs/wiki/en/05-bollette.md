<!-- ARGOMENTO: Bills and bank -->
<!-- FONTE: 9d3a2215b5a0fc17 -->

# Bills

Robin reads the PDFs of the utility bills (electricity, gas, water, internet, TARI), takes supplier, period, due date and amount from them, files them in the right folder and puts them in the settlement. If a bill has no PDF, you write it by hand.

## Where you find the bills

When: to see all the bills of an apartment.

1. In the menu on the left open «Apartments» and choose the apartment.
2. Open the «Bills» tab.

The tab shows three boxes («Bills of the lease year», or «Bills of the period» if the settlement is not yearly; «Count in the settlement»; «Awaiting payment») and the list, most recent first. Each row has the supplier with the icon of its PDF, the months covered, the amount, the status and the debit. Under «Awaiting payment» there is how many items are waiting; what the boxes count is in the «i» beside «Bills». A period with no bills shows Robin asleep. The status is a coloured «€»: green «Paid»; yellow «Awaiting payment», «To verify» or «To check»; orange «Different amount»; grey «Outside the settlement» or «Credit note». Move the mouse over the «€» to read the status, or over the «i» of the «Status» column for the legend. With the «Type» and «Status» filters you narrow the list. If the apartment has more than one period, the «Period» selector chooses which one to look at: you also find the past lease years in [Past periods](15-home-ricerca-storico.md). With a settlement every 3 or every 6 months the selector also offers the whole lease year («Lease year 2024-25», before its quarters or half-years): the list puts together the bills of its periods, those spanning two periods only once too, and the boxes add them up only once, under the name «Bills of the lease year».

A negative amount, in red, is a credit note.

## Have Robin read a bill

When: you have the PDF of the bill and want Robin to read the data.

1. Put the PDF in the apartment's `Da_smistare` folder (files to sort), inside the group folder. The apartment's folder has its name without spaces, for example `Appartamento-A`:

```text
Appartamento-A/
  Da_smistare/
    gas-a.pdf
```

2. Wait for Dropbox to finish syncing.
3. Open Robin. Robin reads the new PDFs of every `Da_smistare` each time it opens; if the notice at the top says the folder is read-only, it reads them once the notice is solved. If Robin is already open, go to «To review» and press the round button with the tray and the arrow next to the title (see «Check Da_smistare» below).

To open the folder, in an apartment's «Bills» tab press «⋯» beside «Add bill» and choose «Open the Da_smistare folder». The item is only in the app, and only if the folder already exists.

What happens next, two cases:

- The reading passes all the checks and the apartment's codes match: Robin records the bill by itself and moves the PDF into the apartment's `Bollette` folder, in a subfolder by type and year of issue, for example `Bollette/Gas/2026/`. A message says «Robin recorded one bill by itself and moved its PDF: you will find it in History.» It can be undone from there (see below).
- Something does not add up: the bill waits in «To review · Documents» (see below). A bill with an amount of zero or less (for example a credit note), or with the end of the period or the issue date more than 12 months in the future, always waits, even from a trusted supplier: the reason says what to check on the PDF; if it is right, confirm it.

The same PDF put in twice is recognised and not recorded again. Robin never reads or moves a file whose name ends with `_archivio`. Robin learns the apartment's codes by itself: when you confirm a bill in «To review», its POD or PDR become codes of the apartment (see below and [Apartments and utilities](02-appartamenti-e-utenze.md)).

## What stays in Da_smistare

When Robin reads `Da_smistare` and finds the PDF of a bill already recorded:

- if the same copy, identical, is in `Bollette`, it moves the one in `Da_smistare` to the computer's Trash (on Windows the Recycle Bin), but not at once: the first time it only points it out («1 PDF already recorded: Robin moves it to the Trash at the next reading, after 10 minutes.»), and it moves it at a reading made at least 10 minutes later, when you open Robin again or press «Check Da_smistare». This way, if two of you work on the folder, Dropbox has time to sync. The message then says, for example, «28 PDFs already recorded, moved to the Trash.» Robin never deletes the file: you can put it back from the Trash;
- if the copy in `Bollette` is missing, it moves it there: «1 PDF already recorded, moved from Da_smistare to Bollette.»;
- if it cannot (there is no Trash, as on some network drives, another file has the place in `Bollette`, the folder is read-only), the PDF stays where it is and Robin tells you. On Windows a PDF open in another program does not move: Robin says that «it is open in another program»; close it and press «Check Da_smistare».

What stays and Robin does not read or cannot file is in the yellow strip at the top of «To review», one line per reason: a recorded PDF that could not be moved, a PDF that may be of a bill already recorded but with a different file, a PDF that cannot be read, a file that does not end in `.pdf`, a folder. A file with a name Robin cannot read (for example with `:`, which the Mac puts in place of a `/` typed in the Finder) is not read: rename it as the strip says. If Robin cannot start the PDF reader it says so once, and the bills stay in `Da_smistare`. The message at the bottom points you to the strip only when there is something new since the last reading. An Excel file in `Da_smistare` is not read: a bank statement is imported in «Transactions» (see [Accounts and bank statements](04-conti-ed-estratti.md)). With more than three files, «Show the files» opens the names. Hidden files and those that end with `_archivio` are not in the list. A document waiting in «To review», or one you set aside with «Not a bill», stays in `Da_smistare`: Robin never puts it in the Trash. The same goes for a PDF with several documents, recorded in parts; these files are not in the list.

## Check Da_smistare without opening Robin again

When: you put a PDF in `Da_smistare` while Robin was open.

1. In the menu on the left open «To review».
2. Next to the title press the round button with the tray and the arrow («Check Da_smistare» when you move the mouse over it or reach it with the Tab key).

What happens next: Robin reads the `Da_smistare` folders of all the apartments again, as when it opens; while it reads, the arrow keeps going down into the tray and the button cannot be pressed again. At the end a message says «No new documents.», or «1 new document.» or «3 new documents.», and the list is updated. The bills Robin records by itself are named in the same message, as at opening. The warnings of the reading (an empty file to remove by hand, a bill of the same type and period as another, a reading that stopped) are not in the message: they stay in a yellow strip at the top of «To review», in both tabs, until you close it with «×». A later reading or import adds its warnings to the strip; the list of what stays in `Da_smistare` is always that of the latest reading. Each time warnings arrive, the message at the bottom says how many there are and that they are in «To review», so you know it from another page too. When you close Robin the strip is gone. When no `Da_smistare` holds a file to read or to point out the button is off and says «Da_smistare is empty»: it comes on again by itself when a file arrives and you go back to Robin. The button is busy, with the arrow going down, also while Robin reads at opening or after «Import from another folder». With the folder read-only the button is off and says «Read-only».

## Review a document

When: Robin is not sure of what it read, and the item waits for your confirmation. Until you confirm it, it does not go into the data.

1. In the menu on the left open «To review». The «Documents» tab is the first. Next to the word «Documents» a number says how many items are waiting (if transactions are waiting too, «Transactions» has its own): moving the mouse over it you read the sentence, for example «One item is waiting for your confirmation: until you confirm it, it does not go into the data.»
2. On the left you see the PDF. Above it there is «1/3», between the round arrows ‹ (previous) and › (next), and next to it the document type and the apartment. With the «Previous page», «Next page», «Zoom out» and «Zoom in» buttons you look at the whole bill; when you choose a field, the PDF highlights where Robin read it. If you changed page or zoom with these buttons, while you fill in the fields the PDF stays where you left it (the point read is highlighted only if it is on the page you are looking at); it starts from the beginning when you move to another document. The PDF box is as tall as the window: even zoomed in, the buttons stay at the top and only the page scrolls. In the app, the file name above the PDF is a link: it opens it with the computer's PDF reader.
3. On the right, at the top of the box, a yellow row says why the document is waiting; the fields not read are in a single row («2 fields not read: number and due date»). If there are more than three reasons you see one: «Why it needs confirming» opens the others. The row of the consumption alarm ends with «Consumption thresholds», which leads to «Settings». Then the fields: first those under «To check», then those under «Read with certainty». The fields, in this order, are «Type» (not there for a TARI notice), «Supplier», «Invoice number», «Issue date», «Start of the period», «End of the period», «Amount», «Due date». They go in pairs: «Invoice number» with «Issue date», «Start of the period» with «End of the period», «Amount» with «Due date»; «Type» and «Supplier», and a field left alone in its group, take the whole row. Dates are written `dd/mm/yyyy`, amounts like `€ 46,20`.
4. Correct what is wrong. Choose the «Apartment» (usually the one of the `Da_smistare` folder the PDF was in).
5. Press «Confirm», at the bottom of the box.

Other choices:

- The «›» arrow at the top moves to the next document, without deciding; from the last one it goes back to the first. What you wrote stays there.
- «⋯» (More actions), at the bottom left, has, in this order, «Not a bill», which sets the document aside («Document set aside: it is not a bill.»), and «Open the PDF» (only in the app, for a document Robin could not read: for the others the file name opens it), which opens it with the computer's app. If you made a mistake, you bring it back to «To review» with «Undo» in the message or from History.
- For a TARI notice the data are not changed: choose the apartment and, if the notice is shared, which apartment each utility belongs to, then press «Confirm».

What happens next: a message says «Bill saved in Appartamento A.» with «Undo». The PDF goes into the archive folder; if it could not be moved, the message says «the PDF stayed in Da_smistare». When nothing is left, the page says «Nothing to review», with Robin asleep. If the PDF is gone, Robin says «The PDF of this document is no longer in Da_smistare: it may have been removed or replaced. If the bill came again, it is another document to review: remove this one with «Not a bill».»

If you confirmed the bill without changing any field, from then on Robin trusts its supplier: the next bill of the same supplier, if the reading is clean, it records by itself. The exceptions are the bills that always wait, such as a credit note (see «Have Robin read a bill» above). A confirmation in which you corrected a field does not make the supplier trusted: until it is, Robin still asks. Trust applies to the supplier, so to all the apartments that receive its bills. To be always asked for confirmation, untick «Record automatically» on its row, in the «Building fees» tab, under «Suppliers» (see [Building fees](08-condominio.md)).

In every bill Robin looks for the POD (the form `IT001E…`) and the PDR (14 digits, only if «PDR» or «Punto di riconsegna» is written next to it), whatever the supplier. With every bill you confirm, even if you corrected a field, Robin learns the codes of its utility: the POD of the electricity, the PDR of the gas (the customer code only if the bill has neither POD nor PDR, and only if the supplier's profile can read it: today none does, so water bills and the others without POD or PDR teach nothing and always need confirming). It adds them to the apartment you chose, so from the next bill it recognises them. A code another apartment already has is not added: the bill is saved anyway. You find them, and remove them, in the apartment's «Edit», under «Utility codes» (see [Apartments and utilities](02-appartamenti-e-utenze.md)). «Undo» of the confirmation, from the message or from History, also removes the codes that confirmation had added; those the apartment already had stay.

The bills that arrived before the supplier became trusted stay in «To review»: Robin does not record them by itself. If some have a clean reading, a row with the green Robin appears at the top of the list: «3 bills are from trusted suppliers and were read without doubts» and the «Record all 3» button (with only one, «Record»). Press it: Robin records them all together and moves their PDFs, as if it had read them now. The message says «3 bills recorded.» with «Undo», which brings them all back (the PDFs go back to `Da_smistare` and appear again in «To review» the next time Robin opens); each one can also be undone from History. The others stay in «To review» with their reason. A bill whose recording you have already undone does not count: you decide, one by one. If the folder is read-only, the button is off.

If the bill is already there, Robin says so under the buttons: «This bill is already recorded.» or «This bill may already be recorded: check the bills of this apartment.»

## Add a bill by hand, with or without PDF

When: the bill has no PDF, or Robin cannot read it. It counts in the settlement like a bill read by Robin.

1. In the apartment's «Bills» tab press «Add bill». The «Add bill» panel opens above the list: at the top type, supplier and number, then the groups «Period», «Amount», «Dates» and «Options».
2. Choose the «Type» (Electricity, Gas, Water, Internet, Other) and write the «Supplier».
3. Write «Start of the period», «End of the period» and «Amount». If the period ends before it starts, Robin says «The period ends before it starts.»
4. If you like, write «Number», «Issue date» and «Due date».
5. Under «Options» tick what you need: «Outside the settlement», «Not shared with tenants», «Credit note». A credit note is written with the positive amount: Robin subtracts it.
6. If you have the PDF, press «Choose the PDF…» and choose the file. Robin puts a copy of it in the apartment's `Bollette` folder, in a subfolder by type and year (for example `Bollette/Gas/2026/`); the file chosen stays where it is. Without a PDF, leave it.
7. Press «Add bill».

What happens next: the message is «Bill added.» or «Bill added with its PDF.», with «Undo». If the bill falls outside every lease year, Robin says so («you will find it in Past periods»).

If there is already a bill with the same supplier, number, period and amount, Robin does not add it and says «If it is the same bill without a PDF, use «Link the PDF» in its row.» If the PDF already belongs to another bill: «This PDF already belongs to another bill.»

## Link the PDF to a bill without PDF

When: you wrote a bill by hand and now you have the PDF.

1. In the «Bills» tab find the row of the bill and press the file icon with the «+» next to the name («Link the PDF»).
2. Choose the PDF file.

What happens next: the message is «PDF linked to the bill.» with «Undo», and next to the name there is the «PDF» file icon. A bill that already has its PDF cannot be linked again.

## Mark a bill as paid by hand

When: you paid a bill but the debit is not in the bank statement (for example you paid it at the post office). Once marked as paid, it counts in the settlement for its amount until you find the debit: from then on the debit counts.

1. In the «Bills» tab find the row of the bill and press the yellow «€» in the «Status» column (when you move the mouse over it, it says the status and «Mark as paid»). The panel opens right under the row.
2. Check the «Payment date»: Robin suggests the due date, or today if it is due later. It cannot be after today.
3. If you like, write a «Note».
4. Press «Mark as paid».

What happens next: the message is «Bill marked as paid by hand. It can be undone from History.»; the row is «Paid», in the debit column there is «Paid by hand on» and the date, and the note is under the name. A bill counted by a closed period cannot be marked: its «€» has the padlock and, when you move the mouse over it or reach it with Tab, says why.

### Several bills together

1. In the «Bills» tab tick the box of the bills paid: it is only on the rows with the yellow «€» that can be pressed. The bar above the list says how many you have chosen.
2. Choose the date in the menu: «on the due date» (each bill its own due date, or today if it is due later), «today», or «another date…» and write a day that is the same for all, not after today.
3. Press «Mark all 2 as paid» (the number is that of the bills chosen).

What happens next: a single message, for example «2 bills marked as paid by hand. They can be undone from History.», with «Undo» for all; in [History](13-annullare-e-riparare.md) there is a row for each bill. If one could not be marked, the message says which one and why; if none is marked, the error stays in the bar and so does the choice. Changing a filter clears the choice, so bills you don't see are not marked. The note is written only by pressing the «€» of the single bill.

## Open the PDF of a bill

In the row of a bill that has the PDF, next to the name, there is the «PDF» file icon («Open the PDF»): it opens the file with the computer's program. If the file was moved or renamed, Robin does not find it.

## Import the bills from another folder

When: the bills of the current year are already in another folder of your computer, for example the owners' one. Robin never reads or writes in the owners' folders: you choose the files, every time.

1. In the apartment's «Bills» tab press «⋯» beside «Add bill» and choose «Import from another folder». The same command is on the Home page, in the «This year’s bills» box, as long as an apartment has no bill yet (with more than one apartment there is a button for each, «Import for Appartamento A»).
2. Choose one or more PDFs.

What happens next: Robin copies the PDFs into the apartment's `Da_smistare` and reads them as at opening. The files chosen stay where they are and Robin does not remember the folder. The message only says how many: «Robin copied 3 PDFs into Da_smistare.» It also says how many were already there («One PDF was already there or Robin already knows it: it was not copied.»), how many end with `_archivio` and how many could not be copied (they are not PDFs, cannot be read or are too large). The button is only in the app, and not when the folder is read-only.

## Bills spanning two periods

When: a bill covers months of two settlement periods.

The bill appears in every period it touches. The row says «Spans two periods: € 31,00 in this one», that is the part of that period, or «Spans another period» if it is not counted yet. There is only one PDF, in the apartment's `Bollette` folder (for example `Bollette/Gas/2026/`): there is no copy for each period.

If the bill touches a period already closed, the bill is saved anyway and counts in the supplementary settlement. Under the period appears «The settlement 2025-26 is closed: the bill just added counts in its supplementary settlement. To reopen it: Settlement 2025-26.» The link leads to the Settlement, where there is «Reopen the settlement» (see [Settlement and Excel](10-conguaglio-ed-excel.md)). In a closed period «Link the PDF» is off on the bills the closing has already counted, and at the top there is «Closed period: to change it, reopen it from Settlement.»

## Duplicate warning

When a bill has the same type and the same start and end months as another, Robin says so, but saves anyway. The message is «Note: there is already a bill of the same type and the same period: …». It appears in the message after «Add bill»; after «Confirm» or «Record all N» in «To review» and when `Da_smistare` is read it is in the yellow strip at the top of «To review» («check in Bills»). An adjustment bill (a supplier's «conguaglio») covering a longer period does not give the warning. If it really is a duplicate, undo it (see below).

## Shared TARI notice

A TARI notice for two apartments goes into the `Da_smistare` of one of the two. The first time, in «To review», under «Which apartment each utility belongs to», choose the apartment of each utility: Robin remembers it for the next notices. If a utility belongs to an apartment you do not have in Robin, choose «Not in Robin»: Robin records only the share of your apartments, still matches the debit of the whole notice, and the share of the other utility goes to no tenant (you read it in «How the share is calculated» as «Not in Robin»). If you add that apartment later, choose it on the next notice. When there is a utility to choose, the ones Robin already knows are just above, on a line with amount and apartment. Robin creates an instalment for each apartment, with its share (more instalments if the notice is split into stretches of months). In «Apartment» choose the one that pays the notice, one of the two, then press «Confirm». The PDF goes, like the other bills, into `Bollette/Rifiuti/` of the apartment you put it in (or chose in «To review»), in the folder of the year: it is one file only, there is no copy in the other apartment. The notices recorded when the PDF stayed in `Da_smistare` are filed at the first reading.

**Example.** A notice for January–April 2026 of € 165,00, with `UTENZA-A` at € 90,03 and `UTENZA-B` at € 74,97. It gives one instalment for Appartamento A and one for Appartamento B.

### How the share is calculated

When the debit of a TARI notice is in the bank statement, in «Bills» there is an «i» next to the name of the notice. Press it to open «How the share is calculated» under the row; press it again, or press Esc, to close it (from the «i» the first Esc closes only the tooltip). It shows:

- **Notice**: the number and the issue date, if Robin read them;
- **Months assigned**: the months the notice covers in the settlement;
- **Debit**: the whole amount, the date and the account that paid.

If the notice is for more than one apartment there is also a table, with each one's part on the notice and its share of the debit.

If the account of another apartment paid, there is a line for each apartment that owes, with how much and to whom. The figure is what «Balance between accounts» counts for that notice: if the bank took a fee, the line says how much of it is included.

There is no «i» if something is missing: the debit is not yet in the bank statement, the match with the debit is only proposed and not confirmed yet, another apartment's part of a shared notice is missing or not matched, the notice was confirmed by hand for a past year, it was paid with more than one debit, or the debit also pays other items.

For the notices recorded before Robin kept the number, the number is not shown: you find it on the PDF. The whole account of each notice is also in the «TARI» sheet of the file for the owners only (see [Settlement and Excel](10-conguaglio-ed-excel.md)).

## Undo a bill

When: Robin recorded a wrong bill, or you added a bill by hand by mistake.

1. Open «History» in the menu on the left.
2. Find the row of the bill: press «⋯» on the right of the row and choose «Undo». Right after the recording you can also press «Undo» in the message.

What happens next: for a bill read by Robin the PDF goes back to `Da_smistare` («Undone: the bill is no longer recorded and its PDF is back in Da_smistare.»): Robin reads it again as soon as you open «To review», where the bill waits for you to confirm it. If it does not go back by itself, the message says «move it yourself». For a bill written by hand the copies of the PDF made by Robin stay in the apartment's Bollette folder: remove them yourself if they are not needed. If a payment is already linked to the bill, Robin refuses. If the bill counts in a closed period, first reopen the period. Other ways to undo are in [Undo and repair](13-annullare-e-riparare.md).

## Related pages

- [Accounts and bank statements](04-conti-ed-estratti.md)
- [Reconciliation](06-riconciliazione.md)
- [Settlement and Excel](10-conguaglio-ed-excel.md)
