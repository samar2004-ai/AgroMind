/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\utils\textClean.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

// JURY-FUNC: Orchestre la logique metier pour: clean broken text.
export function cleanBrokenText(value) {
  if (value === null || value === undefined) return '';

  let text = String(value);

  // Common mojibake fragments seen in FR/AR mixed content.
  const replacements = [
    ['ÃƒÂ©', 'e'],
    ['ÃƒÂ¨', 'e'],
    ['ÃƒÂª', 'e'],
    ['ÃƒÂ«', 'e'],
    ['Ãƒ ', 'a'],
    ['ÃƒÂ¢', 'a'],
    ['ÃƒÂ®', 'i'],
    ['ÃƒÂ¯', 'i'],
    ['ÃƒÂ´', 'o'],
    ['ÃƒÂ¶', 'o'],
    ['ÃƒÂ¹', 'u'],
    ['ÃƒÂ»', 'u'],
    ['ÃƒÂ¼', 'u'],
    ['ÃƒÂ§', 'c'],
    ['Ã¢â‚¬â„¢', "'"],
    ['Ã¢â‚¬Ëœ', "'"],
    ['Ã¢â‚¬Å“', '"'],
    ['Ã¢â‚¬\u009d', '"'],
    ['Ã¢â‚¬â€œ', '-'],
    ['Ã¢â‚¬â€', '-'],
    ['Ã‚', ''],
    ['ï¿½', ''],
  ];

  for (const [bad, good] of replacements) {
    text = text.split(bad).join(good);
  }

  return text.replace(/\s+/g, ' ').trim();
}

export default cleanBrokenText;


