# DARKO Windows companion

Lightweight (Python 3.9+, standard library only). Safe to run on a ThinkPad T470 with 8 GB RAM.

## Setup
1. Install Python from python.org (tick "Add to PATH").
2. Copy `darko_companion.py` to your PC.
3. In DARKO open **Devices → New pairing code** (single use, 10 minutes).
4. Register: `python darko_companion.py register --server https://YOUR-DARKO-URL --code XXXX-XXXX-XXXX --name "ThinkPad"`
5. Allow only the folders you want DARKO to see: `python darko_companion.py allow-root C:\Users\you\projects`
6. Start it: `python darko_companion.py run`

## What it can do
`ping`, `list_dir`, `read_file`, `git_status` (read-only) are enabled by default. `write_file` is **off** until you run `python darko_companion.py enable-op write_file`, and even then DARKO only sends it after you approved it in the Approval center. It keeps a `.darko.bak` backup of any file it overwrites.

## What it can never do
Run arbitrary commands, touch folders you did not allow, follow symlinks out of them, or read/write `.env`, key files, `.ssh` or `.git`. Config and token live in `%APPDATA%\DARKO`. Logs list task names only, never file contents. If the PC is offline, tasks wait on the server and run when it reconnects. To disconnect a PC, press **Revoke** on the Devices page.

## Tests
`python -m unittest test_companion.py`