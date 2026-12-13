/** Parse the optional allowlist used by the separately installed test app. */
export function testDeviceFilter(value) {
    if (value === undefined) {
        return () => true;
    }
    const devices = new Set(
        value
            .split(',')
            .map((item) => item.trim().toLowerCase())
            .filter(Boolean),
    );
    for (const device of devices) {
        if (!/^[a-z0-9_-]+\/[a-z0-9:_-]+$/.test(device)) {
            throw new Error('Test devices must use protocol/address, separated by commas');
        }
    }
    return (protocol, address) => address !== undefined && devices.has(`${protocol}/${address}`.toLowerCase());
}
