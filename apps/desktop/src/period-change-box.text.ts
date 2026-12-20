import { texts } from './i18n';

/**
 * The texts of period-change-box.ts: the box of what depends on the periods (R518, R554). The
 * description of a recovery (`text`) and its new months (`months`) come whole from
 * apartment-new-data.text.ts; each line here is one sentence with them as slots.
 */
export const TEXT = texts({
  it: {
    follows: (text: string, label: string) => `${text} · segue la chiusura in «${label}»`,
    newPeriodFor: (text: string) => `Nuovo periodo per: ${text}`,
    chooseNew: 'Scegli il periodo nuovo',
    stayIn: (label: string) => `Resta in «${label}»`,
    moveTo: (label: string) => `Sposta in «${label}»`,
    lost: (text: string) => `${text} · il periodo non ci sarà più: `,
    otherMonths: (text: string, months?: string) =>
      `${text} · il periodo avrà altri mesi${months === undefined ? '' : `, ${months}`}: `,
    closing: (label: string) =>
      `Chiusura del periodo «${label}»: tiene il periodo con cui è stata fatta, quindi finché c’è il cambio non si può fare. Lascia i periodi come sono. `,
    openSettlement: (label: string) => `Apri il conguaglio ${label}`,
    relabel: (from: string, to: string) => `La chiusura di «${from}» diventa «${to}»: stessi mesi.`,
    files: (files: string) => `Restano dove sono, non vengono spostati: ${files}.`,
    intro: 'Con i nuovi periodi cambia questo: sistemalo qui, si salva insieme alla modifica.',
    yes: 'Confermo: quello che resta va bene così',
    look: 'Guarda cosa dipende dai periodi di prima, poi salva di nuovo.',
    chooseMissing: 'Scegli il periodo nuovo dei recuperi il cui periodo non ci sarà più.',
    tick: 'Guarda cosa dipende dai periodi di prima e spunta la conferma.',
  },
  en: {
    follows: (text: string, label: string) => `${text} · follows the closing into «${label}»`,
    newPeriodFor: (text: string) => `New period for: ${text}`,
    chooseNew: 'Choose the new period',
    stayIn: (label: string) => `Stay in «${label}»`,
    moveTo: (label: string) => `Move to «${label}»`,
    lost: (text: string) => `${text} · the period will no longer exist: `,
    otherMonths: (text: string, months?: string) =>
      `${text} · the period will have other months${months === undefined ? '' : `, ${months}`}: `,
    closing: (label: string) =>
      `Closing of the period «${label}»: it keeps the period it was made with, so while it is there the change cannot be made. Leave the periods as they are. `,
    openSettlement: (label: string) => `Open the settlement ${label}`,
    relabel: (from: string, to: string) => `The closing of «${from}» becomes «${to}»: same months.`,
    files: (files: string) => `They stay where they are, they are not moved: ${files}.`,
    intro: 'With the new periods this changes: settle it here, it is saved with the change.',
    yes: 'I confirm: what stays is fine as it is',
    look: 'Look at what depends on the previous periods, then save again.',
    chooseMissing: 'Choose the new period of the recoveries whose period will no longer exist.',
    tick: 'Look at what depends on the previous periods and tick the confirmation.',
  },
});
