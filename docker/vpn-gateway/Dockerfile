FROM alpine:3.20

RUN apk add --no-cache \
    bash \
    curl \
    iproute2 \
    iptables \
    openvpn \
    tinyproxy \
    wireguard-tools \
    dante-server

COPY start.sh /usr/local/bin/start-vpn-gateway
RUN chmod +x /usr/local/bin/start-vpn-gateway

EXPOSE 1080 8888
ENTRYPOINT ["/usr/local/bin/start-vpn-gateway"]
