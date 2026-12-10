/** «1 familia» / «3 familias»: el número y la palabra en singular o plural. */
export function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`;
}
