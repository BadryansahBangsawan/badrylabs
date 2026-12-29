/** A nightly export: the rows of each table, in the order they can be inserted again. */
export interface Backup {
  createdAt: string
  tables: { name: string; rows: Record<string, unknown>[] }[]
}

const literal = (value: unknown) => {
  if (value === null) return 'NULL'
  if (typeof value === 'number') return String(value)
  return `'${String(value).replaceAll("'", "''")}'`
}

/** One insert per row, for a database that has the migrations and nothing else. */
export function restoreStatements(backup: Backup): string[] {
  return backup.tables.flatMap(({ name, rows }) =>
    rows.map((row) => {
      const columns = Object.keys(row)
        .map((column) => `"${column}"`)
        .join(', ')
      return `INSERT INTO "${name}" (${columns}) VALUES (${Object.values(row).map(literal).join(', ')})`
    }),
  )
}
