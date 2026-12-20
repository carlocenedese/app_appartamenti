import { texts } from './i18n';

/** The texts of open-file.ts: why a file did not open. */
export const TEXT = texts<{ notOpened: string; notFiled: string }>({
  it: {
    notOpened: 'Robin non ha potuto aprirlo: forse è stato spostato o rinominato.',
    notFiled: 'Il PDF di questa bolletta non è dove Robin l’ha archiviato.',
  },
  en: {
    notOpened: 'Robin could not open it: perhaps it was moved or renamed.',
    notFiled: 'The PDF of this bill is not where Robin filed it.',
  },
});
