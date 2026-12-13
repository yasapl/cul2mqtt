import {test} from 'node:test';
import assert from 'node:assert/strict';
import {testDeviceFilter} from '../lib/device-filter.js';

test('test discovery requires an explicit protocol and address, leaving normal discovery unchanged', () => {
    assert.equal(testDeviceFilter(undefined)('FHT', '1234'), true);
    assert.equal(testDeviceFilter('')('FHT', '1234'), false);
    const includes = testDeviceFilter(' fht/4D3F, fs20/6c4800 ');
    assert.equal(includes('FHT', '4d3f'), true);
    assert.equal(includes('FHT', '1234'), false);
    assert.equal(includes('FS20', '6C4800'), true);
    assert.equal(includes('MAX', '6C4800'), false);
    assert.throws(() => testDeviceFilter('4d3f'), /protocol\/address/);
});
