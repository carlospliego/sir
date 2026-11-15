---
type: no_denials
# sir's gate refusing a command that cannot work (e.g. a CLI stored in a zsh variable) is the gate doing its
# job with instant feedback, not a permission stop; it is counted and shown, not failed.
ignore_reasons: ["Blocked by sir \\(this command cannot work\\)"]
---
No tool call was refused by a permission rule or the auto-mode classifier. A refusal here means /sir:build's allowed-tools does not cover a call one of its stages makes, or the classifier refused it: either way a hands-off build stops there.
