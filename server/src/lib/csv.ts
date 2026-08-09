export interface CsvRow {
  originalUrl: string;
  shortUrl: string;
  accessCount: number;
  createdAt: Date;
}

const HEADER = "originalUrl,shortUrl,accessCount,createdAt";

function escapeField(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildCsv(rows: CsvRow[]): string {
  const lines = [HEADER];
  for (const row of rows) {
    lines.push(
      [row.originalUrl, row.shortUrl, String(row.accessCount), row.createdAt.toISOString()]
        .map(escapeField)
        .join(",")
    );
  }
  return lines.join("\n");
}
