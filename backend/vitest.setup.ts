import { config as loadEnv } from 'dotenv'

// Integration tests use test.env (never committed secrets).
loadEnv({ path: 'test.env' })