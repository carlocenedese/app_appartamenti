# Piano 73b: il modulo caparra firmato (R495)

Seconda parte del piano 73. Nella scheda «Cartella e moduli» della pagina dell'inquilino Robin elenca cosa serve firmato per la presenza:

- **Modulo caparra**: il file più recente `<giorno>_conferma-cauzione.docx` o `<giorno>_subentro.docx` nella cartella dell'inquilino, altrimenti «da preparare».
- **Modulo firmato**: un PDF nella cartella con «firmat…» nel nome (maiuscole o minuscole: «firmato», «firmata», «FIRMATI»); altrimenti la casella «Firmato ricevuto», che salva il giorno nel record `tenantFolder` (`signedOn`, operazione `tenant.folder`). Con il PDF trovato la casella non c'è.

`tenant.folder` e `module.template` si annullano da «Notifiche» come le altre scritture a mano dell'appartamento.

Test: `apps/desktop/test/tenant-folder.test.ts` (ricerca dei file, casella e annullamento), `apps/desktop/test/tenant.test.ts` (la scheda).

Rimandati: la ricevuta dell'Agenzia delle Entrate e gli avvisi in Home e nell'elenco Inquilini.
