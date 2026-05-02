const MOJIBAKE_REPLACEMENTS = [
  ['ÃƒÂ©', 'é'],
  ['ÃƒÂ¨', 'è'],
  ['ÃƒÂª', 'ê'],
  ['ÃƒÂ«', 'ë'],
  ['ÃƒÂ ', 'à'],
  ['ÃƒÂ¢', 'â'],
  ['ÃƒÂ¹', 'ù'],
  ['ÃƒÂ»', 'û'],
  ['ÃƒÂ¼', 'ü'],
  ['ÃƒÂ´', 'ô'],
  ['ÃƒÂ¶', 'ö'],
  ['ÃƒÂ®', 'î'],
  ['ÃƒÂ¯', 'ï'],
  ['ÃƒÂ§', 'ç'],
  ['ÃƒÂ‰', 'É'],
  ['ÃƒÂ€', 'À'],
  ['Ã©', 'é'],
  ['Ã¨', 'è'],
  ['Ãª', 'ê'],
  ['Ã«', 'ë'],
  ['Ã ', 'à'],
  ['Ã¢', 'â'],
  ['Ã¹', 'ù'],
  ['Ã»', 'û'],
  ['Ã¼', 'ü'],
  ['Ã´', 'ô'],
  ['Ã¶', 'ö'],
  ['Ã®', 'î'],
  ['Ã¯', 'ï'],
  ['Ã§', 'ç'],
  ['Ã‰', 'É'],
  ['Ã€', 'À'],
  ['Ã¢â‚¬â„¢', '’'],
  ['Ã¢â‚¬Å“', '“'],
  ['Ã¢â‚¬ï¿½', '”'],
  ['â€™', '’'],
  ['â€˜', '‘'],
  ['â€œ', '“'],
  ['â€', '”'],
  ['â€“', '–'],
  ['â€”', '—'],
  ['â€¢', '•'],
  ['â€¦', '…'],
  ['Ã‚Â°', '°'],
  ['Â°', '°'],
  ['Ã‚', ''],
  ['Â', ''],
];

const MOJIBAKE_MARKERS = /Ã|Â|â€™|â€|ðŸ|�/;

export function cleanBrokenText(value) {
  if (value === null || value === undefined) return value;

  const input = String(value);
  if (!MOJIBAKE_MARKERS.test(input)) return input;

  let output = input;
  for (const [broken, fixed] of MOJIBAKE_REPLACEMENTS) {
    output = output.split(broken).join(fixed);
  }

  // Remove remaining garbage fragments from broken emoji/control bytes.
  output = output
    .replace(/ðŸ[\u0080-\u00FF]{0,3}/g, '')
    .replace(/[\u0080-\u009F]/g, '')
    .replace(/�/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return output || input;
}

export function cleanBrokenArray(values) {
  if (!Array.isArray(values)) return values;
  return values.map((value) => cleanBrokenText(value));
}
