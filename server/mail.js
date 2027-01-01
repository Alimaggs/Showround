// Sending email, through Mailgun. Showround sends one kind: the link a person
// signs in with.
//
// With no Mailgun settings, which is only allowed outside production, the
// message is printed where the server was started instead of sent, so that
// signing in can be tried on one's own computer.

export function openMail(settings, log = console) {
  if (!settings.apiKey) {
    return {
      kind: 'console',
      async send({ to, subject, text }) {
        log.log(`\n--- Email to ${to}: ${subject} ---\n${text}\n---\n`)
      },
    }
  }

  const host = settings.region === 'eu' ? 'api.eu.mailgun.net' : 'api.mailgun.net'
  const endpoint = `https://${host}/v3/${encodeURIComponent(settings.domain)}/messages`
  const authorization = `Basic ${Buffer.from(`api:${settings.apiKey}`).toString('base64')}`

  return {
    kind: 'mailgun',
    async send({ to, subject, text, html }) {
      const body = new URLSearchParams({ from: settings.from, to, subject, text, ...(html ? { html } : {}) })
      // Mailgun's click tracking rewrites links to pass through its own
      // servers. A sign-in link must reach the person exactly as written.
      body.set('o:tracking', 'no')
      const response = await fetch(endpoint, { method: 'POST', headers: { Authorization: authorization }, body, signal: AbortSignal.timeout(15000) })
      if (!response.ok) throw new Error(`Mailgun answered ${response.status}: ${(await response.text()).slice(0, 200)}`)
    },
  }
}
