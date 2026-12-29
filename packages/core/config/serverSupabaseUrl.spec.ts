import { API_RELAY_URL, serverSupabaseUrl } from './serverSupabaseUrl';

describe('serverSupabaseUrl', () => {
  it.each([
    ['production API', 'https://api.bystrobarista.com', undefined, API_RELAY_URL],
    [
      'production API with a trailing slash',
      'https://api.bystrobarista.com/',
      undefined,
      API_RELAY_URL,
    ],
    ['another host', 'http://localhost:8000', undefined, 'http://localhost:8000'],
    ['an override', 'https://api.bystrobarista.com', 'https://other.test', 'https://other.test'],
    ['an empty override', 'http://localhost:8000', '', 'http://localhost:8000'],
  ])('resolves %s', (_name, publicUrl, override, expected) => {
    expect(serverSupabaseUrl(publicUrl, override)).toBe(expected);
  });
});
