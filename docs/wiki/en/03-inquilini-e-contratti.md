<!-- ARGOMENTO: First steps -->
<!-- FONTE: 69d247ba0093a6c0 -->

# Tenants and contracts

Who lives in each apartment, since when and on what terms. Here you find the list of tenants, how to add one, correct one, record a tenant change, prepare a reminder and read a tenant's page.

## Who is paying: Rents and payments

When: you want to see at a glance whether the tenants of an apartment are up to date.

1. Open the apartment from **Apartments**.
2. Stay in the **Rents and payments** section.
3. To look at another lease year choose it in the **Lease year** selector at the top: there are all those of the apartment's contracts, from the first month of the first contract to the last month of the last one (a 3+2 has five). Robin opens on today's and remembers the choice while it stays open.

You see the lease year, the title **Are the tenants up to date?**, three figures (**Expected up to …**, **To receive**, **Deposits**; what was received is in the **Total** row of the table) and a table with one tenant per row and one month per column. Each month has a sign: **Received**, **Partial**, **Not received**, **To verify** or **Not due yet**. The legend is behind the «i» of the titles: the deposit's next to **Deposit**, the months' next to the title **Are the tenants up to date?**, which also says what up to date means: every month up to today paid in full. Under the title there is the count, for example «3/5 up to date». The legend opens when you move the mouse over the title of the column, press the «i» or click a sign of the column. A deposit paid has the empty green sign; when the tenant's folder also has the deposit form and the signed form, the sign is solid green (**Deposit paid, documents in order**).

In a past lease year **Expected up to …** reaches the last month of the lease year; in a future one nothing is expected yet.

What happens next: a month becomes **Received** when Robin finds the rent in the bank statement (see [Reconciliation](06-riconciliazione.md)). At the top, next to the lease year, **Record a payment** is for one or more rents the bank statements do not show (here all of this tenant): if the bank transfer comes with a bank statement, confirm it in To review instead, because recording it here as well would count it twice.

## The list of tenants

When: you want to see all the stays of an apartment in a period.

1. Open the apartment and press **Tenants**.
2. At the top choose the **Period**: Robin shows the tenants present in that settlement period.

The table has these columns: **Tenant** (with the room), **Situation**, **Stay**, **Rent + flat-rate contribution**, **Deposit**, **Documents**, **Notes** and a button to open the page. A tenant with something to fix has the sign **Page to complete** next to the name.

The **Situation** can be **Normal**, **Arriving** (moving in with a tenant change that has not happened yet), **Successor** (has already taken over from someone), **Leaving** (leaves, but is still there) or **Left**. **Arriving** and **Leaving** have the empty circle, because they are not a problem: they are things about to happen. Red stays for what must be fixed. The signs of the **Documents** column are **Documents in order**, **Signature missing**, **Documents incomplete** and **Folder not created or not readable**: moving the mouse over the sign you see what is missing. For the signs and the forms see [Deposit and Word forms](11-caparra-e-moduli.md).

When a tenant is about to be replaced, a notice appears at the top: «Inquilino Uno leaves on 30 September: Inquilino Due takes over from 1 October.» (with the real names and dates). The «i» before the period reminds you that the personal data stay in the part reserved for the owners and do not end up in the Excel files or in the messages.

What happens next: press the name or the arrow at the end of the row to open the tenant's page. If the period has no tenants, the page says so. If the apartment has no period yet, it first needs a contract: see [Apartments and utilities](02-appartamenti-e-utenze.md).

## Add a tenant

When: a person moves into a room of the apartment, for example after the first start or because you left a room empty.

1. Open the apartment, press **Tenants** and then **Add tenant**. The **Add tenant** panel opens. To the right of **Add tenant** there is **New contract**, for the contract that comes after the end of the previous one (see [Apartments and utilities](02-appartamenti-e-utenze.md)).
2. Choose the **Room**.
3. Choose the **Tenant**: a person already in the group or **A new person…**. For a new person write the **Tenant’s name**.
4. Write the **First month** and, if you know it, the **Last month** (empty: they stay until the end of the contract). Months are written like `10/2026`: the month must be inside a contract.
5. Write **Rent per month**, **Flat-rate contribution per month** (even 0,00) and, if you like, **Expected deposit**. Amounts are in euros, for example `450,00`.
6. Press **Add tenant**.

