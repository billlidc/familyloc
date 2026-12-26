// Execute the production migration and functions on PostgreSQL compiled to WASM.
// Only the external Supabase HTTP gateway is replaced. Assertions check its contract.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import endpoint from '../api/family.js'
import { hash } from '../api.js'

export async function postgresFixture(t) {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;')
  const sql = readFileSync(new URL('../supabase/setup.sql', import.meta.url), 'utf8')
  await db.exec(sql)
  await db.exec(sql)
  for (const role of ['anon', 'authenticated']) {
    await db.exec('set role ' + role)
    for (const query of [
      'select * from familyloc.members',
      "select public.familyloc_read('{}')",
      "select public.familyloc_update('{}','{}')"
    ]) {
      await assert.rejects(db.query(query), /permission denied/)
    }
    await db.exec('reset role')
  }
  await db.exec('set role service_role')
  const env = {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SECRET_KEY: 'sb_secret_synthetic',
    AMAP_KEY: ''
  }
  for (const [name, value] of Object.entries(env)) {
    const saved = process.env[name]
    t.after(() => {
      if (saved === undefined) delete process.env[name]
      else process.env[name] = saved
    })
    process.env[name] = value
  }
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.headers.apikey, env.SUPABASE_SECRET_KEY)
    assert.equal(options.method, 'POST')
    const { criteria, changes } = JSON.parse(options.body)
    const read = url.endsWith('/familyloc_read')
    assert.equal(url, env.SUPABASE_URL + '/rest/v1/rpc/familyloc_' + (read ? 'read' : 'update'))
    const { rows } = await db.query(
      read
        ? 'select public.familyloc_read($1) as result'
        : 'select public.familyloc_update($1,$2) as result',
      read ? [criteria] : [criteria, changes]
    )
    return Response.json(rows[0].result)
  })
  return async () => {
    await db.exec('reset role; truncate familyloc.members')
    for (const id of 'abcd') {
      await db.query(
        'insert into familyloc.members(id,family,name,access_hash) values ($1,$2,$3,$4)',
        [id, id === 'd' ? 'other' : 'home', id, hash(hash('demo-' + id))]
      )
    }
    await db.query(
      "update familyloc.members set device_hash='sample',stamp=100,lat=49,lng=-123,accuracy=10 where id in ('b')"
    )
    await db.exec('set role service_role')
    const result = await db.query('select public.familyloc_read($1) as members', [
      { family: 'home' }
    ])
    assert.deepEqual(result.rows[0].members, [])
    return (request) => endpoint.fetch(request)
  }
}
