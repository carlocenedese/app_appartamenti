<!-- ARGOMENTO: Bills and bank -->
<!-- FONTE: d4615242cc3a0bce -->

# Accounts and bank statements

Each apartment has its own bank account. Robin reads the bank statement you download from the bank and takes the money received and the debits from it; you then find them in «To review · Transactions».

## Import a bank statement

When: at the start, and then every time you want Robin to see the new transactions of an account.

1. On the bank's website, download the «Lista operazioni» (transaction list) as XLSX. Robin does not read other file formats.
2. In the menu on the left, open «To review» and then the «Transactions» tab.
3. Press «Import bank statement». A panel with the same title opens.
4. Press «Choose the file…» and choose the XLSX file. The file name appears under the button. The period and the account are read from the file: you don't write them.
5. Press «Import».

What happens next: a message says how many transactions are new, how many were already there and how many rows were set aside, for example «Bank statement imported: 12 new transactions, 3 already imported.» The new transactions appear in the list of «To review · Transactions». Robin matches some of them by itself, and you confirm the rest (see [Reconciliation](06-riconciliazione.md)). A copy of the file goes into the `Riservato_proprietari` folder (owners only), in a subfolder with the apartment's name (without spaces, for example `Appartamento-A`) and then one for the lease year, like this:

```text
Riservato_proprietari/
  Estratti_conto/
    Appartamento-A/
      2025-26/
        2026-09-30_Estratto_NomeBanca_2026-09.xlsx
```

A transaction already imported from an earlier bank statement is not recorded twice. If you import the same file twice, Robin says «This bank statement was already imported.»

The «Import bank statement» button is only in the app, not in the trial version in the browser.

## The account is created with the first bank statement

When: the first time you import the bank statement of an account Robin does not know, even in a group that has no bank yet.

Robin recognises the account from the number written in the file. If it does not know it, the panel shows two more fields and the message «Robin does not know the account of this bank statement yet: choose the apartment and write its IBAN.»

1. Choose the «Apartment» the account belongs to.
2. Write the «IBAN of the account». The IBAN looks like this: `GB82 WEST 1234 5698 7654 32` (example).
3. Press «Import» again.

What happens next: Robin creates the account, saves the bank's format and imports the bank statement in a single operation. It asks for the IBAN only once: from the next time Robin recognises the account by itself. If the apartment already had an account without an IBAN, Robin adds the IBAN to it and does not create a second one.

If you have just created an apartment, its account is linked right here, with the first bank statement: see [Apartments and utilities](02-appartamenti-e-utenze.md).

## When the import is refused

Robin does not import and says why in one sentence. The most common cases:

- «The file is not a bank «Lista operazioni» that Robin can read.» You chose another kind of file: download the «Lista operazioni» again.
- «The bank statement does not say its account: Robin cannot import it.» and «The account number in the bank statement is hidden: download the bank statement again with the account in full.»
- «The IBAN does not match the account named in the bank statement: check it.»
- «The bank statement does not say its period: Robin cannot import it.»
- «A row is outside the period written in the bank statement: the file seems to have been changed.» Don't change the downloaded file.
- «The IBAN is not valid: check it.» and «This IBAN already belongs to another account, and it is not the one of the bank statement: check it.»
- «The folder needs checking: nothing can be written for now.» See [Undo and repair](13-annullare-e-riparare.md).

## Read the names of transactions already imported

When: you imported bank statements with an older version of Robin and the transactions do not have the name of who paid or received.

At the top of «To review · Transactions» you see the sentence «A transaction imported earlier does not have the name of who paid or received: Robin can read it from the description.» (with the number, if there is more than one). Press «Read the names».

What happens next: Robin writes the name in the transactions and says so in a message with «Undo». Transactions in a closed settlement period stay without a name. If you don't see the sentence, there is nothing to read.

## Rows set aside

A row that looks like a duplicate of a transaction Robin already has (same account, same day and same amount, written in other words), or that the bank still marks as pending (not yet booked), is not recorded by itself. The import message counts them as «rows set aside» and adds «Rows set aside look like duplicates or are still pending: decide in «To review · Transactions» whether to keep or exclude them.»

When: you imported two bank statements that overlap and the message counts some rows set aside.

1. Open «To review» and then the «Transactions» tab. At the top there is the list «Rows set aside»; the number next to the word «Transactions» counts these rows too, as do those of «To review» on the Home and in the menu on the left.
2. Each row has the date, the bank's words, the account and the amount. Under them, after «Already in Robin, same day and amount:», there are the words of the transaction Robin already has: compare them. If that transaction was excluded, it says so in brackets. A row still pending says «Row still pending at the bank.» instead.
3. If it is another transaction (for example two different debits of the same amount on the same day), press «Keep»: Robin records it. If it is the same transaction, press «Exclude»: the row is not recorded.

What happens next: the message says «Row kept: the transaction has been recorded.» or «Row excluded.», and the row leaves the list. In «History» the choice is the row «Movimento dell’estratto tenuto» or «Movimento dell’estratto escluso», and it has no «Undo» of its own, as the line under the title of the list says. A row still pending leaves the list by itself when a later bank statement brings it booked with the same words.

If you made a mistake (the «i» beside the title of the list says it too):

- you pressed «Keep», but it was the same transaction: in the list of transactions, further down, tick the transaction the row wrote, choose the «Reason» «Duplicate» and press «Exclude with reason» (see [Reconciliation](06-riconciliazione.md)); if the transaction is already matched or classified it is no longer in that list: first undo that confirmation from History;
- you pressed «Exclude», but it was another transaction: undo the import of the bank statement from «History» (see below) and import it again. If some of its transactions are already confirmed, those confirmations must be undone first. A later bank statement with the same row also brings it back to the list.

**Example.** The first bank statement has a debit of 50,00 € on 10 October. The second one, which covers the same days, brings it in other words and also has another debit of 50,00 € on the same day, from another supplier. Robin sets both rows aside. On the first you press «Exclude», because it is the same debit; on the second you press «Keep», because it is a real debit.

## Undo an import

When: you imported the wrong file.

1. Open «History» in the menu on the left.
2. Find the row «Importato un estratto conto: …»: press «⋯» on the right of the row and choose «Undo». You can also press «Undo» in the message that appears right after the import, within a few seconds.

What happens next: the transactions of the bank statement are no longer there, and the message says «Undone: the bank statement and its transactions are no longer there.» The copy of the file in `Riservato_proprietari` stays: remove it yourself if it is not needed. Robin refuses if a transaction of the bank statement has already been confirmed (first undo those confirmations, from the most recent) or if another bank statement has the same transactions. Other ways to undo are in [Undo and repair](13-annullare-e-riparare.md).

## Example

`user1` downloads the «Lista operazioni» of Appartamento A from October 2025 to September 2026. In «To review · Transactions» they press «Import bank statement», choose the file and press «Import». Robin does not know the account: `user1` chooses «Appartamento A», writes the IBAN and presses «Import» again. Then they go on to [reconciliation](06-riconciliazione.md).

## Related pages

- [Bills](05-bollette.md)
- [Reconciliation](06-riconciliazione.md)
- [Undo and repair](13-annullare-e-riparare.md)
