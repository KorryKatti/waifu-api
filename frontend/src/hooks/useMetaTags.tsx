import { Helmet } from 'react-helmet-async';
import { getEnv } from '../utils/env';

interface MetaTagsProps {
  title?: string;
  fullTitle?: string;
  description?: string;
  image?: string;
  imageAlt?: string;
  imageWidth?: number;
  imageHeight?: number;
  url?: string;
  type?: string;
  isNsfw?: boolean;
  noindex?: boolean;
}

const defaultDescription = 'Waifu API is a free, open-source anime image REST API (waifu.im fork). Browse thousands of tagged waifu images and integrate via a simple HTTP API.';

export function MetaTags({
  title,
  fullTitle,
  description,
  image,
  imageAlt,
  imageWidth,
  imageHeight,
  url,
  type = 'website',
  isNsfw = false,
  noindex = false,
}: MetaTagsProps) {
  const appTitle = getEnv('VITE_APP_TITLE') || 'Waifu API';
  const resolvedTitle = fullTitle ?? (title ? `${title} - ${appTitle}` : appTitle);
  const desc = description || defaultDescription;
  const siteOrigin = (getEnv('VITE_SITE_URL') || window.location.origin).replace(/\/+$/, '');
  // Query params and the hash are per-visit state, not a separate page: never
  // let a filtered gallery define its own canonical URL.
  const canonicalUrl = url || `${siteOrigin}${window.location.pathname}`;
  const siteIcon = `${siteOrigin}/android-chrome-512x512.png`;
  const hasImage = !!(image && !isNsfw);
  const ogImage = hasImage ? image : siteIcon;
  const ogImageAlt = hasImage ? (imageAlt || resolvedTitle) : `${appTitle} icon`;
  const twitterCard = hasImage ? 'summary_large_image' : 'summary';

  return (
    <Helmet>
      <title>{resolvedTitle}</title>
      <meta name="description" content={desc} />
      <link rel="canonical" href={canonicalUrl} />

      {/* OpenGraph */}
      <meta property="og:site_name" content={appTitle} />
      <meta property="og:title" content={resolvedTitle} />
      <meta property="og:description" content={desc} />
      <meta property="og:image" content={ogImage} />
      <meta property="og:image:alt" content={ogImageAlt} />
      {imageWidth && <meta property="og:image:width" content={String(imageWidth)} />}
      {imageHeight && <meta property="og:image:height" content={String(imageHeight)} />}
      <meta property="og:type" content={type} />
      <meta property="og:url" content={canonicalUrl} />

      {/* Twitter */}
      <meta name="twitter:card" content={twitterCard} />
      <meta name="twitter:title" content={resolvedTitle} />
      <meta name="twitter:description" content={desc} />
      <meta name="twitter:image" content={ogImage} />
      <meta name="twitter:image:alt" content={ogImageAlt} />

      {noindex && <meta name="robots" content="noindex, nofollow" />}
      {isNsfw && <meta name="rating" content="adult" />}
    </Helmet>
  );
}
