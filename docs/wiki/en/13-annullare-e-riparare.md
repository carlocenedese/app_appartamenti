<!-- ARGOMENTO: Tools -->
<!-- FONTE: 3615985fa0aeda55 -->

# Undo and repair

Robin never deletes anything from the disk: at most it moves to the computer's Trash a PDF left in `Da_smistare` that is already filed, identical, in `Bollette` (see [Bills](05-bollette.md)). Everything it writes stays in the change log and almost everything can be undone. An undo is a change too. If the folder has a problem, Robin says so at the top of the screen and gives you the button to fix it.

## Undo straight away, from the message

When: you have just done something and noticed a mistake.

After most actions a message appears at the bottom, with the «Undo» button. The message stays a few seconds; it stops if you hover over it with the mouse or reach it with the keyboard. If you press «Undo» the thing is removed and a new message says how it went. If the message says «It can be undone from History» or «It can also be undone from History», you can undo later, from the «History» page.

## Undo later, from History

When: you want to undo something done earlier, by you, by user2 or by Robin by itself.

1. In the menu on the left open «History». The «i» next to the title says «What Robin did by itself and the latest changes of the group, by day.»
2. The operations are grouped by day, in the order chosen in «Order» (newest first to start with). Each day has its own title: «Today», «Yesterday», then the date, for example «Tuesday 16 December» (with the year if it is not the current one, «Tuesday, 16 December 2025»). Each row has on the left an icon for the kind of operation (the bill with the icon of its type, payments, transactions and internal transfers, taxes, apartments and tenants, settings, settlement periods; the clock for the rest). Then it says what was done (with the dates as `dd/mm/yyyy`; the summary stays in Italian, as it is saved) and, below, by whom, with their small image («Robin», with the indigo robin, for what it did by itself, or the name of whoever did it), at what time and for which apartment, for example «Robin · 09:12 · Appartamento A». The history is only here: the Home does not show it.
3. To filter, press «Filter», to the right of the title: a box opens with «Apartment» («All», one of the apartments, «No apartment»), «Who» («All», «Robin» for what it did by itself, or a person in the group) and «Order», a button that says the current order: «Newest first»; press it to switch to «Oldest first», and again to switch back. With more than three apartments the «Apartment» filter becomes a drop-down menu; «Who» becomes one with more than two people. Each choice applies at once; the box closes with «Close», with Esc or by pressing outside it. The active filters appear under the title, for example «Appartamento A ×» or «Robin ×»: the «×» removes that filter. The button says how many there are, for example «Filter (2)». The filters apply to the whole log, not only to the rows already loaded, and stay while the app is open. On this page there is no apartment choice at the top.
4. To undo a single row press «⋯» on the right of the row and choose «Undo».
5. To undo several together press «⋯» on one of them and choose «Select»: that row is ticked and a box appears on the other rows that can be undone. In place of «Filter» and the active filters, the red «Undo N» button and an «×» appear. Tick the others and press «Undo 2» (the number is that of the ticked rows). Robin asks «Undo 2 changes?»: press «Yes, undo 2» to undo them, or «No» to go back to the choice without undoing anything. Robin undoes them starting from the most recent, whatever order you chose, and stops at the first one that cannot be undone. The «×» leaves without undoing. If you do not see everything, press «Show more».

While you tick, Robin checks at once whether the chosen changes can be undone together. If one can only be undone together with another made later, a warning under the title says which («… can only be undone together with …, made after it.»), with the «Add to the selection» button, which ticks that one too. If one cannot be undone now, the warning says so («… cannot be undone now.»). While there is a warning, «Undo N» is turned off. A change added this way but not shown on the page (because of a filter, or further down) appears as «Also chosen: …»; if you untick the row that asked for it, it also leaves the selection. The check covers what you wrote by hand; for the rest, the undo itself does it.

What happens next: a message says what is back as it was. For example:

- a bill recorded by Robin: «Undone: the bill is no longer recorded and its PDF is back in Da_smistare.»;
- money received or a match: «Undone: the transactions go back to To review.»;
- a document set aside: «Undone: the document goes back to To review.»;
- an import: «Undone: the bank statement and its transactions are no longer there.»;
- an apartment: «Undone: the apartment is no longer there. Its folders stay, as Robin never removes anything: remove them yourself if they are not needed.»

An undo never removes files. After an undo the files created (copies of PDFs, a bank statement copied into `Riservato_proprietari` (owners only), the folders of an apartment) stay where they are: remove them yourself if they are not needed.

A single «Undo» is enough for a classification with «Remember»: it removes the classification and also the outgoings that Robin had classified by itself with that rule, which go back to «To classify» (see [Outgoings and internal transfers](07-uscite-e-giroconti.md)). If one of those outgoings already pays an item of «Due dates and payments», is the expense of a recovery or is assigned to a tax, Robin refuses: first remove that link. If you changed one of those outgoings later (for example with «Change apartment»), Robin refuses and says so: first undo that change from History, then try again.

If a row has no «⋯», that thing cannot be undone from here, or a closed period holds it (the row at the top says which): during the selection its box is there but cannot be ticked. The closing, the reopening, «Mark as sent» and the marks of the period are undone from History, starting from the most recent. If another operation was made on the settlement afterwards, Robin says to undo that one first; if the data of the period changed (for example a bill arrived), undoing the closing is refused until you undo those changes. The settlement can also be reopened with «Reopen the settlement»: the earlier closing stays in Past periods (see [Settlement and Excel](10-conguaglio-ed-excel.md)).

## When Robin refuses to undo

Robin refuses with a sentence that says why, under the title and without changing anything; the rows stay ticked, so you can try again. The most common reasons:

- «It cannot be undone: it was undone already.»
- Other data depend on what you want to remove (for example a payment linked to a bill, or transactions of a bank statement already confirmed). Undo those first, starting from the most recent: «first the changes made afterwards on this item must be undone».
- The thing changed afterwards (someone changed the same data).
- The settlement period is closed: «It cannot be undone: it would change a closed settlement period. First reopen it in «Settlement».» At the top of the list «The 2025-26 settlement of Appartamento A is closed: to change what counted, reopen it from Settlement 2025-26.» also appears, with the link to the Settlement tab, where «Reopen the settlement» is. Those rows have no «⋯».
- The folder has a problem: «It cannot be undone: the folder needs checking. Look at the status of the folder, then try again.»

If an operation touched several things, the undo can work in part: «Undone in part: what changed afterwards, what other data depend on or what is in a closed period stays as it is.»

**Example.** You linked `UTENZA-A` to the wrong apartment. In «History» press «⋯» on the row and choose «Undo»; then link it again to the right apartment (see [Apartments and utilities](02-appartamenti-e-utenze.md)).

## Where each thing is undone

| What                                                                                           | Where                                                                                                       |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| An imported bank statement                                                                     | «History», row «Importato un estratto conto…» (see [Accounts and bank statements](04-conti-ed-estratti.md)) |
| A bill recorded or added by hand, a linked PDF                                                 | «History», or «Undo» in the message (see [Bills](05-bollette.md))                                           |
| Money received, a match, an automatic payment                                                  | «History» (see [Reconciliation](06-riconciliazione.md))                                                     |
| The classification of an outgoing, a confirmed internal transfer, a repayment recorded by hand | «History» (see [Outgoings and internal transfers](07-uscite-e-giroconti.md))                                |
| The purpose of an internal transfer                                                            | «⋯», «Change the purpose…» in «History»                                                                     |
| A bill rejected with «Not this bill»                                                           | «History»: the bill is proposed again for that transaction                                                  |
| An excluded transaction                                                                        | «History», or «Send back for review» after opening it from Search                                           |
| A closed settlement                                                                            | «Reopen the settlement» in the Settlement tab (see [Settlement and Excel](10-conguaglio-ed-excel.md))       |

## A notice at the top of the screen

When the folder has a problem, Robin writes it in a box above the content of every screen, with the button to solve it. While there is a problem the folder may be read-only: you can look but not change anything. The «Read-only» notice and the «Upgrade the data» button are explained in [Getting started](01-primo-avvio.md).

### Interrupted operation

If the computer switches off or Dropbox stops in the middle of a change, the box says «Some data are not yet as the change log says.» Usually Dropbox is still syncing: wait a few minutes. If the box stays, press «Repair».

What happens next: «Folder repaired.» If some data cannot be repaired by themselves, Robin says so («wait for Dropbox to finish and try again; if it persists, they need fixing by hand»). If it says it could not complete some repairs, check that Dropbox is on and that there is space on the disk, then try again.

### Two versions of the same data

If user1 and user2 change the same data while Dropbox is not syncing, there are two versions. The box says «Some data were changed on two computers at almost the same time.» and until you choose, the folder is read-only.

1. Press «Choose the version». «Choose the version to keep» opens.
2. For each version you see who saved it, when and what they wrote (a row of the change log).
3. On the right version press «Keep this one».

What happens next: «Version kept.» If there are more items to choose, you choose them one at a time. The other versions stay in the change log, they are not lost. To choose, Robin must know who you are: if it does not, it says «choose your name at the first start». If the choice does not work (maybe it was already made on the other computer), use «Check again».

### Files that cannot be used

Other boxes say «Some files of the folder cannot be used.» or «Dropbox has created conflicted copies.» The button is «Check again»; «Show the files» lists which ones they are.

- Close the programs that may keep the files open (Excel, the antivirus), wait for Dropbox to finish and press «Check again».
- A damaged file is restored from the version history of Dropbox, without deleting it.
- A conflicted copy must be compared with the original file and, if it is not needed, moved out of the `_app` folder (Robin's own data). Robin does not choose by itself.

### An empty or damaged file of the change log

It can happen if the computer goes off while Robin is saving, or if syncing brings half a file. The box says «A file of the change log is empty or damaged.», with the name of the file, and the folder is read-only. At the start the same box is on the «Read-only» card.

1. Wait for the sync to finish and press «Check again»: if the file was still arriving, the box goes away.
2. If it stays and «Set aside» is under the name of the file, press it. Robin offers it only when it sees that the file left nothing in the data.
3. If «Set aside» is not there, restore the file, without deleting it, from an earlier version (for example from the version history of Dropbox) or from a backup, then press «Check again».

What happens next: «File set aside.» Robin moves the file to the folder `_app/journal-danneggiati`, without deleting it, and the folder can be changed again. The change that file recorded is not in the data: check the last change you had made and, if it is missing, make it again. If Robin says «The file could not be set aside. Try again in a moment.», the file is still in its place.

To go back: if afterwards «Some data are not yet as the change log says.» appears and «Repair» does not work, the file set aside was needed: on another computer it was whole. Put it back in `_app/journal` from `_app/journal-danneggiati` and press «Check again»; if it is still empty or damaged, restore it from an earlier version (for example from the version history of Dropbox) or from a backup.

## Missing references

Robin can list the data that point to missing data, but today this operation has no screen: ask whoever looks after Robin.

## Related pages

- [Getting started](01-primo-avvio.md)
- [Reconciliation](06-riconciliazione.md)
- [Settlement and Excel](10-conguaglio-ed-excel.md)
