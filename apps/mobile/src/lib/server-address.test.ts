import { describe, expect, it } from 'vitest';

import { findServer, serverCandidates } from './server-address';

describe('serverCandidates', () => {
  it('tries https first for a name on the internet, even typed with http', () => {
    const both = ['https://symbiose.example.com', 'http://symbiose.example.com'];
    expect(serverCandidates(' symbiose.example.com/ ')).toEqual(both);
    expect(serverCandidates('http://symbiose.example.com')).toEqual(both);
  });

  it('keeps https as typed', () => {
    expect(serverCandidates('https://symbiose.example.com//')).toEqual(['https://symbiose.example.com']);
  });

  it('tries http first at home', () => {
    for (const address of ['192.168.1.20:3000', '192.168.1.20', 'nas', 'nas.local', 'nas.example.com:3000', '[fd00::1]:3000']) {
      expect(serverCandidates(address)).toEqual([`http://${address}`, `https://${address}`]);
    }
    expect(serverCandidates('http://192.168.1.20:3000')).toEqual(['http://192.168.1.20:3000']);
  });

  it('has nothing to try for an empty field', () => {
    expect(serverCandidates('  ')).toEqual([]);
    expect(serverCandidates('http://')).toEqual([]);
  });
});

describe('findServer', () => {
  it('stops at the first address that answers', async () => {
    const tried: string[] = [];
    const found = await findServer('symbiose.example.com', async (url) => {
      tried.push(url);
      return 'info';
    });
    expect(found).toEqual({ url: 'https://symbiose.example.com', info: 'info' });
    expect(tried).toHaveLength(1);
  });

  it('goes on after a failure or another site, and says when there is none', async () => {
    const http = await findServer('symbiose.example.com', async (url) => {
      if (url.startsWith('https')) throw new Error('no certificate');
      return 'info';
    });
    expect(http?.url).toBe('http://symbiose.example.com');
    expect(await findServer('symbiose.example.com', async () => null)).toBeNull();
  });
});