The **Personal data** (optional, used for the forms) are not asked for here: they are written later, from the tenant's page with **Edit**.

The fields with an asterisk are required. Robin checks before saving: the months must be in the contract, a person cannot be in two rooms at once, and you cannot write two people with the same name.

What happens next: the person appears in the list, and a message says for example «Inquilino Uno is in Camera 1. It can be undone from History.». The message has an **Undo** button, and the operation can also be undone from History (see [Undo and repair](13-annullare-e-riparare.md)).

## Correct a tenant

When: you got a name or an amount wrong, or you want to say when the stay ends.

1. Open the tenant's page.
2. At the top, to the right of the name, press the **Edit** pencil (the word shows when you hover over it). The **Edit** panel opens with the tenant's name.
3. Change what you need. **Tenant**: **Name**, **Room**, **First month** and **Last month**. **Rent**: **Rent per month**, **Flat-rate contribution per month** and **Expected deposit**. **Personal data**: tax code, place and date of birth, residence, document (all optional).
4. Press **Save changes**.

What you change applies to the whole stay, also to the past months. To end a stay write the **Last month**.

What happens next: Robin says for example «Inquilino Uno: changes saved. They can be undone from History.». If you changed nothing, it says «Nothing to save: nothing has changed.». The message has **Undo**, and History has a single row for the operation. When a person leaves, «Leaving on …» appears at the top (with the empty circle), and then «Left on …». Whoever moves in in place of another has «Arriving» before the tenant change.

## Record a tenant change

When: another person takes the place of a tenant before the end of the contract. The **Tenant change** box appears only when the stay allows it: if you don't see it, the tenant change cannot be recorded from here for that stay.

1. Open the page of the tenant who leaves and, in the **Payments** tab, look for the **Tenant change** box.
2. Press **Record a tenant change**.
3. Choose the **Last month of** the tenant who leaves: the tenant moving in starts from the month after, with the same room.
4. Choose the **Last month of the tenant moving in** (at most the end of the contract; if there is none for now, **No end for now**).
5. In **Who moves in** choose the person from the list or **A new person…** and write the **Name of the tenant moving in**.
6. Write **Rent per month**, **Flat-rate contribution per month** and, if you like, **Expected deposit**. Under the fields Robin reminds you how much the tenant who leaves was paying.
7. Press **Record the tenant change**.

What happens next: Robin closes the stay of the tenant who leaves and opens the one of the tenant moving in, in the same contract, in a single operation. «Tenant change recorded. It can be undone from History.» appears. If you undo it, the tenant who leaves is present again as before, and the new person written together with the tenant change is removed too (a person chosen from the list stays). It cannot be undone if the new person already has payments. Robin refuses the tenant change if the tenant moving in already has a place in the same period or if an expense to recover is also shared with the tenant who leaves.

In the list, the **Deposit** column of a tenant who left the whole deposit to you has the sign «—» instead of the amount (**Deposit withheld** in the legend) (see [Deposit and Word forms](11-caparra-e-moduli.md)).

## When the settlement periods change

At a change of contract the lease year stays one if the tenants are the same, otherwise it is split (for example «2026-27, until March» and «2026-27, from April»). So **Add tenant**, **Edit**, **Record a tenant change** and **New contract** (with **Who stays**) can split or join a period. When that happens and an expense to recover is in the period that changes, at the first save the panel shows what depends on the earlier periods, as in the apartment's **Edit** (see [Apartments and utilities](02-appartamenti-e-utenze.md)): choose the new period of the expense and save again. Expense and stay are saved together and undone with a single **Undo**. A closed settlement, even reopened, keeps its period: in that case the change cannot be made, except when one of the parts has exactly its months (see [Settlement and Excel](10-conguaglio-ed-excel.md)). Then the closing moves to the part, the panel says so («The closing of … becomes …: same months.»), and its expenses to recover follow it without a choice («follows the closing into …»).

