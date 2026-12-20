# DARKO Windows companion

Lightweight Python companion for Windows 10/11. It uses only Python's standard library and is suitable for low-resource PCs such as a ThinkPad T470 with 8 GB RAM.

## Guided setup

1. In DARKO, open **Devices → New pairing code**. The code is single-use and expires after 10 minutes.
2. Download companion/install.ps1 from the repository.
3. Open PowerShell in the downloaded folder and run:

   powershell -ExecutionPolicy Bypass -File .\install.ps1

4. The bootstrapper checks for Python 3.10+. If it is missing, it attempts a per-user Python 3.12 installation through Windows Package Manager (winget).
5. Enter the DARKO server URL and one-time pairing code when prompted. If the Preview has Vercel protection enabled, also paste the bypass secret from the access link; the installer accepts it as a secure prompt and stores it in the local companion config. You may optionally allow one folder and enable startup at sign-in.

If winget is unavailable, install Python 3.10+ from https://www.python.org/downloads/ and rerun the script. Package-manager policy can vary by PC.

## Capabilities

- ping, list_dir, read_file and git_status are enabled by default.
- File access is limited to folders explicitly allowed by the owner.
- write_file is disabled by default. Enabling it locally is not enough: DARKO must also release the task after the owner approves it.
- Overwritten files receive a .darko.bak backup.
- The companion polls the cloud queue. Cloud tasks can wait while the PC is offline; Windows-only tasks require the PC and companion to be running.

## Security limits

The companion has no arbitrary shell-command operation. It rejects paths outside allowed roots, symlink escapes, and common secret paths/files (.env, .ssh, .git, key files). Its device token is stored under %APPDATA%\DARKO; revoke the device in DARKO before deleting the local folder.

The Vercel bypass secret is a sensitive access credential. Do not share it. It only bypasses Vercel's outer Preview gate; DARKO's device bearer token still authenticates each companion API request. If the bypass expires or is revoked, the companion cannot reach the protected Preview until a replacement is configured.

This is still a limited file/Git companion—not a full desktop automation agent. It does not yet control the mouse/keyboard, launch and operate arbitrary apps, provide a wake word, or support background voice calls.

## Tests

From this directory, run:

    python -m unittest test_companion.py
