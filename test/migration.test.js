import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {migrate} from '../cul2mqtt/migrate.mjs';

test('migration copies configuration and app state, and refuses conflicting files', async (t) => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cul2mqtt-migration-'));
    t.after(() => fs.rm(root, {recursive: true, force: true}));
    const shareDir = path.join(root, 'share');
    const configDir = path.join(root, 'old-config');
    const dataDir = path.join(root, 'old-data');
    const newConfig = path.join(root, 'new-config');
    const newData = path.join(root, 'new-data');
    await Promise.all([shareDir, configDir, dataDir, newConfig, newData].map((dir) => fs.mkdir(dir)));
    await fs.writeFile(path.join(dataDir, 'fht-initialized.json'), '["423C"]');
    await fs.mkdir(path.join(configDir, 'nested'));
    await fs.writeFile(path.join(configDir, 'nested', 'map.json'), '{}');
    const source = {
        shareDir,
        configDir,
        dataDir,
        readOptions: () => ({instance_name: 'cul', mqtt_password: '!secret broker_password', migration_mode: 'export'}),
    };
    await migrate('export', source);
    await assert.rejects(migrate('export', source), {code: 'EEXIST'});
    const configured = [];
    const target = {shareDir, configDir: newConfig, dataDir: newData, configure: (opts) => configured.push(opts)};
    const initialized = path.join(newData, 'fht-initialized.json');
    await fs.writeFile(initialized, '[]');
    await assert.rejects(migrate('import', target), /overwrite/);
    assert.deepEqual(configured, []);
    assert.deepEqual(await fs.readdir(newConfig), []);
    await fs.unlink(initialized);
    await migrate('import', target);
    assert.deepEqual(configured, [
        {instance_name: 'cul', mqtt_password: '!secret broker_password', migration_mode: 'off'},
    ]);
    assert.equal(await fs.readFile(initialized, 'utf8'), '["423C"]');
    assert.equal(await fs.readFile(path.join(newConfig, 'nested', 'map.json'), 'utf8'), '{}');
    const bundlePath = path.join(shareDir, 'cul2mqtt-migration.json');
    const bundle = JSON.parse(await fs.readFile(bundlePath));
    bundle.config.push(['../escaped', '']);
    await fs.writeFile(bundlePath, JSON.stringify(bundle));
    await assert.rejects(migrate('import', target), /filename/);
});
