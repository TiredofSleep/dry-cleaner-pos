#!/bin/bash
set -u
umask 077
D=/opt/dcpos; F=$D/dcpos.env; SVC=dcpos-hub; LIVE=http://127.0.0.1:8790/v2/health/live
[ "$(id -u)" = 0 ] || { echo "Run this from the server's own console (as root)."; exit 1; }
[ -f "$F" ] || { echo "The settings file $F is not there. Nothing was changed."; exit 1; }
NAMES=(DCPOS_SMTP_PASS DCPOS_V2_TWILIO_TOKEN DCPOS_CARDPOINTE_PASS DCPOS_CPTERM_AUTHKEY DCPOS_QBO_CLIENT_SECRET DCPOS_SMTP_BCC DCPOS_CPTERM_HSN DCPOS_CARDPOINTE_USER)
SAYS=("The mailbox password (statements, receipts, alarms)" "The Twilio auth token (texts)" "The CardPointe password (cards on file, pay links)" "The card reader's key" "The QuickBooks app secret" "The e-mail address the hub's alarms go to" "The card reader's serial number" "The CardPointe user name")
val() { local x; x="$(grep -m1 "^$1=." "$F")"; x="${x#*=}"; case "$x" in \'*\'|\"*\") x="${x:1:${#x}-2}";; esac; printf '%s' "$x"; }   # as it is written in the file, without its outer quotes
called() { local n; n="$("$D/node/bin/node" -p "((require('$D/app/core/shop.js').STORES.find(function (s) { return s.id === $1; })) || {}).name || ''" 2>/dev/null)"; printf '%s' "store $1${n:+ ($n)}"; }
# a store with a line of its own is on the list too, and then the plain line is said to be store 1's
if grep -qE '^DCPOS_(CARDPOINTE|CPTERM)_[A-Z]+_[0-9]+=.' "$F"; then
  for B in DCPOS_CARDPOINTE_USER DCPOS_CARDPOINTE_PASS DCPOS_CPTERM_AUTHKEY DCPOS_CPTERM_HSN; do
    for i in "${!NAMES[@]}"; do [ "${NAMES[$i]}" = "$B" ] && { W0="${SAYS[$i]}"; SAYS[$i]="$W0, $(called 1)"; }; done
    for K in $(grep -oE "^${B}_[0-9]+=." "$F" | sed 's/=.*//' | sort -u); do NAMES+=("$K"); SAYS+=("$W0, $(called "${K##*_}")"); done
  done
fi
shown() { case "$1" in DCPOS_SMTP_BCC|DCPOS_CPTERM_HSN*|DCPOS_CARDPOINTE_USER*) return 0;; esac; return 1; }   # no secret: it shows as it is typed
well() { for _ in $(seq 1 60); do curl -fsS -m 2 "$LIVE" 2>/dev/null | grep -q '"ok":true' && return 0; sleep 1; done; return 1; }

echo; echo "Which one do you want to change?"; echo
for i in "${!NAMES[@]}"; do
  if grep -q "^${NAMES[$i]}=." "$F"; then H="there is one now"; [[ "${NAMES[$i]}" == *HSN* ]] && H="now $(val "${NAMES[$i]}")"; else H="none yet"; fi
  echo "  $((i + 1)). ${SAYS[$i]} - $H"
done
echo; read -r -p "Number (or Enter to stop): " N
case "$N" in [1-9]|[1-9][0-9]) ;; *) echo "Nothing was changed."; exit 0;; esac
[ "$N" -le "${#NAMES[@]}" ] || { echo "There is no number $N. Nothing was changed."; exit 1; }
K=${NAMES[$((N - 1))]}; W=${SAYS[$((N - 1))]}
if shown "$K"; then read -r -p "The new one (this shows as you type): " V; else read -r -s -p "Paste the new one, then Enter (nothing shows): " V; echo; fi
V=${V%$'\r'}; V="${V#"${V%%[![:space:]]*}"}"; V="${V%"${V##*[![:space:]]}"}"
[ -n "$V" ] || { echo "Nothing was typed. Nothing was changed."; exit 1; }
case "$V" in *[[:cntrl:]]*) echo "That has a character a password cannot have. Nothing was changed."; exit 1;; esac
if [ "$K" = DCPOS_SMTP_BCC ]; then case "$V" in *" "*|*@*@*) V=;; ?*@?*.?*) ;; *) V=;; esac; [ -n "$V" ] || { echo "That is not an e-mail address. Nothing was changed."; exit 1; }; fi
case "$K" in DCPOS_CPTERM_HSN*) [[ "$V" =~ ^[A-Za-z0-9-]{6,40}$ ]] || { echo "A serial number is letters and numbers only, as on the label on the reader's back. Nothing was changed."; exit 1; };; DCPOS_CARDPOINTE_USER*) case "$V" in *" "*) echo "A user name has no spaces. Nothing was changed."; exit 1;; esac;; esac
if shown "$K"; then echo "$W: $V"; else echo "$W: ${#V} characters."; fi
# another store's line with the same old value changes with it: the same reader, or a password of the same card account
KIND="$(sed -E 's/_[0-9]+$//' <<< "$K")"; OLD="$(val "$K")"; ALSO=""
acct() { local n="${1#"$KIND"}" a; for a in SITE MID; do a="DCPOS_CARDPOINTE_$a"; printf '%s|' "$(x="$(val "$a$n")"; printf '%s' "${x:-$(val "$a")}")"; done; }
if [ -n "$OLD" ]; then for O in $(grep -oE "^$KIND(_[0-9]+)?=." "$F" | sed 's/=.*//' | sort -u); do
  [ "$O" != "$K" ] && [ "$(val "$O")" = "$OLD" ] || continue
  case "$KIND" in DCPOS_CARDPOINTE_*) [ "$(acct "$O")" = "$(acct "$K")" ] || continue;; esac
  ALSO="$ALSO $O"; N="${O#"$KIND"}"; echo "The same one is used by $(called "$(n="${N#_}"; echo "${n:-1}")"), so it changes there too."
