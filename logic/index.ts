// Mailchimp Tags: the plugin's code starts here.
import { checkKeys } from "./mailchimp"
import { overview } from "./overview"
import { run } from "./sync"

// Checks keys an administrator is about to save, and says whose account they
// belong to. If this throws, the keys are not kept. There are two connections,
// one for each set of Mailchimp data centers, and they are checked the same way.
function verifyFor(connection: string) {
  return () => {
    const account = checkKeys(connection)
    return { id: account.id, name: `${account.name}, audience "${account.audience}"` }
  }
}

export const verify = {
  mc_a: verifyFor("mc_a"),
  mc_b: verifyFor("mc_b"),
}

// The daily job and the one screen, by the ids in the manifest.
export const schedules = { sync: run }
export const screens = { overview }
