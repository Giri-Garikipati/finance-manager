// Reading CSV text: a table saved as plain text, one row per line, cells separated by
// commas. A cell can be wrapped in double quotes when it holds a comma itself, like
// "Swiggy, Bengaluru"; a double quote inside such a cell is written twice ("").

/**
 * The separator a file uses: a comma, a semicolon or a tab, whichever the first few lines
 * use most (some banks and European Excel use semicolons).
 */
export function guessSeparator(text) {
  const sample = text.split(/\r?\n/).slice(0, 30).join("\n");
  const count = (character) => sample.split(character).length - 1;
  const counts = [",", ";", "\t"].map((character) => ({ character, n: count(character) }));
  counts.sort((a, b) => b.n - a.n);
  return counts[0].n > 0 ? counts[0].character : ",";
}

/**
 * The rows of a CSV text, each a list of cell texts: "a,b\n1,2" -> [["a","b"],["1","2"]].
 * Handles quoted cells (with commas, line breaks and "" inside), Windows line endings,
 * and the invisible "byte order mark" Excel puts at the very start of a file.
 * Every row keeps its line number in the file (row.line), for messages like "row 14".
 */
export function parseCsv(text, separator = guessSeparator(text)) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let rowLine = 1;
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  function endRow() {
    row.push(cell);
    row.line = rowLine;
    rows.push(row);
    row = [];
    cell = "";
  }

  for (let i = 0; i < input.length; i++) {
    const character = input[i];
    if (quoted) {
      if (character === '"' && input[i + 1] === '"') {
        cell += '"'; // "" inside quotes is one "
        i++;
      } else if (character === '"') {
        quoted = false;
      } else {
        if (character === "\n") line++;
        cell += character;
      }
    } else if (character === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (character === separator) {
      row.push(cell);
      cell = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && input[i + 1] === "\n") i++;
      endRow();
      line++;
      rowLine = line;
    } else {
      cell += character;
    }
  }
  if (cell !== "" || row.length > 0) endRow();
  return rows;
}
