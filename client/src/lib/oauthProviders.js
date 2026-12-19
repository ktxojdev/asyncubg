export const OAUTH_PROVIDER_LIST = [
  {
    id: 'google',
    name: 'Google',
    icon: 'https://www.google.com/favicon.ico',
    envHint: 'GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET'
  },
  {
    id: 'microsoft',
    name: 'Microsoft',
    icon: 'https://www.microsoft.com/favicon.ico',
    envHint: 'MICROSOFT_CLIENT_ID & MICROSOFT_CLIENT_SECRET'
  },
  {
    id: 'github',
    name: 'GitHub',
    icon: 'https://github.githubassets.com/favicons/favicon-dark.png',
    iconLight: 'https://github.githubassets.com/favicons/favicon.png',
    envHint: 'GITHUB_CLIENT_ID & GITHUB_CLIENT_SECRET'
  },
  {
    id: 'discord',
    name: 'Discord',
    icon: 'https://www.google.com/s2/favicons?sz=64&domain=discord.com',
    envHint: 'DISCORD_CLIENT_ID & DISCORD_CLIENT_SECRET'
  }
];

export const OAUTH_PROVIDER_MAP = Object.fromEntries(OAUTH_PROVIDER_LIST.map(p => [p.id, p]));
