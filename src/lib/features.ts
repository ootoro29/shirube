export interface ShirubeFeatureConfig {
  /** Self-hosted login & storage quota mock switch (default: false) */
  cloudFeaturesEnabled: boolean;
  /** Ads & ad-removal billing switch (default: false) */
  adsEnabled: boolean;
  /** Independent ootoro29 creator support link switch (default: true when supportUrl is set or flag=true) */
  supportEnabled: boolean;
  adsenseClient: string;
  adsenseSlot: string;
  supportUrl: string;
  adFreeCheckoutUrl: string;
  repoUrl: string;
  /** Google Cloud OAuth 2.0 Client ID for client-side Google Drive integration */
  googleClientId: string;
}

const ENV_CLOUD_ENABLED =
  process.env.NEXT_PUBLIC_SHIRUBE_CLOUD_FEATURES === 'true';
const ENV_ADS_ENABLED =
  process.env.NEXT_PUBLIC_SHIRUBE_ADS_ENABLED === 'true';
const ENV_SUPPORT_URL =
  process.env.NEXT_PUBLIC_SHIRUBE_SUPPORT_URL ?? 'https://ofuse.me/ootoro29';
const ENV_SUPPORT_ENABLED =
  process.env.NEXT_PUBLIC_SHIRUBE_SUPPORT_ENABLED !== 'false' &&
  ENV_SUPPORT_URL.length > 0;

export function getDefaultFeatureConfig(): ShirubeFeatureConfig {
  return {
    cloudFeaturesEnabled: ENV_CLOUD_ENABLED,
    adsEnabled: ENV_ADS_ENABLED,
    supportEnabled: ENV_SUPPORT_ENABLED,
    adsenseClient: process.env.NEXT_PUBLIC_SHIRUBE_ADSENSE_CLIENT ?? '',
    adsenseSlot: process.env.NEXT_PUBLIC_SHIRUBE_ADSENSE_SLOT ?? '',
    supportUrl: ENV_SUPPORT_URL,
    adFreeCheckoutUrl: process.env.NEXT_PUBLIC_SHIRUBE_ADFREE_URL ?? '',
    repoUrl:
      process.env.NEXT_PUBLIC_SHIRUBE_REPO_URL ??
      'https://github.com/ootoro29/shirube',
    googleClientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? '',
  };
}

export function getFeatureConfig(): ShirubeFeatureConfig {
  const base = getDefaultFeatureConfig();
  let cloudFeaturesEnabled = base.cloudFeaturesEnabled;
  let adsEnabled = base.adsEnabled;
  let supportEnabled = base.supportEnabled;

  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const cloudOverride = params.get('cloud');
    if (cloudOverride === '1' || cloudOverride === 'true') cloudFeaturesEnabled = true;
    else if (cloudOverride === '0' || cloudOverride === 'false') cloudFeaturesEnabled = false;

    const adsOverride = params.get('ads');
    if (adsOverride === '1' || adsOverride === 'true') adsEnabled = true;
    else if (adsOverride === '0' || adsOverride === 'false') adsEnabled = false;

    const supportOverride = params.get('support');
    if (supportOverride === '1' || supportOverride === 'true') supportEnabled = true;
    else if (supportOverride === '0' || supportOverride === 'false') supportEnabled = false;
  }

  return {
    ...base,
    cloudFeaturesEnabled,
    adsEnabled,
    supportEnabled,
  };
}
