<!-- ARGOMENTO: First steps -->
<!-- FONTE: 5324d8c52fc85720 -->

# Apartments and utilities

An apartment is where everything starts: tenants, contract, account, bills and settlements always belong to an apartment. Here you learn to list them, add one and correct it.

## The list of apartments

When: you want to see all the apartments of the group and their status.

1. In the sidebar press **Apartments**.
2. Choose how to see them with View: **Cards** or **Table**.
3. Press an apartment to open it.

Each apartment has its own image: the robin in a colour or a photo. You change it by pressing it next to the name, at the top of the apartment's page (see «Change the image» in [Home, Search, Past periods and Settings](15-home-ricerca-storico.md)).

For each apartment you see the current period, how many tenants there are out of the places available (for example «2/3»), the landlord and a status sign. In the table the **Status** column has the button with the legend of the signs.

Each apartment also shows the **Cash balance**, in the card and in the table (and in its card on the Home page). It is what came in minus what went out on the apartment's account, since the start, counting only the bank statement transactions you have confirmed: rents, deposits, bills, taxes, building fees and internal transfers. Excluded transactions (also «Private»), those still waiting and the payments you marked by hand without a transaction do not count. It is not the bank balance: what was there before the first bank statement is missing. If it is negative it is in red. Without a linked account there is «—». The «i» next to the title **Apartments** reminds you (on the Home page, if there are rents, also the one above the cards).

What happens next: inside the apartment you find the sections **Rents and payments**, **Bills**, **Settlement**, **Tenants**, **Building fees**, **Forms**, **Excel** and **Past periods**. If the group is new, the page says «There are no apartments in the group yet.».

## Add an apartment

When: it is the first thing to do in a new group, and every time you let another apartment. Robin asks for everything in five steps and saves only at the end.

1. In **Apartments** press **Add apartment**. A panel opens with a bar of steps at the top.
2. Step **Apartment**. Write the **Name**, as you call it: it gives its name to its folder. If you like, write the **Address** as it is written on the notices. If you like, write **Foglio**, **Particella** and **Subalterno** (the land registry data): either all three, or none. If the apartment has related units (an attic, a cellar, a garage), write how many in **Related units**: for each one foglio, particella and subalterno appear, all three to be written. Write the **Beds**: Robin asks you for a name for each room: **Name of room 1**, **Name of room 2** and so on.
3. Still in the **Apartment** step choose the **Settlement period**: **Every year**, **Every 6 months**, **Every 3 months** or **Whole contract**. Then choose the month in which **The lease year starts in**, the month in which **The financial year of the building fees starts in** (or «No building fees, or I do not know») and **Building fees difference charged to**: **Tenants** or **Owner**. Robin suggests no rule: you choose them.
4. Press **Next** to go to the **Account** step. Write the **Landlord**. If Robin already knows some banks, choose the **Bank of the account** (or «No account for now») and, if you like, write the **IBAN**. If it knows no banks, the step says so: the account is linked later, when you import the first bank statement (see [Accounts and bank statements](04-conti-ed-estratti.md)).
5. Step **Contract**. Choose the **Contract type** (**1+1**, **3+2**, **4+4** or **Other**), the **First month of the contract** and the **Last month of the contract**. Months are written like `10/2026`.
6. Step **Tenants**. Each room has the name written in the first step. For each room choose the **Tenant**: a person already in the group, **A new person…** or **None**. For a new person write **Tenant’s name**, **First month**, **Last month** (optional), **Rent per month**, **Flat-rate contribution per month** and, if you like, the **Expected deposit**. The **Personal data** are optional: Robin uses them to fill in the forms and they stay private. The **First month** is already the first month of the contract: change it if the tenant moves in later. When a room is finished, press **Done**: a row stays with name, months, rent and flat-rate contribution, and the **Edit** pencil opens it again. You can also leave the rooms empty and add the tenants later.
7. Step **Summary**. Check the rows and press **Save**.

To go back to a step before press **Back**: everything you have written stays. With **Cancel** or the Esc key you close the panel at any time, without saving.

At each **Next** Robin checks the step: if something is wrong, it writes it under the field and takes you to the first field to fix. An asterisk next to a field means it is required.

What happens next: a message appears with the apartment's name. Robin creates three folders in its folder, `Bollette`, `Contratti` and `Da_smistare`, only if they are missing, and never removes anything. If a folder cannot be created, the message names it: create it yourself. The message has the **Undo** button, which removes the apartment just added (its folders stay). It can also be undone from History, as long as nothing new has used what you created (see [Undo and repair](13-annullare-e-riparare.md)).

Example: you add «Appartamento A» with 2 beds, rooms «Camera 1» and «Camera 2», settlement **Every year**, lease year from October, contract **4+4** from `10/2025` to `09/2033`. In the **Tenants** step you put «Inquilino Uno» in Camera 1 and leave Camera 2 with nobody. The summary will say «1/2 rooms».

## Correct an apartment

When: you got something wrong, or the contract or a rule has changed.

1. Open the apartment from **Apartments**.
2. At the top, next to the name, press the **Edit** pencil (the word shows when you hover over it). The **Edit apartment** panel opens.
3. Change what you need. The panel has six parts. **Apartment**: **Address**, **Foglio**, **Particella**, **Subalterno** and **Beds**. **Landlord**. **Contract**: **Contract type**, **First month of the contract** and **Last month of the contract**. **Rules**: **Settlement period**, **The lease year starts in**, **The financial year of the building fees starts in** and **Building fees difference charged to**. **Rooms**: the name of each room. **Utility codes**: the POD and PDR codes Robin has learned (see below).
4. Press **Save changes**.

