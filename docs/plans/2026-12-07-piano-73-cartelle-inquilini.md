# Piano 73: le cartelle degli inquilini e il modulo della caparra

**Obiettivo:** ogni inquilino ha la sua cartella, dove Robin mette il modulo della caparra da
firmare. Oggi Robin crea `Contratti/<Nome>` solo quando si genera un modulo da «Moduli».

**Scelte di user1 (7 dicembre 2026):**
- le cartelle stanno in `<annualità>/Inquilini/<Nome>`, come nelle cartelle di oggi;
- il modulo da preparare è «Cauzione o conferma» («Subentro e cauzione» per un subentro);
- il modello Word si chiede una volta per appartamento e si può cambiare;
- il firmato si riconosce da un PDF nella cartella dell'inquilino con «firmato» nel nome, oppure
  dalla casella «Firmato ricevuto» (piano 73b).

## Parte A (questo piano)

- **Percorso:** `<Appartamento>/<annualità del primo mese della presenza>/Inquilini/<Inquilino>`,
  accanto alla cartella `Excel`, con i nomi sicuri di `apartmentFolder` (`tenantFolderPath`).
- **Record `tenantFolder`** (id = presenza): il percorso fatto da Robin. Un inquilino che cambia
  nome (R493) tiene la sua cartella; un'altra persona con un nome che dà la stessa cartella prende
  `-2`, `-3`. Operazione `tenant.folder`, annullabile; la cartella sul disco resta (Robin non
  cancella).
- **Quando:** dopo «Aggiungi inquilino», «Aggiungi appartamento» e un subentro, per le presenze in
  corso o future senza cartella; nella scheda dell'inquilino il riquadro «Cartella e moduli» con
  «Crea la cartella» per chi non l'ha. Una cartella non creata non fa fallire la scrittura: il
  messaggio lo dice.
- **Moduli:** il file va nella cartella della presenza; quelli già in `Contratti/<Nome>` restano lì
  e contano ancora come «Ultimo». «Prepara il modulo caparra» nella scheda apre «Moduli» con la
  presenza e il modello dell'appartamento già scelti.
- **Record `moduleTemplate`** (id = appartamento): il modello usato per ogni tipo di modulo,
  salvato quando un modulo è creato; un altro modello scelto lo sostituisce (operazione
  `module.template`).

## Parte B (piano 73b)

Nella scheda: modulo caparra (fatto o da fare), firmato (PDF con «firmato» nel nome o casella).
Fuori per ora: la ricevuta dell'Agenzia delle Entrate e gli avvisi in Home e nell'elenco
Inquilini, che non hanno ancora una regola per essere riconosciuti.
