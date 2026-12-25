// Public half of the key that fixes this extension's Chrome id (manifest `key`, docs/adr/0009 M8-T5a
// addendum). The private half was never written to disk and no longer exists: it is not needed to load
// the extension, and the Chrome Web Store signs uploads with its own key (see the addendum).
export const EXTENSION_PUBLIC_KEY =
  "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAoIay6L/4lWj5eJYzyQZ8VVfxM5TfgM6EzYK5e61XdGEf92eF/Ugd6U9vIGlAsSGKP/PUqLRBy1BaIqEsjV1LUQVQF9FlCK0JhJhsDhgwiD+3Pjf8OzdJUGVZL2rz+WnmbhgAqWOAlonILPb6uIgw7H8R+Cxv9m8VQzWiOfTiQ4pSpRmohzGc708sPWJjGiZvXutPGsx7SajwoCm4dlBWkZsWUy4tB7yoGopYei6b+l9PAEvH4vlDvCYXAKIKk+AczhJCj59ZeWj6P8hnBoHavGspyEPePFdsUfdkB9DJ/VpMIquvuTT3tv7hp0NJ7rHAIsAtiYqEW3SafO7mG2gfVwIDAQAB";

/** The id Chrome derives from that key; the relay allows `chrome-extension://<this id>` (config.ts). */
export const EXTENSION_ID = "jnnnefjhadaeellfmpclbhnncjoeepgb";
