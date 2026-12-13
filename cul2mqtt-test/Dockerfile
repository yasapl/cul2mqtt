FROM ghcr.io/home-assistant/base:latest

LABEL \
    io.hass.version="0.1.0" \
    io.hass.type="app" \
    io.hass.arch="aarch64|amd64|armv7|armhf"

RUN apk add --no-cache git nodejs npm

WORKDIR /app

ARG CUL2MQTT_REF=31e496bf03d0fd106acdeeeeadf0326bf6c7ef58
RUN git init . \
    && git fetch --depth 1 https://github.com/yasapl/cul2mqtt.git "${CUL2MQTT_REF}" \
    && git checkout --detach FETCH_HEAD \
    && npm ci --omit=dev --no-audit --no-fund

COPY run.sh /run.sh

RUN chmod a+x /run.sh

CMD ["/run.sh"]
