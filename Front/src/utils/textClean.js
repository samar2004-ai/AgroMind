export function cleanBrokenText(value) {
  if (value === null || value === undefined) return '';

  let text = String(value);

  // Common mojibake fragments seen in FR/AR mixed content.
  const replacements = [
    ['Ã©', 'e'],
    ['Ã¨', 'e'],
    ['Ãª', 'e'],
    ['Ã«', 'e'],
    ['Ã ', 'a'],
    ['Ã¢', 'a'],
    ['Ã®', 'i'],
    ['Ã¯', 'i'],
    ['Ã´', 'o'],
    ['Ã¶', 'o'],
    ['Ã¹', 'u'],
    ['Ã»', 'u'],
    ['Ã¼', 'u'],
    ['Ã§', 'c'],
    ['â€™', "'"],
    ['â€˜', "'"],
    ['â€œ', '"'],
    ['â€\u009d', '"'],
    ['â€“', '-'],
    ['â€”', '-'],
    ['Â', ''],
    ['�', ''],
  ];

  for (const [bad, good] of replacements) {
    text = text.split(bad).join(good);
  }

  return text.replace(/\s+/g, ' ').trim();
}

export default cleanBrokenText;
