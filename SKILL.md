---
name: veu
description: Open the Vila do Véu (veil-village) dashboard showing what every coding agent on this machine is doing. Use when the user types /veu or asks what their agents are doing.
---

# Vila do Véu (veil-village)

When the user types `/veu` or asks what their agents are doing:

1. Check Node.js 18+ with `node --version`.
2. Start the dashboard with `bin/cli.js` from the folder that contains this SKILL.md, not from the user's project folder: `node "<this skill folder>/bin/cli.js"`. Run it in the background: it is a server and does not exit on its own.
   - Add `--private` if the user asks for stream/screenshot-safe mode.
   - Add `--chat` only if the user asks to talk to agents from the village. Tell them it sends messages to Claude, uses their plan, and needs Claude Code logged in on this machine. It cannot be combined with `--private`.
   - Add `--demo` only if the user asks to see the made-up squad.
3. Wait for the line with the local URL and give that URL to the user. If it says the port is in use, a village is probably open already: tell the user, and only restart it (`--stop`, then start again) if they want a different mode.
4. When the user asks to close it, run `node "<this skill folder>/bin/cli.js" --stop`.

Do not read or summarize the agents' logs yourself; the dashboard does it.

The server binds to 127.0.0.1 and reads agent logs read-only. Only `--chat` sends anything, and only when the user presses send.
