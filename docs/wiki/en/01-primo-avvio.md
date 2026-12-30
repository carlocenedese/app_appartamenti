<!-- ARGOMENTO: First steps -->
<!-- FONTE: 3b0b2fd63d08679e -->

# Getting started

The first time you open Robin, it asks for the group folder. The group is the shared folder where Robin saves everything: whoever shares it with you sees the same data. You can create a new one or open one that already exists.

## The welcome

When: the first time you open Robin on a computer, with no folder chosen yet.

The welcome has five pages. The first four say what Robin can do: **It reads the bills**, **It tells you who has paid**, **It prepares the settlement**, **It remembers the due dates**. The fifth, **Work together, on the same folder**, lets you choose where to start.

1. Press **Next** to go to the next page, **Back** to go back to the page before.
2. If you are in a hurry, press **Skip**: you go straight to the fifth page.
3. On the fifth page choose **Start from scratch** if it is the first time and the group does not exist yet. Choose **Open a Robin folder** if the group is already there (for example user1 created it and you are user2).

What happens next: **Start from scratch** leads to «Create the group». **Open a Robin folder** leads to choosing the folder. The welcome is not repeated: it only appears until you have chosen a folder.

## Create the group

When: one person does it, once, by choosing **Start from scratch**.

1. In the shared folder (for example in Dropbox) create an empty folder, for example `App Bollette`.
2. In Robin, on the **Create the group** screen, write the **Group name**, for example «Apartments».
3. Write **Your name**. The others see it in the change log.
4. Next to **Group folder** press **Choose** and choose the empty folder.
5. Press **Next**.

The «i» next to the title says what the group is; «Open a Robin folder» and «Who are you?» have theirs too. The fields with an asterisk are required. If you leave one empty, Robin points it out and does not go on.