The page of the tenant who leaves also shows **At the exit, on …**, which says whether the balance is to receive or to transfer, and **See the statement**, which leads to the deposit statement, where the figure is (see [Deposit and Word forms](11-caparra-e-moduli.md)).

## Prepare a reminder

When: a tenant has not paid the rent of one or more months yet.

The button appears only if Robin finds months not received for that tenant.

1. Open the tenant's page.
2. In the **Payments** tab, under the months, press **Prepare message**. The **Reminder · rent of …** panel opens, with the text already written.
3. Read the text: for each month there is the amount, and if there is more than one month there is also the total.
4. Press **Copy the text**: the message «Text copied.» appears.
5. Paste the text where you want to send it. Then press **Close** (or Esc).

What happens next: Robin sends nothing: it only prepares the text, you do the sending. A month paid only in part is not in the message.

Before sending a reminder check whether a notice like «A bank transfer of € 960,00 on 05/11/2026 may be from Inquilino Uno.» appears under the name: it means there is a bank transfer not matched yet that could be exactly that rent. Press **Check it in To review** (see [Reconciliation](06-riconciliazione.md)).

## The tenant's page

When: you want to see everything about a person in an apartment.

From the list of tenants press a name. At the top you see the name, the situation, the period («from October 2025»), the rent with the flat-rate contribution and the **Edit** pencil. If there is something to fix, **Page to complete** appears: a signature is missing, a document is missing, there is a file to fix in the folder or the deposit has not been set. Below there are four tabs. You switch them with a click or with the right and left arrows, and Robin remembers which one you had open.

| Tab           | What is there                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Payments**  | **Months of** with the name: a box for each month, with the sign (**Received**, **Partial**, **Not received**, **To verify**); the legend is in the «i» next to the title; click a month with a payment to correct it, or a **Not received** or **To verify** month to confirm its payment (dated the 5th, rent plus flat-rate contribution). Then the **Settlements** table with **Period**, **Due**, **Paid**, **Remaining** and **Status**. For a tenant who leaves there is also the **Tenant change** box and the deposit statement. |
| **Documents** | **Folder and forms**: where the tenant's documents are and the forms to prepare. See [Deposit and Word forms](11-caparra-e-moduli.md).                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Notes**     | The notes written on the stay, with who wrote them and the day. The number next to **Notes** says how many there are. Today the notes can be read but not written from here.                                                                                                                                                                                                                                                                                                                                                              |
| **Data**      | **Name**, **Language of the forms** and the personal data saved (**Tax code**, **Place of birth**, **Date of birth**, **Residence**, **Document**). They are changed with **Edit**.                                                                                                                                                                                                                                                                                                                                                       |

What happens next: from the **Settlements** table press a period to open its settlement (see [Settlement and Excel](10-conguaglio-ed-excel.md)). If a settlement cannot be calculated now, the row says so. At the top, above the tabs, the path **Apartments** and the apartment's name take you back.

## Record the contract registration

When: the contract is registered with the Agenzia delle Entrate and you want Robin to remember its code.

In the apartment's **Tenants** section, the **Contract registration** box has a row for each contract of the period. There are three cases:

- The contract is already registered: the row says «Registered on … · code …».
- Robin found the receipt in the folder: the row says which file it found, with code and date. Press **Save in the contract** to keep them.
- Robin did not find it: the row says «Registration: not found yet.». Put the receipt of the Agenzia delle Entrate in the folder of the year, inside `Contratti`, and open the page again.

What happens next: the registration stays saved in the contract.

## Things with no screen today

- Writing a note on a tenant's stay, or pinning it at the top: today the notes are read in the **Notes** tab but not written from here. This operation has no screen today: ask whoever looks after Robin.
- The tenant's phone and email: Robin does not keep them.
- Changing the rent from a month onwards, staying in the same stay: **Edit** changes the amount for the whole stay, also for the past months. How to handle a rent that changes is not decided yet.

## Related pages

- [Apartments and utilities](02-appartamenti-e-utenze.md)
- [Reconciliation](06-riconciliazione.md)
- [Settlement and Excel](10-conguaglio-ed-excel.md)
- [Deposit and Word forms](11-caparra-e-moduli.md)
