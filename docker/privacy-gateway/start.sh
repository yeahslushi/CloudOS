#!/bin/sh
set -eu

cat >/etc/tor/torrc <<'TORRC'
SocksPort 0.0.0.0:9050
DataDirectory /var/lib/tor
Log notice stdout
TORRC

cat >/etc/privoxy/config <<'PRIVOXY'
listen-address 0.0.0.0:8118
toggle 1
enable-remote-toggle 0
enable-edit-actions 0
forward-socks5t / 127.0.0.1:9050 .
PRIVOXY

tor -f /etc/tor/torrc &
exec privoxy --no-daemon /etc/privoxy/config
