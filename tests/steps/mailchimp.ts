// Sentences about this plugin's connections to Mailchimp, and about the
// MissionFlow records its job reads: people who belong to an Initiative. The
// sentences about MissionFlow's own screens and jobs sit beside this file.
import { type Locator, type Page, expect } from '@playwright/test'
import { PLUGIN } from '../harness/plugin.ts'
import { codeFor } from '../harness/authenticator.ts'
import { Given, Then, When } from '../harness/fixtures.ts'

async function open(page: Page, address: string) {
  await page.goto(address)
  await page.waitForLoadState('networkidle')
}

/** The row of the plugin on the Setup › Plugins page. */
const pluginRow = (page: Page) => page.locator('tbody tr', { hasText: PLUGIN.name })

When('I open the plugin\'s connections', async ({ page }) => {
  await open(page, '/admin/plugins')
  await pluginRow(page).getByRole('button', { name: 'Connections' }).click()
  await expect(page.getByText('API key', { exact: true }).first()).toBeVisible()
})

/** Mailchimp has more data centers than one connection may list hosts, so
 *  the plugin has two connections, and neither has keys yet. */
Then('the plugin says its keys are not saved', async ({ page }) => {
  await expect(page.getByText('until keys are saved')).toHaveCount(2)
  await expect(page.getByText('us1.api.mailchimp.com', { exact: false }).first()).toBeVisible()
  await expect(page.getByText('us11.api.mailchimp.com', { exact: false }).first()).toBeVisible()
})

When('I turn the plugin off', async ({ page }) => {
  await open(page, '/admin/plugins')
  await pluginRow(page).getByRole('button', { name: 'Turn off' }).click()
  await expect(pluginRow(page).locator('.badge')).toHaveText('Off')
})

Then('the Scheduled jobs page doesn\'t list the plugin', async ({ page }) => {
  await open(page, '/admin/jobs')
  await expect(page.locator('tbody tr', { hasText: PLUGIN.name })).toHaveCount(0)
})

Then('the plugin\'s screen {string} is not there', async ({ page }, screen: string) => {
  await open(page, `/p/${PLUGIN.id}/${screen}`)
  await expect(page.getByText('No such screen')).toBeVisible()
})

// ---------- MissionFlow's own records ----------

const said = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The box on a record form whose own label reads `label`. A required field
 *  shows a * after its label, and a reference's label has no `for`, so the
 *  box is found by the label element rather than by the label of its input. */
const box = (page: Page, form: Locator, label: string) =>
  form.locator('.field').filter({ has: page.locator('xpath=./label').filter({ hasText: new RegExp(`^\\s*${said(label)}(\\s*[*?])*\\s*$`) }) })

/** Types a name into a lookup box and clicks the record it offers, as staff
 *  do. The box only offers records while it is open, so the name is typed
 *  one letter at a time. */
async function lookUp(page: Page, field: Locator, name: string) {
  const input = field.locator('.lookup input').first()
  await input.click()
  await input.pressSequentially(name, { delay: 20 })
  const found = field.locator('.lookup-results > div:not(.muted)')
  await expect(found.first(), `typing "${name}" offered no record`).toBeVisible()
  await found.filter({ hasText: new RegExp(`^\\s*${said(name)}(\\s|$)`) }).first().click()
  await input.blur()
}

/** The id of the last person made, by the name the scenario called them. */
const people: Record<string, string> = {}

/** Fills in and saves a new record of one of MissionFlow's own objects. A
 *  true or false ticks a box, a name in a lookup box picks a record, and
 *  anything else goes in the field's own input or picklist. */
async function saveNew(page: Page, object: string, values: Record<string, string | boolean>) {
  await open(page, `/o/${object}/new`)
  const form = page.locator('form.record-form')
  for (const [label, cell] of Object.entries(values)) {
    const field = box(page, form, label)
    await expect(field, `the ${object} form has no "${label}" box`).toBeVisible()
    if (typeof cell === 'boolean') await field.locator('input[type=checkbox]').first().setChecked(cell)
    else if (await field.locator('.lookup').count()) await lookUp(page, field, cell)
    else if (await field.locator('select').count()) await field.locator('select').first().selectOption({ label: cell })
    else await field.locator('input, textarea').first().fill(cell)
  }
  await page.locator('.page-header').getByRole('button', { name: 'Save' }).click()
  await page.waitForLoadState('networkidle')
  await expect(page, 'the new record was saved').toHaveURL(/\/o\/\w+\/[0-9a-f-]{36}$/i)
  return page.url().split('/').pop()!
}

Given('an Initiative called {string} that is {string}', async ({ page }, name: string, status: string) => {
  await saveNew(page, 'initiative', { Name: name, Type: 'Other', Status: status })
})

Given('a person called {string} with the email {string}', async ({ page }, name: string, email: string) => {
  const [first, ...rest] = name.split(' ')
  people[name] = await saveNew(page, 'person', { 'First Name': first, 'Last Name': rest.join(' '), Email: email })
})

Given('{string} is {string} to {string}', async ({ page }, person: string, status: string, initiative: string) => {
  await saveNew(page, 'participation', { Person: person, Initiative: initiative, Status: status })
})

// ---------- another pair of hands ----------

/** A volunteer's own sign-in, made from the Users page: a person with no
 *  staff profile, so they see only what MissionFlow shows the public. */
const volunteers: Record<string, { email: string; password: string }> = {}

Given('a volunteer called {string}', async ({ page }, name: string) => {
  const said = name.split(' ')
  const person = (volunteers[name] ??= { email: `volunteer-${said[0].toLowerCase()}@example.org`, password: 'Volunteer-Test-Only-1!' })
  await open(page, '/admin/users')
  await page.getByRole('button', { name: 'New User' }).click()
  await page.locator('#user-email').fill(person.email)
  await page.locator('#user-name').fill(name)
  await page.locator('#user-password').fill(person.password)
  await page.getByRole('button', { name: 'Create user' }).click()
  await expect(page.locator('tbody tr', { hasText: person.email })).toBeVisible()
})

/** Signs in as that volunteer. A profile that asks for two-step sign-in
 *  sets up here, as the administrator's does. */
When('I sign in as {string}', async ({ page }, name: string) => {
  const { email, password } = volunteers[name]
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.locator('input[type=password]').fill(password)
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click()
  if (await page.getByLabel('Your setup key').isVisible().catch(() => false)) {
    const key = await page.getByLabel('Your setup key').innerText()
    await page.getByLabel(/Type the 6-digit code/).fill(codeFor(key))
    await page.getByRole('button', { name: 'Turn on' }).click()
    await page.getByLabel('I have saved my recovery codes').check()
    await page.getByRole('button', { name: 'Done' }).click()
  }
  await page.waitForURL((url) => url.pathname === '/')
})

/** The Do Not Contact box on a person's own form, as the box is ticked. */
const doNotContact = async (page: Page, person: string) => {
  await open(page, `/o/person/${people[person]}/edit`)
  return box(page, page.locator('form.record-form'), 'Do Not Contact').locator('input[type=checkbox]')
}

Then('the Do Not Contact box for {string} is off', async ({ page }, person: string) => {
  await expect(await doNotContact(page, person)).not.toBeChecked()
})

Then('the Do Not Contact box for {string} is ticked', async ({ page }, person: string) => {
  await expect(await doNotContact(page, person)).toBeChecked()
})
