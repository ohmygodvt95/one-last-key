export const config = {
  apiUrl: import.meta.env.VITE_API_URL ?? 'http://localhost:8080',
  oidcAuthority: import.meta.env.VITE_OIDC_AUTHORITY ?? 'http://localhost:8081/realms/my-password',
  oidcClientId: import.meta.env.VITE_OIDC_CLIENT_ID ?? 'vault-web',
};
