#!/bin/bash
# Sets up a twice-daily check of the Workday employers on this Mac.
# Safe to run again, for example after changing your email or code.
set -euo pipefail

HOME_COPY="$HOME/.job-finder"
LABEL="local.job-finder.check"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$HOME/Library/Logs/job-finder.log"

main() {
  cd "$(dirname "$0")/.."
  local address owner repo
  address="$(git remote get-url origin)"
  owner="$(echo "$address" | sed -E 's#(\.git)?/?$##; s#.*[:/]([^/]+)/[^/]+$#\1#')"
  repo="$(echo "$address" | sed -E 's#(\.git)?/?$##; s#.*/##')"

  if ! python3 -c 'import sys; sys.exit(sys.version_info < (3, 9))'; then
    echo "Python 3.9 or newer is needed. Install it from python.org, then run this again."
    exit 1
  fi

  echo "1 of 4  Making a separate copy in $HOME_COPY"
  if [ ! -d "$HOME_COPY/.git" ]; then git clone -q "$address" "$HOME_COPY"; fi
  touch "$HOME_COPY/.mac-check-copy"
  cd "$HOME_COPY"
  git fetch -q origin main && git reset -q --hard origin/main
  if ! grep -q -- --check-code collector/pipeline.py 2>/dev/null || [ ! -f mac/check.sh ]; then
    echo "GitHub still has the older code. Push your latest changes first, then run this again:"
    echo "  git add . && git commit -m 'Update job finder' && git pull --rebase origin main && git push"
    exit 1
  fi
  git config user.name "Job finder"
  git config user.email "job-finder@users.noreply.github.com"
  [ -x .venv/bin/python ] || python3 -m venv .venv
  .venv/bin/python -m pip install -q --disable-pip-version-check -r requirements.txt

  echo "2 of 4  Saving your sign-in in the Mac keychain. Use the same email and code as the site."
  read -r -p "Email: " email
  security add-generic-password -U -a "$USER" -s job-finder-email -w "$email"
  echo "Security code (typed twice, nothing is shown):"
  security add-generic-password -U -a "$USER" -s job-finder-code -w

  echo "3 of 4  Testing that they open your site"
  if ! SITE_EMAIL="$email" SITE_CODE="$(security find-generic-password -s job-finder-code -w)" \
    PREVIOUS_DATA_URL="https://$owner.github.io/$repo/data/jobs.bin" .venv/bin/python -m collector --check-code; then
    echo "Nothing was scheduled. The line that starts with 'Stopped' says why."
    echo "If the email or code doesn't match, compare them with your GitHub secrets, then run this again."
    exit 1
  fi

  echo "4 of 4  Scheduling checks at 08:10 and 18:10"
  mkdir -p "$(dirname "$PLIST")" "$(dirname "$LOG")"
  cat > "$PLIST" <<PLIST_END
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array><string>/bin/bash</string><string>$HOME_COPY/mac/check.sh</string></array>
  <key>StartCalendarInterval</key>
  <array>
    <dict><key>Hour</key><integer>8</integer><key>Minute</key><integer>10</integer></dict>
    <dict><key>Hour</key><integer>18</integer><key>Minute</key><integer>10</integer></dict>
  </array>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
PLIST_END
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$PLIST"

  echo "Running the first check now. It goes slowly on purpose and can take 10 minutes."
  bash "$HOME_COPY/mac/check.sh"
  echo "Done. To see past checks, open $LOG"
}
main "$@"
exit
