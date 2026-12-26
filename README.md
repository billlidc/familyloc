# FamilyLoc

A private family location viewer with a Chinese mobile interface, foreground browser sharing, Overland and OwnTracks uploads. Each member controls sharing. One current point per member, no application history. This is a prototype, not an emergency locator.

## Local demo

Use Node.js 22.13+ from the project root. Run npm ci to install the pinned Leaflet browser library and the PostgreSQL test dependency. The deployment serves Leaflet from its own origin. Without npm installation the local demo can try integrity-checked assets from unpkg. Use npm run dev -- --memory for a temporary database.

```sh
npm ci
npm test
npm run dev -- --verify-http
npm run build
npm run dev
```

Open http://127.0.0.1:8787 and select 用虚构数据体验. The SQLite demo uses fictional samples only. The printed demo codes are predictable. Never expose this service to the internet. Use Ctrl+C to stop.

The test suite runs the same API behavior against SQLite and the actual Supabase SQL functions in PGlite. The Supabase network gateway and AMap responses are simulated. The HTTP check starts a temporary loopback server, tests pairing and revocation, then exits. The build verifies the static directory and imports the Vercel entry point. It does not deploy.

Optional DOM regression test with jsdom available locally (verified with 16.7.0) — run `node checks/ui.mjs`. To use an existing installation outside the project, set `JSDOM_MODULE` to the absolute path of its JS entry point. No user location or network access is needed.

## Test Overland from an iPhone on the same trusted network

Stop any running demo first. Run `npm run dev -- --phone-test` on the Mac. Open http://127.0.0.1:8788 on the Mac for a temporary token, local URLs and accepted upload count. The test listener supports 192.168.x.x interfaces and stops the process after 30 minutes.

1. Check the Mac's displayed LAN address on the iPhone in Safari without the /api/family suffix. Allow Local Network access if prompted. A connected page verifies reachability.
2. In Overland Settings, set Server URL to the full displayed URL ending in /api/family. Use the temporary Access Token. Choose Only Latest logging and leave query parameters off. Avoid uploading a preexisting private queue.
3. Only on trusted Wi-Fi, enable tracking, wait for a fix and tap Send Now. HTTP is unencrypted. The test validates the payload, discards coordinates and counts fresh timestamps separately from duplicate or older samples on the Mac. It does not update the demo map, call cloud services or test permanent storage.
4. Turn off tracking, remove the temporary configuration and stop the server. Use HTTPS for regular sharing. If the phone blocks HTTP, use the HTTPS deployment instead of disabling protections.

## Supabase setup

Use a dedicated free project with Data API enabled. Leave automatic table grants disabled. In that project's SQL Editor, run [supabase/setup.sql](supabase/setup.sql) as a single script. It creates a private schema with RLS and two server-only RPCs. No existing application tables need to change. The root schema.sql is for SQLite only.

This release changes how the read function scopes family membership. Reapply the complete setup script before using the new handler, even if the project was initialized with an earlier version. It preserves member rows. To roll back, restore both the earlier functions and their matching API code.

Run locally for each consenting member, using the same family identifier for relatives and distinct identifiers for unrelated families.

```sh
node provision.js home Alex
```

Send the printed personal access code privately to its owner. Run only the generated INSERT statement in SQL Editor. The database stores a digest. Rotate a lost code by deleting the affected row by id and provisioning a fresh member. Never commit generated statements, codes or .env files. FamilyLoc uses its own access codes, not Supabase Auth users.

## Vercel

1. Push the reviewed project to your Git repository. Import it on Vercel using Hobby for personal use, framework Other, project root and the included vercel.json. Static output is public and the function is api/family.js. Use Node 22.x or newer. npm run build checks source files locally and does not deploy.
2. In Production environment variables set SUPABASE_URL to the exact https://PROJECT_REF.supabase.co project URL and SUPABASE_SECRET_KEY to a server-side sb_secret_ key from Supabase API Keys. Never enter the database password or a publishable key here. Keep production secrets out of previews and untrusted builds.
3. No map key is required. The browser loads visible OpenStreetMap tiles, sharing the viewed area and IP with the tile service. Coordinates, accuracy and navigation links work even if tiles fail. The old server-side static map route is optional and unused. Leave AMAP_KEY unset.
4. Before using real data verify the access controls in TEST_PLAN.md with fictional members. Check platform logging and rate limits. Test both networks independently. A working Vercel URL in one region does not establish mainland connectivity.

## Phone setup on HTTPS

Log in with your own access code. Expand 连接 Overland 或 OwnTracks and choose 授权手机并生成设备码. This replaces any current device and clears the previous point. Copy the URL and device token. For Overland set Server URL, Access Token and Only Latest. For OwnTracks use HTTP mode, username family and the device token as password. Do not use the personal login code or Supabase keys on the device.

Allow background location only after consent. Verify a foreground fix first, then test lock screen and offline recovery. Web logout does not stop a paired app. Pause in FamilyLoc to clear the location and revoke the token, then disable tracking on the phone. If offline, retry pause after reconnecting.

[Architecture](ARCHITECTURE.md) · [Requirements](REQUIREMENTS.md) · [Test plan](TEST_PLAN.md) · [Maintenance](AGENTS.md)

## Location and navigation

Select a member to center the map and see their last known WGS84 fix. 查看全部 fits everyone. Green is under 5 minutes, amber is 5 to under 30 minutes and red is at least 30 minutes old. Copy includes UTC time and accuracy. Open navigation sends the selected point to the chosen provider. AMap uses a WGS84 pin, then tap 导航. Confirm the pin in the destination app before relying on directions. A last fix may be stale or inaccurate even when delivery succeeds.

[OpenStreetMap contributors](https://www.openstreetmap.org/copyright) provide map data. Respect the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/). No prefetching, offline packs or service guarantee. Test mainland connectivity separately.
