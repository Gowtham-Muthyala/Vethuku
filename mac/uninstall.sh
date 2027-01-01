#!/bin/bash
# Stops the Mac check and removes its copy, log and saved sign-in. The website is not affected.
set -uo pipefail
LABEL="local.job-finder.check"
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null
rm -f "$HOME/Library/LaunchAgents/$LABEL.plist" "$HOME/Library/Logs/job-finder.log"
security delete-generic-password -s job-finder-email >/dev/null 2>&1
security delete-generic-password -s job-finder-code >/dev/null 2>&1
if [ -f "$HOME/.job-finder/.mac-check-copy" ]; then rm -rf "$HOME/.job-finder"; fi
echo "Removed."
