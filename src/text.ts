const FORMS = { firms: ['firma', 'firmy', 'firm'], jobs: ['oferta', 'oferty', 'ofert'] } as const;

/** Odmiana po liczebniku: 1 oferta, 3 oferty, 12 ofert, 22 oferty. */
export function plural(n: number, noun: keyof typeof FORMS): string {
  const [one, few, many] = FORMS[noun];
  if (n === 1) return one;
  const d = n % 10, t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
}
