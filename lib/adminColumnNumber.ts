export function isNumericColumnSlug(slug: string) {
  return /^\d+$/.test(slug);
}

export function nextColumnNumber(slugs: readonly string[]): bigint {
  let highest: bigint | undefined;
  for (const slug of slugs) {
    if (!isNumericColumnSlug(slug)) continue;
    const number = BigInt(slug);
    if (highest === undefined || number > highest) highest = number;
  }
  return (highest ?? BigInt(slugs.length)) + BigInt(1);
}
