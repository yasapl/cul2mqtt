import {randomUUID} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const STATE = [
    'offline.json',
    'fht-initialized.json',
    'fs20-timers.json',
    'fht8v-positions.json',
    'fht8w-position.json',
    'raw-command.json',
    'communication.json',
];
const BUNDLE_LIMIT = 32 * 1024 * 1024;
const NAME = 'cul2mqtt-migration.json';
const safe = (name) =>
    name && name !== '.' && name !== '..' && !/[\\/]/.test(name) && !name.includes(String.fromCharCode(0));
const record = (obj) => obj !== null && typeof obj === 'object' && !Array.isArray(obj);

async function existing(file) {
    return fs.lstat(file).catch((err) => {
        if (err.code === 'ENOENT') return null;
        throw err;
    });
}

async function readFile(file, limit = BUNDLE_LIMIT) {
    const stat = await existing(file);
    if (!stat?.isFile() || stat.size > limit) throw new Error('Missing, oversized or non-regular migration file');
    return fs.readFile(file);
}

async function collect(root, sub = '') {
    const list = [];
    for (const entry of await fs.readdir(path.join(root, sub), {withFileTypes: true})) {
        if (!safe(entry.name)) throw new Error('Unsupported app configuration filename');
        const rel = sub ? sub + '/' + entry.name : entry.name;
        if (entry.isDirectory()) list.push(...(await collect(root, rel)));
        else if (entry.isFile()) list.push([rel, (await readFile(path.join(root, rel))).toString('base64')]);
        else throw new Error('App configuration contains a symlink or special file');
    }
    return list;
}

function decodeEntries(entries, state) {
    if (!Array.isArray(entries)) throw new Error('Invalid migration file list');
    const seen = new Set();
    return entries.map((entry) => {
        if (!Array.isArray(entry) || entry.length !== 2) throw new Error('Invalid migration file entry');
        const [rel, encoded] = entry;
        if (typeof rel !== 'string' || !rel.split('/').every(safe) || (state && !STATE.includes(rel)) || seen.has(rel))
            throw new Error('Invalid or duplicate migration filename');
        seen.add(rel);
        if (typeof encoded !== 'string') throw new Error('Invalid migration file contents');
        const data = Buffer.from(encoded, 'base64');
        if (data.toString('base64') !== encoded) throw new Error('Invalid migration file encoding');
        if (state) JSON.parse(data.toString('utf8'));
        return {rel, data};
    });
}

async function target(root, rel, mkdir) {
    const parts = rel.split('/');
    const leaf = parts.pop();
    for (const part of parts) {
        root = path.join(root, part);
        const stat = await existing(root);
        if (stat && !stat.isDirectory()) throw new Error('Migration target has a conflicting directory entry');
        if (!stat && mkdir) await fs.mkdir(root, {mode: 0o700});
    }
    return path.join(root, leaf);
}

async function validateTargets(root, files) {
    const names = new Set(files.map(({rel}) => rel));
    for (const {rel, data} of files) {
        const parts = rel.split('/');
        while (parts.length > 1) {
            parts.pop();
            if (names.has(parts.join('/'))) throw new Error('Migration file conflicts with a directory');
        }
        const file = await target(root, rel, false);
        if ((await existing(file)) && !(await readFile(file)).equals(data))
            throw new Error('Migration would overwrite an existing file; use a clean target installation');
    }
}

async function createFile(file, data) {
    const tmp = file + '.' + randomUUID() + '.tmp';
    try {
        await fs.writeFile(tmp, data, {flag: 'wx', mode: 0o600});
        await fs.link(tmp, file);
    } finally {
        await fs.rm(tmp, {force: true});
    }
}

async function writeTargets(root, files) {
    for (const {rel, data} of files) {
        const file = await target(root, rel, true);
        if (!(await existing(file))) await createFile(file, data);
        if (!(await readFile(file)).equals(data)) throw new Error('Migration target verification failed');
    }
}

export async function migrate(mode, {dataDir, configDir, shareDir, configure, readOptions}) {
    const bundlePath = path.join(shareDir, NAME);
    if (mode === 'export') {
        const options = {...(await readOptions())};
        if (!record(options)) throw new Error('Invalid app options');
        delete options.migration_mode;
        const state = [];
        for (const name of STATE) {
            const file = path.join(dataDir, name);
            if (await existing(file)) state.push([name, (await readFile(file)).toString('base64')]);
        }
        const config = await collect(configDir);
        const bundle = JSON.stringify({format: 'cul2mqtt-migration-v1', options, state, config});
        if (Buffer.byteLength(bundle) > BUNDLE_LIMIT) throw new Error('Migration bundle is too large');
        decodeEntries(state, true);
        await createFile(bundlePath, bundle);
        return;
    }
    if (mode !== 'import') throw new Error('Unknown migration mode');
    const bundle = JSON.parse(await readFile(bundlePath));
    if (bundle?.format !== 'cul2mqtt-migration-v1' || !record(bundle.options))
        throw new Error('Invalid migration bundle');
    const options = {...bundle.options, migration_mode: 'off'};
    const state = decodeEntries(bundle.state, true);
    const config = decodeEntries(bundle.config, false);
    await validateTargets(dataDir, state);
    await validateTargets(configDir, config);
    await writeTargets(dataDir, state);
    await writeTargets(configDir, config);
    await configure(options);
}

async function supervisor(endpoint, payload) {
    if (!process.env.SUPERVISOR_TOKEN) throw new Error('Supervisor token unavailable');
    const response = await fetch('http://supervisor/addons/self/' + endpoint, {
        method: payload ? 'POST' : 'GET',
        headers: {authorization: 'Bearer ' + process.env.SUPERVISOR_TOKEN, 'content-type': 'application/json'},
        ...(payload && {body: JSON.stringify(payload)}),
        signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error('Supervisor rejected the migration request');
    const body = await response.json();
    if (body.result !== 'ok') throw new Error('Supervisor rejected the migration request');
    return body.data;
}

async function readOptions() {
    const {options} = await supervisor('info');
    if (!record(options)) throw new Error('Supervisor did not return the app options');
    return options;
}

async function configure(options) {
    await supervisor('options', {options});
}

if (process.argv[1] === '/migrate.mjs') {
    try {
        await migrate(process.argv[2], {
            dataDir: '/data',
            configDir: '/config',
            shareDir: '/share',
            configure,
            readOptions,
        });
        console.log('CUL2MQTT migration ' + process.argv[2] + ' complete. The bridge was not started.');
    } catch (error) {
        console.error(
            'CUL2MQTT migration failed:',
            error.code ?? (error.constructor === Error ? error.message : 'invalid migration data'),
        );
        process.exitCode = 1;
    }
}
