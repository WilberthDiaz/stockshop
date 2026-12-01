// "Audífonos Inalámbricos!" -> "audifonos-inalambricos"
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // quita acentos
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-') // todo lo que no sea letra o número -> guion
    .replace(/^-+|-+$/g, ''); // sin guiones al inicio o al final
}

// Postgres distingue "í" de "i", así que "audifonos" no encontraría "Audífonos".
// El slug se guarda sin acentos; buscar también ahí resuelve el problema.
export function slugSearch(search: string) {
  const slug = slugify(search);
  return slug ? [{ slug: { contains: slug } }] : [];
}
