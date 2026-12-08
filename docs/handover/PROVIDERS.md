# TrAIcer providers and plugins

**DRAFT for Jim's review.** Prepared 8 Dec 2026 by the outgoing TrAIcer PM. This lists the plugins and third-party providers the replacement TrAIcer PM in Grok Build takes responsibility for.

No key values, tokens or passwords are in this file. Where a setting holds a key, only the setting's name is given.

Sources: Jim's notes, the files in this repo's `docs/`, and checks run on 8 Dec 2026 (public DNS, the TLS certificate, the GitHub Pages settings). "To verify" means nobody has confirmed it yet.

| Provider | What it's used for | Account | Status / next action | Renewal / expiry |
|---|---|---|---|---|
| **GitHub** | Code repo `goptgs/traicer-web`. GitHub Pages serves traicer.golf from the `gh-pages` branch (`CNAME` = traicer.golf). | `goptgs` | PRs #24 (single-clip), #25 (multi-clip, live on `/app`) and #26 (BST, slice fix, faster tracer) are open and not merged. Never merge without Jim. | None known |
| **GoDaddy** | DNS for `goptgs.com` and `traicer.golf`. Checked 8 Dec 2026: both use GoDaddy nameservers (`domaincontrol.com`). `traicer.golf` and `www.traicer.golf` point to the GitHub Pages IPs. | To verify | Domain renewal dates to verify in GoDaddy. | To verify |
| **HTTPS certificate for traicer.golf** (GitHub Pages) | Secure the site. | GitHub repo settings | **Not done.** Checked 8 Dec 2026: the certificate served for traicer.golf is `*.github.io`, and "Enforce HTTPS" is off in the Pages settings. The DNS is right, so this looks like a GitHub Pages certificate that hasn't been issued or enforced. It blocks launch. | n/a |
| **Google Workspace** (goptgs.com) | Email and admin for PTGS. | Jim (`jim@goptgs.com`) is the admin | In use. | To verify |
| **Gmail** (`jim@goptgs.com`) | Jim's email. SaaS alerts arrive here. | `jim@goptgs.com` | In use. | n/a |
| **Google Drive** | Files and sharing. | To verify (likely `jim@goptgs.com`) | To verify which TrAIcer files live there. | n/a |
| **Gmail-triggered alerts routine** | Watches `jim@goptgs.com` for SaaS billing, security and pause notices. | Old Grok Bot account | **Paused**, at Jim's request, when TrAIcer work was paused to save usage. The new PM should recreate it in Grok Build. | n/a |
| **Supabase** | Planned database for the Skill waitlist and sign-ups. The landing page `index.html` on `gh-pages` loads `@supabase/supabase-js` from jsDelivr and has a sign-up form. | Alerts go to `jim@goptgs.com` | **Waitlist database not live.** The landing page's `SUPABASE_ANON_KEY` is still the placeholder `REPLACE_WITH_SUPABASE_ANON_KEY`. Supabase project and plan to verify. | To verify |
| **Stripe** | Payments and the launch offer (first 10 registered users get 3 months free). | To verify | **Tax ID outstanding.** Trial vs coupon mechanics still to build. Paid price after the trial is still TBD. No auto-charge unless the user opts in. | n/a |
| **Anthropic API** | API key used by the old bot team. | To verify | Check whether it's still needed under Grok Build before renewing. | **Key expires 11 Dec 2026** |
| **Miro** | Domain Storytelling board for Stories 1–4 (board id `uXjVEJMNAWk`). | To verify | Board pictures are in [docs/spec](../spec/README.md) as SVG. Confirm the new account can open the board. | To verify |
| **Netlify** | Not known. | Connector not signed in on the old account | **To verify** whether TrAIcer uses it at all. No Netlify files or settings were found in the repo or the spec. | To verify |
| **jsDelivr, Google Fonts** | The landing page loads the Supabase JS library from jsDelivr and Inter/Rajdhani from Google Fonts. The app bundles its fonts in `fonts/`. | None (public CDNs) | No account to manage. Noted only because the landing page depends on them. | n/a |

Other names that came up but are **not** providers to manage: Cloudflare analytics is mentioned in the growth plan as "not in the current rebuild". X, Reddit, YouTube Shorts, Instagram and TikTok are launch channels in [docs/growth](../growth/launch-offer-plan-2026-12.md). Claude Code, Grok and ChatGPT are the AI Assistants the planned Skill runs in.

## Checklist: moving each provider to Jim's `jim@goptgs.com` Grok Build context

- [ ] **GitHub:** confirm Grok Build can read and push `goptgs/traicer-web`, including `gh-pages`. Use the commit identity `goptgs <jim@goptgs.com>`.
- [ ] **GoDaddy:** confirm Jim can sign in, and note the renewal dates for `traicer.golf` and `goptgs.com`.
- [ ] **HTTPS:** in the repo's Pages settings, check the custom-domain certificate for traicer.golf, then turn on "Enforce HTTPS". Check `https://traicer.golf` in a browser.
- [ ] **Google Workspace / Gmail / Drive:** confirm access under `jim@goptgs.com`.
- [ ] **Alerts routine:** recreate the Gmail-triggered watch on `jim@goptgs.com` for SaaS billing, security and pause notices. Keep it paused until Jim says go.
- [ ] **Supabase:** find the project, confirm its owner account, and decide whether to wire the landing-page waitlist form. Set the key in the hosting setting, never in the repo.
- [ ] **Stripe:** find the account, settle the tax ID, and decide trial vs coupon for the launch offer.
- [ ] **Anthropic:** before 11 Dec 2026, decide whether the key is needed in the new setup. Rotate or let it lapse.
- [ ] **Miro:** confirm the board opens for the new account, and share it if needed.
- [ ] **Netlify:** confirm whether it's used. If not, drop it from this list.
