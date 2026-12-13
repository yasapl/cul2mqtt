# CUL2MQTT Upstream Test

This app is a separate installation from CUL2MQTT. It starts manually, has its own app data and
configuration directory, and uses the MQTT topic prefix `cul_upstream_test`. New entities use
separate discovery identifiers.

Set `test_devices` to a comma-separated list of the RF devices you want to discover. For example,
`fht/4d3f,fs20/6c4800`. Use the hexadecimal RF address for FHT80b devices. An empty list skips all
unsolicited radio messages for discovery. Explicit FS20, FHT8V, or FHT8W configuration is separate.
Leave those settings at their defaults during FHT80b testing.

Keep the production app installed. Before starting the test app on the same CUL, stop the production
app. Production radio functions are unavailable during that test. Use the existing CUL central
code if sharing the stick. Stop the test app before restarting production.
