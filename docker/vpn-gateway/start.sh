#!/usr/bin/env bash
set -euo pipefail

SOCKS_PORT="${SOCKS_PORT:-1080}"
HTTP_PROXY_PORT="${HTTP_PROXY_PORT:-8888}"
VPN_PROVIDER="${VPN_PROVIDER:-wireguard}"
WG_CONF_DIR="${WG_CONF_DIR:-/config/wireguard}"
OPENVPN_CONFIG="${OPENVPN_CONFIG:-/config/openvpn/client.ovpn}"

mkdir -p /run /var/log /etc/tinyproxy /etc/sockd

write_proxy_configs() {
local external_interface="${SOCKS_EXTERNAL_INTERFACE:-}"
if [ -z "${external_interface}" ]; then
  external_interface="$(ip route show default 2>/dev/null | awk '{print $5; exit}')"
fi
external_interface="${external_interface:-eth0}"

cat >/etc/sockd/sockd.conf <<EOF
logoutput: stderr
internal: 0.0.0.0 port = ${SOCKS_PORT}
external: ${external_interface}
socksmethod: none
clientmethod: none
user.privileged: root
user.unprivileged: nobody
client pass {
  from: 0.0.0.0/0 to: 0.0.0.0/0
  log: error
}
socks pass {
  from: 0.0.0.0/0 to: 0.0.0.0/0
  protocol: tcp udp
  log: error
}
EOF

cat >/etc/tinyproxy/tinyproxy.conf <<EOF
User nobody
Group nobody
Port ${HTTP_PROXY_PORT}
Listen 0.0.0.0
Timeout 600
Allow 0.0.0.0/0
ConnectPort 443
ConnectPort 563
LogLevel Warning
EOF
}

start_wireguard() {
  local conf
  conf="$(find "${WG_CONF_DIR}" -maxdepth 1 -name '*.conf' 2>/dev/null | head -1 || true)"
  if [ -z "${conf}" ]; then
    echo "[vpn-gateway] No WireGuard config found in ${WG_CONF_DIR}; starting proxies without tunnel."
    return 0
  fi
  echo "[vpn-gateway] Starting WireGuard using ${conf}"
  wg-quick up "${conf}"
}

start_openvpn() {
  if [ ! -f "${OPENVPN_CONFIG}" ]; then
    echo "[vpn-gateway] No OpenVPN config at ${OPENVPN_CONFIG}; starting proxies without tunnel."
    return 0
  fi
  echo "[vpn-gateway] Starting OpenVPN using ${OPENVPN_CONFIG}"
  openvpn --config "${OPENVPN_CONFIG}" --daemon --writepid /run/openvpn.pid
}

case "${VPN_PROVIDER}" in
  wireguard) start_wireguard ;;
  openvpn) start_openvpn ;;
  none) echo "[vpn-gateway] VPN disabled; proxying through container network." ;;
  *) echo "[vpn-gateway] Unknown VPN_PROVIDER=${VPN_PROVIDER}; use wireguard, openvpn, or none."; exit 1 ;;
esac

write_proxy_configs

tinyproxy -d -c /etc/tinyproxy/tinyproxy.conf &
sockd -f /etc/sockd/sockd.conf &

echo "[vpn-gateway] SOCKS5 listening on :${SOCKS_PORT}"
echo "[vpn-gateway] HTTP proxy listening on :${HTTP_PROXY_PORT}"
wait -n
