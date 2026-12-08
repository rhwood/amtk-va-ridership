/**
 * One row of a VPRA monthly CSV: `Year`, `Month` and one numeric column per corridor.
 */
export interface Row {
  Year: number;
  Month: number;
  [column: string]: number;
}

/**
 * Parse a CSV whose first line is a header and whose values are all numeric.
 * Blank lines are skipped and empty cells become 0.
 */
export function parseCsv(text: string): Row[] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '');
  if (lines.length === 0) {
    return [];
  }
  const header = lines[0].split(',').map((cell) => cell.trim());
  return lines.slice(1).map((line, index) => {
    const cells = line.split(',');
    const row: Record<string, number> = {};
    header.forEach((column, i) => {
      const cell = (cells[i] ?? '').trim();
      const value = cell === '' ? 0 : Number(cell);
      if (Number.isNaN(value)) {
        throw new Error(`Line ${index + 2}: "${cell}" in column ${column} is not a number`);
      }
      row[column] = value;
    });
    return row as Row;
  });
}
