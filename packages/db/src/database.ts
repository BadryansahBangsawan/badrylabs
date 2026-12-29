/**
 * The one D1 database. `id` names the local database until the remote one exists; then it is
 * replaced by the id `cf d1 create` prints. hq's binding and the migration script read it here.
 */
export const DATABASE = { name: 'badrylabs', id: '7b3f2c1a-9d84-4e6b-a5f0-2c8e1b94d637' } as const
