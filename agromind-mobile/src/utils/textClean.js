/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\utils\textClean.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

const MOJIBAKE_REPLACEMENTS = [
  ['ÃƒÆ’Ã‚Â©', 'Ã©'],
  ['ÃƒÆ’Ã‚Â¨', 'Ã¨'],
  ['ÃƒÆ’Ã‚Âª', 'Ãª'],
  ['ÃƒÆ’Ã‚Â«', 'Ã«'],
  ['ÃƒÆ’Ã‚Â ', 'Ã '],
  ['ÃƒÆ’Ã‚Â¢', 'Ã¢'],
  ['ÃƒÆ’Ã‚Â¹', 'Ã¹'],
  ['ÃƒÆ’Ã‚Â»', 'Ã»'],
  ['ÃƒÆ’Ã‚Â¼', 'Ã¼'],
  ['ÃƒÆ’Ã‚Â´', 'Ã´'],
  ['ÃƒÆ’Ã‚Â¶', 'Ã¶'],
  ['ÃƒÆ’Ã‚Â®', 'Ã®'],
  ['ÃƒÆ’Ã‚Â¯', 'Ã¯'],
  ['ÃƒÆ’Ã‚Â§', 'Ã§'],
  ['ÃƒÆ’Ã‚â€°', 'Ã‰'],
  ['ÃƒÆ’Ã‚â‚¬', 'Ã€'],
  ['ÃƒÂ©', 'Ã©'],
  ['ÃƒÂ¨', 'Ã¨'],
  ['ÃƒÂª', 'Ãª'],
  ['ÃƒÂ«', 'Ã«'],
  ['ÃƒÂ ', 'Ã '],
  ['ÃƒÂ¢', 'Ã¢'],
  ['ÃƒÂ¹', 'Ã¹'],
  ['ÃƒÂ»', 'Ã»'],
  ['ÃƒÂ¼', 'Ã¼'],
  ['ÃƒÂ´', 'Ã´'],
  ['ÃƒÂ¶', 'Ã¶'],
  ['ÃƒÂ®', 'Ã®'],
  ['ÃƒÂ¯', 'Ã¯'],
  ['ÃƒÂ§', 'Ã§'],
  ['Ãƒâ€°', 'Ã‰'],
  ['Ãƒâ‚¬', 'Ã€'],
  ['ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢', 'â€™'],
  ['ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œ', 'â€œ'],
  ['ÃƒÂ¢Ã¢â€šÂ¬Ã¯Â¿Â½', 'â€'],
  ['Ã¢â‚¬â„¢', 'â€™'],
  ['Ã¢â‚¬Ëœ', 'â€˜'],
  ['Ã¢â‚¬Å“', 'â€œ'],
  ['Ã¢â‚¬Â', 'â€'],
  ['Ã¢â‚¬â€œ', 'â€“'],
  ['Ã¢â‚¬â€', 'â€”'],
  ['Ã¢â‚¬Â¢', 'â€¢'],
  ['Ã¢â‚¬Â¦', 'â€¦'],
  ['Ãƒâ€šÃ‚Â°', 'Â°'],
  ['Ã‚Â°', 'Â°'],
  ['Ãƒâ€š', ''],
  ['Ã‚', ''],
];

const MOJIBAKE_MARKERS = /Ãƒ|Ã‚|Ã¢â‚¬â„¢|Ã¢â‚¬|Ã°Å¸|ï¿½/;

// JURY-FUNC: Orchestre la logique metier pour: clean broken text.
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
    .replace(/Ã°Å¸[\u0080-\u00FF]{0,3}/g, '')
    .replace(/[\u0080-\u009F]/g, '')
    .replace(/ï¿½/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return output || input;
}

// JURY-FUNC: Orchestre la logique metier pour: clean broken array.
export function cleanBrokenArray(values) {
  if (!Array.isArray(values)) return values;
  return values.map((value) => cleanBrokenText(value));
}


