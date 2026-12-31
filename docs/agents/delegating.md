# Delegating to subagents

Include this in the prompt of every subagent that edits, commits or merges:

> Run edits, commits, merges and tests as separate commands, so that a denial covers one action. If a command is denied, leave that action undone, finish the work that doesn't depend on it, and report the exact command and the denial text.

When a subagent reports a denial, pass it on to the user and let them decide.
