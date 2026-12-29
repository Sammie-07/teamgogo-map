# Reloopia — Handoff for the next code chat

Working title: **Reloopia** (pending trademark clearance). "Founded by Gogo Bethke." Neutral brand sitting on top of the #teamgogo agent roster.

Prepared December 29, 2026 for the next Claude Code session that will build the Reloopia platform.

---

## 1. What this project is

A referral gate on top of the existing public map. Four doors (buyer, seller, eXp agent, outside agent/lender). Nobody gets an agent's phone or email until the referral agreement is signed by all four parties.

Three phases:
1. **Phase 1 — Referral gate.** Build the four doors, the gated form, the agent portal, the HQ dashboard, Supabase backend, HighLevel wiring, eXp Global Referral integration layer.
2. **Phase 2 — Listings layer.** ListHub / IDX feed under eXp brokerage IDs, on the same map.
3. **Phase 3 — Lender door.** Lenders with leads but no local agent.

Monetization: 25% referral fee on Door 1 (buyer/seller), 5% platform override on Door 3 (outside agent), 0% on Door 2 (eXp agent — compliance). Plus **Influence Share**: every agent gets a tracked invite link; when an invited agent closes a platform referral, the inviter earns 20% of the platform's cut (paid out of Gogo's side only, never out of the referring agent's fee).