What happens next: Robin creates the `_app` subfolder (Robin's own data) inside the folder you chose, and only that. Then Robin opens and the first steps strip appears (see below). If the creation stops halfway, try again with the same folder: the work already done is not lost.

Example: user1 creates the folder `App Bollette` in Dropbox, writes «Apartments» as the group and «user1» as the name, chooses the folder and presses **Next**.

Robin refuses two choices. If you choose the main folder of the disk or your home folder, it tells you the folder is too broad: choose one inside the shared folder. If the folder already holds the data of a group, it tells you to use **Open a Robin folder**, or to choose an empty folder for a new group.

## Open a group that already exists

When: you join a group created by someone else, or you open your group again on another computer.

1. Wait until the shared folder is synced on your computer.
2. On the **Open a Robin folder** screen press **Choose** and choose the group folder.
3. Robin reads it and tells you. If it is fine, **Group «Name» found** appears, with the group name, how many apartments and tenants there are and who changed it last.
4. Press **Next**. To go back to the screen before press **Back**. To choose another folder press **Change**.
5. On the **Who are you?** screen choose your name among the people of the group. If you are not there, choose **I am someone else** and write **Your name**.
6. Press **Open Robin**.

No name is chosen to start with: Robin never signs for someone else. If you choose nobody, it says «Choose who you are.». The name is only used to sign the changes in the log. It is not an account and there is no password.

What happens next: Robin opens the folder. If the folder is a group you are seeing for the first time, you see **Robin is ready** (see below). From the next start Robin opens straight on the Home page, without showing these screens.

Example: user2 gets the shared folder `App Bollette` in Dropbox from user1, chooses it, on the **Who are you?** screen chooses «I am someone else» and writes «user2».

## If Robin does not open the folder

When: the folder Robin remembers does not answer, or the one you chose is not right.

Robin never does anything by itself: it tells you what is wrong and lets you choose.

| What you see                     | What to do                                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Robin cannot find its folder** | The folder cannot be reached: the disk is disconnected, the folder was moved, or Dropbox is off or has not finished syncing yet. Check and press **Try again**. If the folder was moved, press **Find the moved folder** and choose its new place: Robin only accepts the folder of the same group. If this computer knows other groups, there is an **Open «Group name»** row for each one. Or press **Choose another folder**. |
| **Folder cannot be reached**     | Robin could not read the folder. Press **Try again** if it is there, open another group with **Open «Group name»** if the row is there, or press **Choose another folder**.                                                                                                                                                                                                                                                      |
| **Folder too broad**             | You chose the main folder of the disk or your home folder. Choose one inside the shared folder.                                                                                                                                                                                                                                                                                                                                  |
| **Folder not valid**             | The folder does not hold a Robin group: maybe it is not synced yet, or it is the wrong one.                                                                                                                                                                                                                                                                                                                                      |
| **Read-only**                    | Robin opens the folder, but cannot change it. See the section below.                                                                                                                                                                                                                                                                                                                                                             |

To go back always use **Back**: from these screens you never get to «Create the group», so a second group is not created by mistake.

**Find the moved folder** works like this: you choose the folder and Robin reads which group it holds. If it is the same group, the new place is saved and Robin opens. If it holds another group, Robin says «This folder holds another group («Name»). Choose the folder of «Group name».». If it holds no group, it says «This folder does not hold a Robin group. Choose the moved folder of «Group name».» (if this computer does not remember the group yet: «…Choose the moved folder of the group.»). If the folder is already in the list under another name, it says «This folder is already in the list as «Name»: open it from there.». In every case it saves nothing. If this computer does not remember the group yet (for example a settings file from before), Robin asks «Robin found the group «Name». Is it the moved folder?» and opens it only with **Yes, open it**; **Back** goes back to the screen before.

## Read-only

When: the folder has something to fix before it can be changed. Robin opens it for reading, and for each reason shows a notice with what there is to do.

There is always **Check again**: press it after fixing something, to have the folder read again. At start it is at the bottom right, next to **Choose another folder**; when you choose a new folder it is under the notices.

| The reason                                        | What to do                                                                                                                                                                                                                                                          |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The folder is written by a newer version of Robin | Update the app (see [App updates](14-aggiornamenti.md)).                                                                                                                                                                                                            |
| The data are from an earlier version              | Press **Upgrade the folder data**. Pressing the button is your consent: the data are brought to the new version. Afterwards, older versions of Robin will open the folder read-only.                                                                                |
| Some data are newer than your app                 | Update the app.                                                                                                                                                                                                                                                     |
| Some files cannot be used                         | Close the programs that may keep them open (Excel, the antivirus), wait for Dropbox to finish and press **Check again**. A damaged file is restored from the version history of Dropbox.                                                                            |
| Dropbox created conflicted copies                 | Compare each copy with the original file and, if the copy is not needed, move it out of the `_app` folder. Robin does not choose by itself.                                                                                                                         |
| Some data are not yet as the log says             | Usually Dropbox is still syncing: wait a few minutes and press **Check again**. If the notice stays, press **Repair**.                                                                                                                                              |
| A log file is empty or damaged                    | Wait for the sync to finish and press **Check again**. If it stays and **Set aside** is there, press it: Robin moves the file out of the change log, without deleting it. Otherwise restore the file from an earlier version or from a backup, without deleting it. |
| Two people changed the same data almost together  | Press **Choose the version**, then **Keep this one** on the right version (see [Undo and repair](13-annullare-e-riparare.md)). To keep it Robin must know who you are on this computer.                                                                             |

What happens next: when everything is fixed, the folder opens and you can change it. If you cannot fix the notice, press **Choose another folder**.

## The first steps

When: you have just created a group with **Start from scratch**. At the top of every page of Robin a strip appears that takes you through the first steps. Step 1 is creating the group, which you have just done.

The strip has no screens of its own: it takes you to the screens that are already there. Each step closes by itself when the thing exists.

| Step                    | What to do                                                                                                                                                      | Where the button leads                 |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| 2 of 5 · Apartment      | Add the first apartment (see [Apartments and utilities](02-appartamenti-e-utenze.md)).                                                                          | **Go to Apartments**                   |
| 3 of 5 · Tenants        | Add who lives in the apartment (see [Tenants and contracts](03-inquilini-e-contratti.md)).                                                                      | **Go to the tenants**                  |
| 4 of 5 · Bank statement | Import the bank statement (see [Accounts and bank statements](04-conti-ed-estratti.md)).                                                                        | **Go to the transactions**             |
| 5 of 5 · Bills          | Import the bills of the current year from the Home page, or put the PDFs in the apartment's `Da_smistare` folder (files to sort) (see [Bills](05-bollette.md)). | **Go to Home** or **Import the bills** |

1. Press the button of the strip to go to the page of the step. If you are already on the right page, the button does not appear. At step 5, on the Home page, if only one apartment is waiting for its bills, the button is **Import the bills** and does at once what «Import from another folder» does on the Home page; with more apartments, on the Home page the button is not there: choose the apartment in the «This year’s bills» box (see [Home, Search, Past periods and Settings](15-home-ricerca-storico.md)).
2. Do what the strip asks you.
3. When it is done, the strip moves on to the next step by itself.

If you don't want to do a step now, press **I'll do it later**: the strip moves on to the next step. If there is no apartment, the other steps are skipped, because tenant, account and bill always belong to an apartment.

What happens next: when the last step is done, the strip says **FIRST STEPS DONE** and leaves you two choices. **See the summary** opens **Robin is ready**. **Close** removes the strip. If you close Robin halfway, when you open it again the strip starts from the step you were at. Whoever joins a group does not see the strip.

## Robin is ready

When: it tells you what it found in the folder. You see it after opening a group that already exists, and at the end of the first steps.

The first row sums up the folder, for example «2 apartments, 3 tenants, past periods from 2025-26». Below there are up to three things to do, the same ones you find on the Home page in «To do».

1. Press **Go to Home** to enter Robin.
2. Or press one of the rows: it takes you straight to the right page.

What happens next: Robin opens. You find the same things again on the Home page. The folder settings are in Settings. Under **Go to Home** a row like «user2 is working» may appear, which says that another person of the group has Robin open right now.

## Use another folder

When: you want to open a group other than the one of this computer.

1. On the Home page press **Choose another folder**.
2. Follow «Open a group that already exists». From here, at the bottom of the screen, you can also choose **Create the group** to make a new one.

What happens next: the folder changes only when you open another one without problems. If you look at a folder and then change your mind, this computer stays on the group from before.

## Add another group folder

When: you have apartments shared in different folders, with different people, and you want to use both from this computer. Robin opens one at a time.

1. Open **Settings**, **Group folders** card.
2. Press **Add folder**.
3. Follow «Open a group that already exists» (**Open a Robin folder**, **Who are you?**), or at the bottom of the screen press **Create the group** to make a new one. **Back** goes back to the group from before.

What happens next: the group chosen or created opens and goes into the list; the one from before stays in the list. To switch from one to the other see [Home, Search, Past periods and Settings](15-home-ricerca-storico.md).

## I chose the wrong folder at the start

When: the folder chosen or created at the first start is not the right one.

1. In **Settings › Group folders** press **Add folder** and choose the right folder.
2. When the right folder is open, in the row of the wrong one press **Remove from the list** and confirm with **Remove from the list**.

What happens next: the wrong folder is no longer in the list of this computer. Robin deletes nothing from the disk, not even the `_app` subfolder it had created in that folder. If that folder was not meant to become a group, close Robin and delete `_app` by hand, from Finder or File Explorer. Robin does not take away the system's permission to read the folder: it stays as before.

## Related pages

- [Apartments and utilities](02-appartamenti-e-utenze.md)
- [Undo and repair](13-annullare-e-riparare.md)
- [App updates](14-aggiornamenti.md)
- [Home, Search, Past periods and Settings](15-home-ricerca-storico.md)
