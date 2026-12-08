import { Helmet } from 'react-helmet-async';
import { eventConfig } from '../config/eventConfig';
import { buildAbsoluteUrl, truncateDescription, type OgType } from '../utils/seo';

export interface SEOProps {
  title: string;
  description: string;
  path: string;
  image?: string;
  type?: OgType;
  noindex?: boolean;
  jsonLd?: Record<string, unknown> | null;
}

function getRuntimeOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return '';
}

export function SEO({
  title,
  description,
  path,
  image,
  type = 'website',
  noindex = false,
  jsonLd = null,
}: SEOProps) {
  const { seo } = eventConfig;
  const origin = getRuntimeOrigin();
  const canonicalUrl = buildAbsoluteUrl(origin, path);
  const ogImageUrl = buildAbsoluteUrl(origin, image || seo.defaultOgImagePath);
  const cleanDescription = truncateDescription(description, 160);
  const robotsContent = noindex ? 'noindex, nofollow' : 'index, follow';

  return (
    <Helmet htmlAttributes={{ lang: seo.lang }}>
      <title>{title}</title>
      <meta name="description" content={cleanDescription} />
      <meta name="robots" content={robotsContent} />
      <meta name="theme-color" content={seo.themeColor} />
      <link rel="canonical" href={canonicalUrl} />

      <meta property="og:title" content={title} />
      <meta property="og:description" content={cleanDescription} />
      <meta property="og:type" content={type} />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:site_name" content={seo.siteName} />
      <meta property="og:image" content={ogImageUrl} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />

      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={cleanDescription} />
      <meta name="twitter:image" content={ogImageUrl} />

      {jsonLd && (
        <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
      )}
    </Helmet>
  );
}
