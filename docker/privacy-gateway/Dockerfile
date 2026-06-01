FROM debian:bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update \
  && apt-get install -y --no-install-recommends tor privoxy ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

COPY start.sh /usr/local/bin/start-privacy-gateway
RUN chmod +x /usr/local/bin/start-privacy-gateway

EXPOSE 8118 9050

CMD ["start-privacy-gateway"]
