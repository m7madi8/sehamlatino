import pg from 'pg'

const url =
  process.env.DATABASE_URL ??
  'postgresql://seham:seham_dev_change_me@127.0.0.1:55432/seham_latino_test'
const client = new pg.Client({ connectionString: url })
await client.connect()
await client.query(`
DO $$ BEGIN
  ALTER TYPE enum_payments_verification_status ADD VALUE IF NOT EXISTS 'merchant_verified';
EXCEPTION WHEN duplicate_object THEN null; END $$;
`)
await client.end()
console.log('merchant_verified enum ok on', new URL(url).pathname.slice(1))