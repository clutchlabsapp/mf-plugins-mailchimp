// Mailchimp Tags: the plugin's code starts here.
import { checkKeys } from "./mailchimp"
import { overview } from "./overview"
import { run } from "./sync"

// Checks a key an administrator is about to save, and says whose account it
// belongs to and which audience. If this throws, the key is not kept.
export const verify = {
  mailchimp() {
    const account = checkKeys()
    return { id: account.id, name: `${account.name}, audience "${account.audience}"` }
  },
}

// The daily job and the one screen, by the ids in the manifest.
export const schedules = { sync: run }
export const screens = { overview }