done; fi
unset OLD
read -r -p "Change it now? The hub is away for about 15 seconds. (y or n): " Y
case "$Y" in y|Y|yes|YES) ;; *) echo "Nothing was changed."; exit 0;; esac

if [[ "$V" == *"'"* ]]; then Q=${V//\\/\\\\}; Q=${Q//\"/\\\"}; Q=${Q//\$/\\\$}; Q=${Q//\`/\\\`}; LINE="$K=\"$Q\""; else LINE="$K='$V'"; fi
unset V Q
cp -p "$F" "$F.before-change" || { echo "Could not keep the old file. Nothing was changed."; exit 1; }
DONE=
{ while IFS= read -r L || [ -n "$L" ]; do if [[ "$L" == "$K="* ]]; then [ -n "$DONE" ] || printf '%s\n' "$LINE"; DONE=1; elif [[ "$L" == *=* && " $ALSO " == *" ${L%%=*} "* ]]; then printf '%s\n' "${L%%=*}=${LINE#*=}"; else printf '%s\n' "$L"; fi; done < "$F.before-change"; [ -n "$DONE" ] || printf '%s\n' "$LINE"; } > "$F.new"
unset LINE
if [ "$(grep -vc "^$K=" "$F.new")" != "$(grep -vc "^$K=" "$F.before-change")" ] || [ "$(grep -c "^$K=" "$F.new")" != 1 ]; then rm -f "$F.new"; echo "The new file did not come out right. Nothing was changed."; exit 1; fi
chown --reference="$F.before-change" "$F.new" && chmod --reference="$F.before-change" "$F.new" && mv "$F.new" "$F" || { rm -f "$F.new"; echo "Could not write the file. Nothing was changed."; exit 1; }
echo "Restarting the hub..."; systemctl restart "$SVC"
if well; then
  echo; echo "Done. The hub is well, with the new one."
  case "$K" in DCPOS_SMTP_*) echo "Now look: Admin, Integrations, Check the mail server.";; *TWILIO*) echo "Now look: text yourself from Messages.";; *QBO*) echo "Now look: Admin, Integrations, Check QuickBooks.";; DCPOS_CARDPOINTE_*) echo "Now look: open a customer who has a card on file, Cards on file, Test. The bank checks it for 0.00."; echo "A sale on the card reader does not check this one: the reader has a key of its own.";; *) echo "Now look: run one small sale on a card.";; esac
  echo "If it is wrong, run this again and give it the right one."
else
  mv "$F.before-change" "$F"; systemctl restart "$SVC"
  if well; then echo; echo "The hub did not come back with that one, so the old one is in place again and the hub is well. Nothing is lost."; else echo; echo "The hub does not come back. The old file is in place. The tablets keep working. Call a person who knows servers."; fi
  exit 1
fi
