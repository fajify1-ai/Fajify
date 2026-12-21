# Web localization regression checks

- Customer: English, Nigerian Pidgin, Yorùbá, Igbo, Hausa and French. Business: English, Nigerian Pidgin, Yorùbá, Igbo and Hausa.
- Preferences are browser-local and scoped separately to Customer and Business. English is the initial language. Verify an active locale after navigation, reload and a storage update from a second tab.
- Browser coverage is in `account-language.browser.mjs`, `discovery-language.browser.mjs`, and `transaction-language.browser.mjs`. Each points to a loopback webapp with disposable fixture data; no live transactions are expected. The Business checks are in `apps/business_web/test/adaptive.browser.mjs`.
- Check a representative mobile and desktop layout, both themes, translated controls and status states, unchanged merchant-provided text, and date/time output that preserves Lagos slot interpretation.
- First-party interface text is translated. Merchant listings and messages, customer-entered text, official English legal copy and unknown server-provided messages retain their original content. Translators should review terminology and tone before release.