See the full dashboard at `docs/reloopia-dashboard.html` in this repo, and the source docs the user shared this morning (one-pager + addendum + Kristy's clickable prototype at claude.ai/artifact/KXhJcfe6P7DWRacfpaqWRn).

---

## 2. What already exists: the #teamgogo map

**You will NOT fork or rewrite the map. Reloopia consumes it live.**

### Repo and host
- **Repo:** `/Users/mac/Documents/Projects/teamgogo-map`
- **GitHub:** `Sammie-07/teamgogo-map` (main branch auto-deploys)
- **Host:** Vercel, project `teamgogo-map`
- **Domain:** `map.teamgogo.team` (Vercel custom domain)
- **Public data endpoint:** `https://map.teamgogo.team/agents.json`

### Stack
- Vite + React 18 + TypeScript
- Leaflet + react-leaflet
- Stadia Maps tiles (Alidade Smooth light + dark). Stadia requires per-domain allowlisting — each new host we add the map to needs its own Stadia property.
- Deployed via Vercel GitHub integration. Every push to `main` deploys.

### Data pipeline (keep as-is)
1. **Google Sheet** owned by Gogo is the source of truth for the agent roster (name, email, phone, city, state, zip, country, level L1/L2/L3). Sheet ID is referenced in `.github/workflows/refresh-data.yml`.
2. **GitHub Action `refresh-data.yml`** runs every 30 minutes at `:17` and `:47` past the hour, plus on manual dispatch. It calls `scripts/geocode_v2.py`.
3. **`scripts/geocode_v2.py`** reads the sheet via CSV export, geocodes US addresses through zippopotam.us (fast path, 20-worker prefetch) with Nominatim as fallback (1 req/sec), normalizes country names to ISO codes, applies `EXCLUDED_EMAILS` (per-agent hide list) and `COORD_OVERRIDES` (per-agent lat/lng override list).
4. Writes `public/agents.json`.
5. Commits + pushes. Vercel redeploys.

### Key files
- `src/App.tsx` — top-level state, country/level filters, search bar, URL param sync.
- `src/components/MapView.tsx` — Leaflet map, pins, popups, tile layer config.
- `src/types.ts` — `Agent` type: `id, name, email, email2, phone, city, state, zip, country, status, level, years, influencer, lat, lng`.
- `scripts/geocode_v2.py` — the pipeline. Contains `EXCLUDED_EMAILS`, `COORD_OVERRIDES`, `COUNTRY_NAME_TO_CODE`, `clean_state`, `clean_zip`.
- `public/agents.json` — current data. **Currently contains plain-text phone + email. This is the privacy problem to fix first.**
- `PROGRESS.md` — session log, mirrored to Google Drive.

### Current state (as of 2026-12-11)
- ~1,434 agents across 6 countries, 47 US states, 803 cities.
- eXp removed Agent IDs in 2026-09; synthetic id is now `email` (fallback: name slug).
- Status/years/influencer columns no longer come from the sheet; they're emitted as empty strings for backward compat.
- Multi-location peer matching uses name word-set fallback (since email-as-id makes numeric-id check always false).

---

## 3. How Reloopia talks to the map

**Chosen approach: Reloopia reads `https://map.teamgogo.team/agents.json` live.**

Every refresh of the map (every 30 min) propagates to Reloopia automatically. No duplicated pipeline. No manual sync.

```ts
// In Reloopia frontend, somewhere like src/lib/agents.ts
const AGENTS_URL = "https://map.teamgogo.team/agents.json";

export async function loadAgents(): Promise<Agent[]> {
  const res = await fetch(AGENTS_URL, { next: { revalidate: 300 } });
  if (!res.ok) throw new Error(`Failed to load agents: ${res.status}`);
  return res.json();
}
```

### Rules
- **Never fork `public/agents.json` into Reloopia's own repo.** Treat the map's endpoint as the canonical read-only source.
- **Never call the Google Sheet directly from Reloopia.** The map's pipeline owns ingestion, geocoding, and roster hygiene.
- If Reloopia needs an agent field that isn't in `agents.json` today, add it to the pipeline's output in this repo (`scripts/geocode_v2.py`) and bump a schema version. Changes land in all consumers within 30 minutes.

### CORS
`agents.json` is a static file on Vercel, served with permissive CORS by default. If a header issue shows up, add a `vercel.json` rule here, not a proxy in Reloopia.

---

## 4. The one urgent change in THIS repo before Reloopia launches

**The public `agents.json` currently exposes every agent's phone and email.** That was fine for a public directory. It is not fine for a referral gate.

Before Reloopia goes live, we must:

### 4a. Split public from private at the pipeline stage

Update `scripts/geocode_v2.py` so each pipeline run produces TWO outputs:

1. `public/agents.json` — **strip** `phone`, `email`, `email2`. Keep everything the map's UI needs for pins, filters, popups. This file stays on Vercel.
2. A private sync to Supabase `agents_private` — upserts `(agent_key, phone, email, email2, invite_code, platform_active, areas_served)` keyed by email. Only Reloopia's backend reads this.

The agent_key must be stable. Use primary email (fallback: name slug), same key the current pipeline uses for peer matching.

### 4b. Scrub git history

Historical commits have the contact details in them. Options (decide with Sam before running):
- Use `git filter-repo` to rewrite `public/agents.json` across history, then force-push. Breaks forks and clones.
- Or accept that historical data is leaked and rotate agent phone/email in the sheet (not practical).
- Interim: add a GitHub Action secret scan on PRs so we don't make it worse.

### 4c. Add a `vercel.json` header policy

- Set `Cache-Control: public, max-age=300, s-maxage=300` on `agents.json` so Reloopia doesn't hammer Vercel.
- Keep CORS open for `GET`.

### 4d. Audit the current frontend

Check `src/components/MapView.tsx` and any other component that renders `agent.phone` or `agent.email`. The popups currently show contact info; those need to either (a) be removed, or (b) be replaced with a "Connect me with this agent" CTA that links to reloopia.com with the agent pre-selected.

Options for 4d:
- **Option A:** map stays public-contact. Keep the phone/email on the client side after fetching from an authenticated endpoint. Complicated.
- **Option B (recommended):** map.teamgogo.team drops contact info entirely. Clicking a pin shows "Connect me with this agent" → links to `https://reloopia.com/?agent=<id>`. The map becomes the top of the funnel; Reloopia owns the gate.

Confirm which with Gogo and Kristy before writing code.

---

## 5. Where Reloopia itself lives

**New repo** (recommended). Do not nest inside the map repo.

Suggested:
- Repo: `Sammie-07/reloopia` (private at first)
- Host: Vercel, project `reloopia`
- Domain: `reloopia.com` (once trademark clears and domain is bought in Gogo's company name)
- Stack suggestion: **Next.js 16 App Router + TypeScript + Supabase + Tailwind + shadcn/ui** (matches the broader toolchain the user already uses — GGTC Payment Tracker, Analytics dashboard, Circle Portal all use similar).
- Shared design tokens with the map (coral `#d94f3b`, pale blue sea `#c9dbe8`, Inter font). Copy them over as CSS variables.

### Backend
- **Supabase** project (new): `reloopia`
- Tables listed in the dashboard (`docs/reloopia-dashboard.html` section 02).
- RLS on every table.
- Edge Functions for `/submit`, `/offers/:id/accept`, `/offers/:id/pass`, `/signatures/webhook`, `/referrals/:id/unlock`.
- `pg_cron` or a Vercel Schedule running every minute for the 2-hour timer rollover.

### Integrations
- **HighLevel** — the user already has it set up (see `project_call_dashboard` and `project_ig_dm_replies` memories). Confirm with Sam which sub-account Reloopia leads land in. Use HighLevel webhooks for signature events on Door 3 (outside brokerage e-sign).
- **eXp Global Referral Platform** — no public API known. First task is to answer: prefilled URL? Inbound webhook on signature? Email parsing fallback? Until that's answered, ship HQ's "Copy details for eXp" button as the MVP integration.
- **ManyChat** — deep-link URLs: `reloopia.com/#buy`, `#sell`, `#exp-agent`, `#other-agent`. No API needed.
- **GA4 + Microsoft Clarity** — public pages only. Mask form inputs with `data-clarity-mask="true"`.

---

## 6. First PR, concretely

If I were writing it today, PR #1 in the new Reloopia repo:

1. Next.js scaffold + Tailwind + shadcn + Supabase client.
2. Env vars: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `MAP_AGENTS_URL=https://map.teamgogo.team/agents.json`.
3. `src/lib/agents.ts` — fetch + cache `agents.json`.
4. `src/app/page.tsx` — door picker (4 cards).
5. `src/app/map/page.tsx` — Leaflet map with agent pins (pull same Stadia URL as the current map; register a new Stadia property for `reloopia.com`).
6. Masked agent card component: "Jessica S.", blurred phone/email, "Connect me with Jessica" CTA.
7. `src/app/door/[kind]/page.tsx` — the gated form (4 variants).
8. `supabase/migrations/0001_init.sql` — all tables + RLS.
9. `supabase/functions/submit/index.ts` — writes referral + first offer, fires HighLevel SMS stub (log-only in dev).

Nothing user-facing beyond that in PR #1. Prove the end-to-end skeleton before layering agent portal, HQ dashboard, timer, signatures, invites.

---

## 7. What not to touch

- **Don't change the map's data pipeline schema** except to remove `phone`/`email` from the public JSON (see §4). Downstream agents (team members looking at the map) rely on today's filters and popups.
- **Don't push to the `teamgogo-map` main branch for Reloopia work.** Any changes here are either (a) the §4 privacy split, or (b) small ops like COORD_OVERRIDES additions.
- **Don't invent referral fees.** 25% (Door 1), 5% platform override (Door 3), 20% of platform cut to inviter (Influence Share) — all addendum-confirmed; anything else needs Gogo's sign-off.
- **Don't build a custom e-sign for eXp agents.** The 4-sig agreement between eXp agents MUST live on eXp's Global Referral Platform. Reloopia only tracks status.

---

## 8. Open questions the new chat should surface before building

Tag Gogo on each of these. Don't code around them.

### Compliance
- MI broker sign-off on the public gated site.
- Which US states Gogo can refer into on her MI license.
- Can Ferny enter referrals in eXp on Gogo's behalf?
- Outside-brokerage referral agreement wording (for Door 3).
- Compliance consent text on the Door 1 form.

### eXp platform
- API or prefilled URL for Global Referral Platform?
- Can we parse signature status from eXp notification emails?
- Team-only Marketplace posts (private, before public eXp Marketplace)?
- Agent Landing Pages beta — does it fit here?
- eXp approval for the ListHub / IDX Phase 2 feed license.

### Brand
- Trademark clearance on Reloopia (pending as of Dec 29, 2026).
- Buy `reloopia.com` in Gogo's company's name.
- Decide "Founded by Gogo Bethke" endorsement placement.
- Decide: map.teamgogo.team redirect to reloopia, or keep as feeder?

### Influence Share
- Confirm the 20% proposal.
- Payout rail: HighLevel, Stripe Connect, or manual?
- Transparency: show payout history per invite link?

---

## 9. Reference material to read first

In order:

1. **One-pager** — `/Users/mac/Downloads/teamgogo-map-referral-gate-onepager.md` — the original spec.
2. **Addendum** — `/Users/mac/Downloads/map-machine-addendum-new-ideas.md` — the brand pivot (Reloopia), Influence Share, lender door.
3. **Kristy's prototype** — `claude.ai/artifact/KXhJcfe6P7DWRacfpaqWRn` — clickable UX for the four-door flow and HQ cockpit. Treat as UX reference, not production design.
4. **Dashboard** — `docs/reloopia-dashboard.html` in this repo — architecture + components + wireframes + build order.
5. **This handoff** — you are here.
6. The live map — `https://map.teamgogo.team`. Click around. Then read `scripts/geocode_v2.py` and `src/App.tsx`.

---

## 10. Who to ping on what

- **Gogo** — product decisions, brand, compliance sign-off, eXp politics.
- **Kristy** — referral form fields (she knows what's needed for compliance), HQ workflow.
- **Natalia** — HQ user, her workflow drives HQ dashboard requirements.
- **Ferny** — current eXp referrals routing.
- **Sam (user)** — code, infra, repo decisions.
- **Muse** — originating product vision; use the one-pager + addendum as ground truth, don't re-ask.

---

End of handoff.
