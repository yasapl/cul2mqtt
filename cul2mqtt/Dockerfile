FROM ghcr.io/home-assistant/base:latest

# Pin the runtime commit for this app release. Update the pin and version label together.
ARG CUL2MQTT_REF=9d805e0078c3129449c7e5bb5a42962452889f77

LABEL \
    io.hass.version="0.2.38" \
    io.hass.type="app" \
    io.hass.arch="aarch64|amd64|armv7|armhf"

RUN apk add --no-cache git nodejs npm

WORKDIR /app

RUN git clone https://github.com/yasapl/cul2mqtt.git . \
    && git fetch --depth 1 origin "${CUL2MQTT_REF}" \
    && git checkout --detach FETCH_HEAD \
    && npm ci --omit=dev --no-audit --no-fund

COPY run.sh /run.sh
COPY migrate.mjs /migrate.mjs

RUN chmod a+x /run.sh

CMD ["/run.sh"]
