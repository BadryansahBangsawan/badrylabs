/** A nightly export: the rows of each table, in the order they can be inserted again. */
export interface Backup {
  createdAt: string
  tables: { name: string; rows: Record<string, unknown>[] }[]
}

const isTable = (table: unknown) => {
  const { name, rows } = (table ?? {}) as Partial<Backup['tables'][number]>
  return typeof name === 'string' && Array.isArray(rows)
}

/** The export as read from its file, refused when it is not a whole one with rows in it. */
export function checkBackup(value: unknown): Backup {
  const { createdAt, tables } = (value ?? {}) as Partial<Backup>
  if (typeof createdAt !== 'string' || !Array.isArray(tables) || !tables.every(isTable)) {
    throw new Error('Backup refused: this is not an export of hq.')
  }
  if (tables.every((table) => table.rows.length === 0)) {
    throw new Error('Backup refused: the export holds no rows.')
  }
  return { createdAt, tables }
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
