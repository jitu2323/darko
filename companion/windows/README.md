# DARKO Windows Companion (Phase 8 foundation)

## Scope

This is a local-only Windows companion prototype. It binds to `127.0.0.1:48123`, pairs one browser session with a one-time code printed in the terminal, and supports exactly one action: opening a public HTTPS URL.

Every requested action is shown in the local PowerShell/terminal window. The user must type `YES` locally before the browser opens the URL.

It does not:
- execute shell or PowerShell commands;
- read, write, or upload local files;
- capture screenshots, keystrokes, clipboard, microphone, or camera;
- poll DARKO cloud services or run in the background;
- persist the pairing token or device credentials.

## Requirements

- Windows 10/11
- Python 3.10+ (standard library only; no pip packages)

## Start

1. Open PowerShell in this folder.
2. Run `./run-companion.ps1`.
3. Keep the terminal open. Copy the six-digit pairing code printed at startup.
4. Open DARKO's Windows Companion page and enter the code.
5. When requesting an allowed action, inspect the URL in the terminal and type `YES` to approve it.

The one-time pairing code expires after 10 minutes. Restarting the companion invalidates the previous token and generates a new code.

## Browser requirements

The web page connects to `http://127.0.0.1:48123`. Modern browsers may show a Local Network Access permission prompt. Allow it only for the DARKO site you trust.

The companion accepts requests only from the configured exact dashboard origin. Set `DARKO_DASHBOARD_ORIGIN` before launch if using a different trusted origin:

```powershell
$env:DARKO_DASHBOARD_ORIGIN = "https://your-approved-darko-preview.vercel.app"
./run-companion.ps1
```

Do not use a public wildcard origin. Do not expose the local server beyond loopback.

## Security model

- Loopback-only HTTP listener.
- Exact Origin and Host checks.
- One-time short-lived pairing code.
- Random in-memory bearer token; no disk persistence.
- Constant-time secret comparisons.
- Strict HTTPS URL validation; rejects localhost, private IPs, non-HTTPS schemes, credentials, and non-default ports.
- Explicit local console approval for every action.
- No arbitrary command execution.

This is a limited Phase 8 foundation, not a production remote-control agent. The companion has not yet been tested on the owner's ThinkPad. Cloud pairing, device revocation, signed job delivery, audit synchronization, auto-start, and background operation are not implemented.
