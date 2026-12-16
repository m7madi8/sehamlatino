import 'dotenv/config'
import { spawn } from 'node:child_process'

import {
  assertDedicatedStaffEmail,
  assertStaffPassword,
  designatedStaffEmail,
} from '../src/lib/staff-allowlist.ts'

delete process.env.ACADEMY_OS_STAFF_PASSWORD

const email = assertDedicatedStaffEmail(designatedStaffEmail())

/** PowerShell reads each key itself. Stars go to the console; the secret stays on stdout for this process only. */
const maskedPasswordCommand = `
$ErrorActionPreference = 'Stop'
$prompt = $env:STAFF_PASSWORD_PROMPT
if ([string]::IsNullOrEmpty($prompt)) { throw 'Missing password prompt.' }
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::Error.Write($prompt)
$secret = New-Object System.Text.StringBuilder
while ($true) {
  $key = [Console]::ReadKey($true)
  if ($key.Key -eq [ConsoleKey]::Enter) {
    [Console]::Error.WriteLine()
    break
  }
  if ($key.Key -eq [ConsoleKey]::Backspace) {
    if ($secret.Length -gt 0) {
      [void]$secret.Remove($secret.Length - 1, 1)
      [Console]::Error.Write([char]8)
      [Console]::Error.Write(' ')
      [Console]::Error.Write([char]8)
    }
    continue
  }
  $char = $key.KeyChar
  if ($char -eq [char]0 -or [char]::IsControl($char)) { continue }
  [void]$secret.Append($char)
  [Console]::Error.Write('*')
}
[Console]::Out.WriteLine($secret.ToString())
`

function promptStaffPassword(label: string): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error('Staff password must be entered in an interactive PowerShell session.')
  }

  return new Promise((resolve, reject) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NoLogo', '-Command', maskedPasswordCommand], {
      stdio: ['inherit', 'pipe', 'inherit'],
      windowsHide: false,
      env: {
        SystemRoot: process.env.SystemRoot,
        WINDIR: process.env.WINDIR,
        PATH: process.env.PATH,
        STAFF_PASSWORD_PROMPT: label,
      },
    })
    const stdout: Buffer[] = []
    child.stdout.on('data', (chunk: Buffer) => {
      stdout.push(chunk)
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error('Password entry was cancelled.'))
        return
      }
      const entered = Buffer.concat(stdout).toString('utf8').replace(/\r?\n$/, '')
      resolve(entered)
    })
  })
}

const password = await promptStaffPassword('New password: ')
const confirmation = await promptStaffPassword('Confirm password: ')
if (password !== confirmation) {
  throw new Error('Passwords do not match.')
}
assertStaffPassword(password)

const { getPayload } = await import('payload')
const { default: config } = await import('../src/payload.config.js')
const payload = await getPayload({ config })

const existing = await payload.find({
  collection: 'users',
  where: { email: { equals: email } },
  limit: 1,
  overrideAccess: true,
})

if (existing.docs.length > 0) {
  if (process.env.ACADEMY_OS_RESET_PASSWORD !== 'confirm') {
    console.log(`exists ${email} — password unchanged`)
    process.exit(0)
  }

  await payload.update({
    collection: 'users',
    id: existing.docs[0].id,
    data: { password },
    overrideAccess: true,
  })
  console.log(`password updated ${email}`)
} else {
  await payload.create({
    collection: 'users',
    data: { email, password, role: 'owner', displayName: 'Seham' },
    overrideAccess: true,
  })
  console.log(`created ${email}`)
}

process.exit(0)
