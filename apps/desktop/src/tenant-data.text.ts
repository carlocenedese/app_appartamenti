/**
 * The texts of tenant-data.ts. Only the reminder for the tenant: Italian whatever the language of
 * the screens (plan 106), because the tenant reads it; so it is not in `texts()`.
 */
export const REMINDER = {
  /** `each`: «ottobre 2026 (€ 480,00)», one per month; `total` only with more than one. */
  text: (first: string, each: readonly string[], total: string): string => {
    const one = each.length === 1;
    return [
      `Ciao ${first},`,
      one
        ? `non mi risulta ancora arrivato l’affitto di ${each.join('')}.`
        : `non mi risultano ancora arrivati gli affitti di ${each.slice(0, -1).join(', ')} e ${each.at(-1) ?? ''}, in tutto ${total}.`,
      `Puoi controllare? Se ${one ? 'l’hai già pagato' : 'li hai già pagati'}, mandami la ricevuta del bonifico.`,
      'Grazie!',
    ].join('\n');
  },
};
