import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const rawPath = path.join(root, 'src/migrations/sql/phase03_identity_baseline.raw.sql')
const outPath = path.join(root, 'src/migrations/sql/phase03_identity_baseline.sql')

const cid = execSync('docker ps -q -f ancestor=postgres:16-alpine', { encoding: 'utf8' })
  .trim()
  .split(/\r?\n/)[0]
if (!cid) throw new Error('postgres container not running')

const dump = execSync(
  `docker exec ${cid} pg_dump -U seham -d seham_latino --schema-only --no-owner --no-privileges ` +
    `-t users -t users_sessions -t students -t students_sessions -t media -t security_audit_logs ` +
    `-t payload_kv -t payload_locked_documents -t payload_locked_documents_rels ` +
    `-t payload_migrations -t payload_preferences -t payload_preferences_rels`,
  { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 },
)
fs.writeFileSync(rawPath, dump, 'utf8')

const enumBlock = `CREATE TYPE public.enum_media_usage AS ENUM ('marketing', 'course-cover', 'internal');
CREATE TYPE public.enum_security_audit_logs_actor_type AS ENUM ('system', 'admin', 'student');
CREATE TYPE public.enum_security_audit_logs_subject_type AS ENUM ('user', 'student');
CREATE TYPE public.enum_students_account_status AS ENUM ('active', 'suspended');
CREATE TYPE public.enum_students_preferred_language AS ENUM ('ar', 'en');
CREATE TYPE public.enum_users_role AS ENUM ('owner', 'admin');
`

let sql = dump
  .split(/\r?\n/)
  .filter((line) => !line.startsWith('\\restrict') && !line.startsWith('\\unrestrict'))
  .join('\n')

const relsStart = sql.indexOf('CREATE TABLE public.payload_locked_documents_rels (')
const relsEnd = sql.indexOf(');', relsStart) + 3
sql =
  sql.slice(0, relsStart) +
  `CREATE TABLE public.payload_locked_documents_rels (
    id integer NOT NULL,
    "order" integer,
    parent_id integer NOT NULL,
    path character varying NOT NULL,
    users_id integer,
    media_id integer,
    students_id integer,
    security_audit_logs_id integer
);` +
  sql.slice(relsEnd)

const skipRef = [
  'checkout_idempotency',
  'enrollments',
  'public.orders',
  'public.payments',
  'public.refunds',
  'public.courses',
  'public.lessons',
]
sql = sql.replace(
  /ALTER TABLE ONLY public\.payload_locked_documents_rels\s+ADD CONSTRAINT [^\n]+\n\s+FOREIGN KEY \([^)]+\) REFERENCES public\.[^\n]+;\n\n/g,
  (block) => {
    if (skipRef.some((ref) => block.includes(ref))) return ''
    return block
  },
)

const skipIndex = [
  'checkout_idempotency',
  'enrollments_id',
  'orders_id',
  'payments_id',
  'refunds_id',
  'courses_id',
  'lessons_id',
]
sql = sql.replace(
  /-- Name: [^\n]+\n--\n\nCREATE INDEX [^\n]+\n\n/g,
  (block) => {
    if (skipIndex.some((ref) => block.includes(ref))) return ''
    return block
  },
)

const cleaned = `${enumBlock}\n\n${sql}`
fs.writeFileSync(outPath, cleaned, 'utf8')
console.log(`[regen] wrote ${outPath} (${cleaned.length} bytes)`)