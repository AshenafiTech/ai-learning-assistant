import { describe, it, expect } from 'vitest';
import { api } from './helpers.js';

describe('cors', () => {
    it('lets browsers cache the preflight, so API calls are not doubled', async () => {
        const res = await api.options('/api/review/stats')
            .set('Origin', 'http://localhost:5173')
            .set('Access-Control-Request-Method', 'GET')
            .set('Access-Control-Request-Headers', 'authorization,x-timezone');
        expect(res.status).toBe(204);
        expect(res.headers['access-control-allow-headers']).toMatch(/Authorization/);
        expect(res.headers['access-control-max-age']).toBe('86400');
    });
});
