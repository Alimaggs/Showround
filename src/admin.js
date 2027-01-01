// The owner's accounts page: who has an account, what plan they are on, and
// the tours they have published.
//
// Nothing here is a safeguard. The publishing server decides who the owner
// is and refuses everyone else; this page only shows what it is given.

import {
  addAccount, changeAccount, deleteAccountTour, fetchAccount, listAccounts, listAccountTours,
  publishEnabled, requestSignInLink, signInWithLink, signOut, storedSession,
} from './publish.js'

const $ = (selector) => document.querySelector(selector)
const main = $('#admin')
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`
const day = (value) => (value ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '')

function megabytes(bytes) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

let account = null
let users = []
let plans = []
// Whose tours are shown, and what they are: account id -> tours, or an error.
const opened = new Map()
let notice = null

let toastTimer
function toast(message) {
  const element = $('#toast')
  element.textContent = message
  element.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { element.hidden = true }, 3200)
}

function confirmAction({ title, copy, action }) {
  return new Promise((resolve) => {
    const dialog = $('#confirm')
    $('#confirm-title').textContent = title
    $('#confirm-copy').textContent = copy
    $('#confirm-action').textContent = action
    dialog.returnValue = 'cancel'
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), { once: true })
    dialog.showModal()
  })
}

const noticeHtml = () => (notice ? `<p class="notice ${notice.problem ? 'problem' : ''}" role="status">${escapeHtml(notice.message)}</p>` : '')

function renderSignedOut() {
  main.innerHTML = `
    <h1>Accounts</h1>
    <div class="card narrow">
      <h2>Sign in</h2>
      <p>This page is for the owner of this Showround. You are emailed a link, and opening it on this device signs you in.</p>
      <form class="signin-form" id="signin">
        <label>Your email address<input type="email" id="signin-email" autocomplete="email" spellcheck="false" required></label>
        <button class="button primary">Email me a sign-in link</button>
      </form>
      ${noticeHtml()}
    </div>`
  $('#signin').addEventListener('submit', async (event) => {
    event.preventDefault()
    const email = $('#signin-email').value.trim()
    try {
      await requestSignInLink(email, 'admin')
      notice = { message: `If ${email} has an account, a sign-in link is on its way. It works for 20 minutes.` }
    } catch (error) {
      notice = { message: error.message, problem: true }
    }
    renderSignedOut()
  })
}

function renderNotOwner() {
  main.innerHTML = `
    <h1>Accounts</h1>
    <div class="card narrow">
      <h2>Nothing to see here</h2>
      <p>You are signed in as ${escapeHtml(account.email)}. This page is for the owner of this Showround. Your own tours are under Publish in the editor.</p>
    </div>`
}

const planOptions = (chosen) => plans.map((plan) => `<option value="${escapeHtml(plan.key)}" ${plan.key === chosen ? 'selected' : ''}>${escapeHtml(plan.label)}</option>`).join('')

function trialCell(user) {
  if (user.plan !== 'trial') return ''
  if (!user.trialEndsAt) return 'Starts at first sign-in'
  return new Date(user.trialEndsAt) < new Date() ? `Ended ${escapeHtml(day(user.trialEndsAt))}` : `Ends ${escapeHtml(day(user.trialEndsAt))}`
}

function toursHtml(user) {
  const tours = opened.get(user.id)
  if (tours === 'loading') return '<p class="quiet">Loading…</p>'
  if (tours?.problem) return `<p class="notice problem">${escapeHtml(tours.problem)}</p>`
  if (!tours.length) return '<p class="quiet">Nothing published.</p>'
  return tours.map((tour) => `
    <div class="tour">
      <div>
        <b>${escapeHtml(tour.name)}</b>
        <small>${plural(tour.scenes, 'scene')} · ${megabytes(tour.bytes)} · updated ${escapeHtml(day(tour.updatedAt))}</small>
      </div>
      <a class="link" href="${escapeHtml(tour.url)}" target="_blank" rel="noopener">Open</a>
      <button class="link" type="button" data-delete-tour="${escapeHtml(tour.id)}" data-of="${escapeHtml(user.id)}">Delete</button>
    </div>`).join('')
}

function renderOwner() {
  // What is being typed survives a redraw.
  const typed = { email: $('#add-email')?.value || '', plan: $('#add-plan')?.value || 'trial', send: $('#add-send')?.checked ?? true }
  const others = users.filter((user) => user.plan !== 'owner')
  const limit = (user) => plans.find((plan) => plan.key === user.plan)?.tours

  main.innerHTML = `
    <h1>Accounts</h1>
    <div class="stats">
      <div class="stat"><b>${others.length}</b><span>${others.length === 1 ? 'customer account' : 'customer accounts'}</span></div>
      <div class="stat"><b>${others.filter((user) => user.plan === 'trial').length}</b><span>on the free trial</span></div>
      <div class="stat"><b>${users.reduce((sum, user) => sum + user.tours, 0)}</b><span>published tours</span></div>
    </div>

    <div class="card">
      <h2>Add an account</h2>
      <form class="add-form" id="add">
        <label>Email address<input type="email" id="add-email" spellcheck="false" required value="${escapeHtml(typed.email)}"></label>
        <label>Plan<select id="add-plan">${planOptions(typed.plan)}</select></label>
        <label class="check"><input type="checkbox" id="add-send" ${typed.send ? 'checked' : ''}> Email them how to sign in</label>
        <button class="button primary">Add account</button>
      </form>
      ${noticeHtml()}
    </div>

    <div class="card">
      <h2>Everyone</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Email</th><th>Plan</th><th>Tours</th><th>Last signed in</th><th>Trial</th><th></th></tr></thead>
          <tbody>
            ${users.map((user) => `
              <tr class="${user.disabled ? 'off' : ''}">
                <td class="email">${escapeHtml(user.email)}${user.disabled ? '<span class="tag">Switched off</span>' : ''}</td>
                <td>${user.plan === 'owner' ? 'Owner' : `<select data-plan="${escapeHtml(user.id)}" aria-label="Plan for ${escapeHtml(user.email)}">${planOptions(user.plan)}</select>`}</td>
                <td>${user.tours}${limit(user) ? ` of ${limit(user)}` : ''}</td>
                <td>${user.lastSeenAt ? escapeHtml(day(user.lastSeenAt)) : 'Never'}</td>
                <td>${trialCell(user)}</td>
                <td class="actions">
                  <button class="link" type="button" data-tours="${escapeHtml(user.id)}" aria-expanded="${opened.has(user.id)}">${opened.has(user.id) ? 'Hide tours' : 'Show tours'}</button>
                  ${user.plan === 'owner' ? '' : `<button class="link" type="button" data-switch="${escapeHtml(user.id)}">${user.disabled ? 'Switch on' : 'Switch off'}</button>`}
                </td>
              </tr>
              ${opened.has(user.id) ? `<tr class="tours"><td colspan="6">${toursHtml(user)}</td></tr>` : ''}`).join('')}
          </tbody>
        </table>
      </div>
    </div>`
}

function render() {
  $('#signed-in').hidden = !account
  $('#signed-in').textContent = account ? account.email : ''
  $('#sign-out').hidden = !account
  if (!publishEnabled) {
    main.innerHTML = '<h1>Accounts</h1><div class="card narrow"><p>This copy of Showround is not connected to a publishing server, so there are no accounts to manage.</p></div>'
  } else if (!account) renderSignedOut()
  else if (!account.owner) renderNotOwner()
  else renderOwner()
}

// The server no longer accepting the session sends the page back to sign-in.
function failed(error) {
  if (error.status === 401) {
    account = null
    notice = { message: 'Sign in again to carry on.', problem: true }
  } else {
    notice = { message: error.message, problem: true }
  }
  render()
}

async function loadUsers() {
  const answer = await listAccounts()
  users = answer.users
  plans = answer.plans
}

async function loadTours(id) {
  try {
    opened.set(id, await listAccountTours(id))
  } catch (error) {
    if (error.status === 401) return failed(error)
    opened.set(id, { problem: error.message })
  }
  render()
}

async function start() {
  // A sign-in link opens this page with its token after the #. It is taken
  // out of the address at once, then exchanged for a session.
  const match = /^#signin=([A-Za-z0-9_-]{20,100})$/.exec(location.hash)
  if (match && publishEnabled) {
    history.replaceState(null, '', location.pathname + location.search)
    try {
      await signInWithLink(match[1])
    } catch (error) {
      notice = { message: error.message, problem: true }
    }
  }
  if (publishEnabled && storedSession()) {
    try {
      account = await fetchAccount()
      if (account.owner) await loadUsers()
    } catch (error) {
      if (error.status !== 401) notice = { message: error.message, problem: true }
      account = error.status === 401 ? null : account
    }
  }
  render()
}

$('#sign-out').addEventListener('click', async () => {
  await signOut()
  account = null
  notice = null
  opened.clear()
  render()
})

main.addEventListener('submit', async (event) => {
  if (event.target.id !== 'add') return
  event.preventDefault()
  const email = $('#add-email').value.trim()
  try {
    const answer = await addAccount(email, $('#add-plan').value, $('#add-send').checked)
    $('#add-email').value = ''
    notice = answer.emailProblem ? { message: answer.emailProblem, problem: true }
      : { message: answer.emailed ? `${email} was added and emailed how to sign in.` : `${email} was added. Nothing was emailed, so let them know.` }
    await loadUsers()
    render()
  } catch (error) {
    failed(error)
  }
})

main.addEventListener('change', async (event) => {
  const id = event.target.dataset.plan
  if (!id) return
  try {
    await changeAccount(id, { plan: event.target.value })
    toast('Plan changed')
    await loadUsers()
    render()
  } catch (error) {
    failed(error)
  }
})

main.addEventListener('click', async (event) => {
  const toursOf = event.target.closest('[data-tours]')?.dataset.tours
  if (toursOf) {
    if (opened.has(toursOf)) {
      opened.delete(toursOf)
      return render()
    }
    opened.set(toursOf, 'loading')
    render()
    return loadTours(toursOf)
  }

  const switching = event.target.closest('[data-switch]')?.dataset.switch
  const user = users.find((item) => item.id === switching)
  if (user) {
    if (!user.disabled && !(await confirmAction({
      title: `Switch off ${user.email}?`,
      copy: 'They are signed out at once and cannot sign in or publish. Their published tours stay online until you delete them.',
      action: 'Switch off account',
    }))) return
    try {
      await changeAccount(user.id, { disabled: !user.disabled })
      toast(user.disabled ? 'Account switched on' : 'Account switched off')
      await loadUsers()
      render()
    } catch (error) {
      failed(error)
    }
    return
  }

  const remove = event.target.closest('[data-delete-tour]')
  if (remove) {
    const ownerId = remove.dataset.of
    const tours = opened.get(ownerId)
    const tour = Array.isArray(tours) && tours.find((item) => item.id === remove.dataset.deleteTour)
    if (!tour) return
    const whose = users.find((item) => item.id === ownerId)?.email
    if (!(await confirmAction({
      title: `Delete "${tour.name}"?`,
      copy: `This is ${whose}'s published tour. Its link and any embeds of it stop working straight away, and it cannot be brought back. The copy in their editor is not affected.`,
      action: 'Delete published tour',
    }))) return
    try {
      await deleteAccountTour(tour.id)
      toast('Published tour deleted')
      await loadUsers()
      await loadTours(ownerId)
    } catch (error) {
      failed(error)
    }
  }
})

start()