The apartment's name cannot be changed: it gives its name to its folder. The name of a room with a tenant stays as it is. To empty an optional field (address, land registry data, start of the financial year of the building fees) just delete it.

If you change the **Beds** or the start of the lease year, every settlement changes: Robin asks you to tick **I confirm: beds and the start of the lease year change every settlement**. The confirmation is only needed if you change them.

If the new periods change the dates of the settlements, Robin shows you what depends on the earlier periods: for each expense to recover choose **Stay in …** or **Move to …**, or the new period if the old one is no longer there. The files already saved stay where they are, and Robin asks you to tick **I confirm: what stays is fine as it is**. A settlement already closed and then reopened keeps its period: in that case the change cannot be made, and Robin takes you to the settlement with the link **Open the settlement …**.

What happens next: «Changes saved. They can be undone from History.» appears. If you changed nothing, Robin says «Nothing to save: nothing has changed.». A place that still has a tenant cannot be removed: Robin refuses and writes nothing.

## A new contract when it ends

When: the contract has ended and you make another one, even of a different type (for example a 4+4 after a 3+2).

1. Open the apartment from **Apartments**.
2. Open the **Tenants** section and press **New contract**, right of **Add tenant**. The **New contract** panel opens, with the apartment's name.
3. Choose the **Contract type** (1+1, 3+2, 4+4 or Other).
4. Check the **First month of the contract**: Robin suggests the month after the end of the last contract.
5. Write the **Last month of the contract**.
6. In **Who stays** you find the tenants who are there in the last month of the earlier contract, with name and room (and «leaves» with the month, if their leaving is already written), already ticked. Untick whoever does not stay.
7. Press **Add contract**.

The earlier contract stays as it is. Whoever stays enters the new contract from its first month, in the same room, with the same rent, flat-rate contribution and deposit; the earlier stay ends with the last month of the earlier contract. If the rent changes, you correct it afterwards with **Edit** on the tenant's card. Whoever is not ticked ends with the earlier contract. If between the two contracts there are months in which the apartment has no contract, whoever stays is not «Left» and their deposit is not «to return»: for Robin they never left. Contract and stays are undone together, with a single «Undo» from History. Robin creates the folder of the new stay of whoever stays; the deposit form signed in the earlier folder is still valid. The settlement period is the apartment's, taken from the last contract. A contract that has even a single month in common with another is not added: Robin says which one it overlaps and after which month it must start. If whoever stays splits or joins the lease year and an expense to recover is in that period, at the first save the panel makes you choose the new period of the expense, as in **Edit**, and everything is saved together.

What happens next: «Contract added, with 2 tenants who stay. It can be undone from History.» appears (with only one, «with 1 tenant who stays»; if nobody stays, «Contract added. It can be undone from History.»). From here on **Edit** corrects the new contract, which is the last one, and in **Rents and payments** the **Lease year** selector also has its lease years.

Example: «Appartamento A» has a **3+2** contract from `10/2021` to `09/2026`, lease year from October. Press **New contract**, choose **4+4**, leave `10/2026` as the first month and write `09/2034` as the last. If you wrote `09/2026` as the first month, Robin would say «The contract overlaps the one from 10/2021 to 09/2026: the first month must be after 09/2026.».

If the new contract does not start with a lease year (for example in April with the lease year from October), the lease year across the two contracts has a single settlement if the tenants stay the same, and two («until March» and «from April») if they change exactly at the change of contract. The tenants stay the same when they are all ticked in **Who stays**: see [Settlement and Excel](10-conguaglio-ed-excel.md).

## Add a tenant to an apartment

Tenants are added from the **Tenants** section of the apartment, with **Add tenant**: see [Tenants and contracts](03-inquilini-e-contratti.md).

## Utilities, POD and PDR codes, TARI

When: notices that apply to more than one apartment, like a shared TARI (waste tax), or the codes of the electricity and gas utilities (POD and PDR) with which Robin recognises the bills of an apartment.

The codes are not written: Robin learns them. When you confirm a bill in «To review», its POD or PDR become codes of the apartment (see [Bills](05-bollette.md)). From then on, the next bill of a trusted supplier, read without doubts, is recorded by itself. The exceptions are the bills that always wait, such as a credit note: see «Have Robin read a bill» in [Bills](05-bollette.md).

To see or remove them:

1. Open the apartment from **Apartments** and press the **Edit** pencil.
2. At the bottom of the panel, under **Utility codes**, there is one code per row. If there are none, Robin says so.
3. Press the **Remove** trash can next to the code that no longer applies (for example after a change of meter), then **Save changes**.

What happens next: «Changes saved. They can be undone from History.» appears, with **Undo**. A code of a utility linked to the apartment (like a shared TARI) cannot be removed: Robin names it, for example «The code IT001E00000000 belongs to a utility linked to the apartment: it stays while the utility uses it.», and the code goes back into the list. If the folder is read-only, the change is not saved. An «Edit apartment» made earlier is undone from History only together with the changes of codes that came after it on the same apartment (codes learned or removed).

The utilities of a shared TARI notice are linked to the apartments when you confirm the first notice in «To review». A wrong link is undone from History, after undoing the notices registered with it. A utility split by percentage among several apartments has no screen yet. The bills Robin does not recognise arrive among the things to review (see [Bills](05-bollette.md)).

## Related pages

- [Tenants and contracts](03-inquilini-e-contratti.md)
- [Accounts and bank statements](04-conti-ed-estratti.md)
- [Building fees](08-condominio.md)
