import { describe, expect, it } from 'vitest';
import { rolesFromAccessToken } from './roles';

const token = (payload: unknown) =>
  `h.${btoa(JSON.stringify(payload)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')}.s`;

describe('rolesFromAccessToken', () => {
  it('lit les rôles connus de realm_access.roles', () => {
    expect(
      rolesFromAccessToken(token({ realm_access: { roles: ['offline_access', 'seller', 'buyer'] } })),
    ).toEqual(['buyer', 'seller']);
  });

  it.each([
    ['sans realm_access', token({})],
    ['roles non tabulaire', token({ realm_access: { roles: 'seller' } })],
    ['charge utile nulle', token(null)],
    ['jeton illisible', 'pas-un-jeton'],
  ])('ne donne aucun rôle : %s', (_label, value) => {
    expect(rolesFromAccessToken(value)).toEqual([]);
  });

  it('ignore les rôles placés ailleurs que dans realm_access', () => {
    expect(rolesFromAccessToken(token({ roles: ['admin'] }))).toEqual([]);
  });
});
