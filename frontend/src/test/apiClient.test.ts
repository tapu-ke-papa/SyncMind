import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient, registerUnauthorizedHandler } from '../services/apiClient';
import { tokenStorage } from '../services/tokenStorage';
import { ApiError } from '../utils/errorParser';

describe('apiClient', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    registerUnauthorizedHandler(null);
  });

  it('attaches Bearer token and parses JSON response', async () => {
    tokenStorage.setToken('jwt-test-token');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ id: 1, username: 'dev_01' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const result = await apiClient.get<{ id: number; username: string }>('/auth/me');
    expect(result).toEqual({ id: 1, username: 'dev_01' });

    const [, init] = fetchSpy.mock.calls[0];
    const headers = init?.headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer jwt-test-token');
  });

  it('handles 204 No Content without parsing JSON', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 204 }),
    );

    const res = await apiClient.delete('/projects/1');
    expect(res).toBeUndefined();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('parses FastAPI 422 validation errors and string detail errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          detail: [{ loc: ['body', 'email'], msg: 'value is not a valid email address', type: 'value_error' }],
        }),
        { status: 422, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await expect(apiClient.post('/auth/register', {})).rejects.toMatchObject({
      name: 'ApiError',
      status: 422,
      fieldErrors: { email: 'value is not a valid email address' },
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: 'Email is already registered.' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(apiClient.post('/auth/register', {})).rejects.toMatchObject({
      status: 409,
      message: 'Email is already registered.',
    });
  });

  it('invokes unauthorized handler once on 401 without retrying', async () => {
    tokenStorage.setToken('expired-token');
    const onUnauthorized = vi.fn();
    registerUnauthorizedHandler(onUnauthorized);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ detail: 'Could not validate credentials.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(apiClient.post('/projects/', { team_id: 1, name: 'Test' })).rejects.toBeInstanceOf(
      ApiError,
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });
});
