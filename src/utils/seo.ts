import {
  eventConfig,
  getSpeakerOgImagePath,
  isSpeakerBioApproved,
  isSpeakerPhotoApproved,
  type SpeakerProfile,
} from '../config/eventConfig.ts';

export type OgType = 'website' | 'article' | 'profile';

export interface ResolvedSeoMetadata {
  title: string;
  description: string;
  path: string;
  canonicalUrl: string;
  image: string;
  type: OgType;
  noindex: boolean;
  jsonLd?: Record<string, unknown> | null;
}

const TICKET_ID_REGEX = /^BTC-2026-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/;

export function normalizeOrigin(rawOrigin: string): string {
  return rawOrigin.replace(/\/+$/, '');
}

export function normalizePathname(rawPathname: string): string {
  const withoutQuery = rawPathname.split(/[?#]/)[0] || '/';
  if (withoutQuery === '/') return '/';
  return withoutQuery.replace(/\/+$/, '') || '/';
}

export function buildAbsoluteUrl(origin: string, pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const cleanOrigin = normalizeOrigin(origin);
  const cleanPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  if (!cleanOrigin) return cleanPath;
  return `${cleanOrigin}${cleanPath}`;
}

export function truncateDescription(text: string, maxLength = 160): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) return normalized;
  const sliced = normalized.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace > 90 ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.trimEnd()}…`;
}

export function buildEventJsonLd(
  origin: string,
  options: {
    datesConfirmed: boolean;
    dateLabel?: string;
    timeLabel?: string;
  }
): Record<string, unknown> {
  const { brand, seo, registration } = eventConfig;
  const homeUrl = buildAbsoluteUrl(origin, '/');
  const imageUrl = buildAbsoluteUrl(origin, seo.defaultOgImagePath);

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: `${brand.eventName} — ${brand.host}`,
    description: seo.routes.home.description,
    startDate: seo.startDateIso,
    eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
    eventStatus: 'https://schema.org/EventScheduled',
    isAccessibleForFree: true,
    inLanguage: seo.lang,
    url: homeUrl,
    image: [imageUrl],
    location: {
      '@type': 'VirtualLocation',
      url: homeUrl,
    },
    organizer: {
      '@type': 'Organization',
      name: brand.host,
      email: brand.contactEmail,
      url: homeUrl,
    },
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
      availability: 'https://schema.org/InStock',
      url: buildAbsoluteUrl(origin, '/#register'),
    },
  };

  // Strict rule: omit endDate & session schedule until datesConfirmed === true in Firestore settings/public
  if (options.datesConfirmed) {
    schema.endDate = seo.endDateIso;
    schema.subEvent = registration.calendarSessions.map((session) => ({
      '@type': 'Event',
      name: session.title,
      description: session.description,
      startDate: session.startIso,
      endDate: session.endIso,
      eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
      isAccessibleForFree: true,
    }));
  }

  return schema;
}

export function buildSpeakerPersonJsonLd(
  speaker: SpeakerProfile,
  origin: string
): Record<string, unknown> | null {
  // Strict rule: only emit Person schema once speaker bio is approved
  if (!isSpeakerBioApproved(speaker)) {
    return null;
  }

  const profileUrl = buildAbsoluteUrl(origin, `/speakers/${speaker.id}`);
  const imagePath = isSpeakerPhotoApproved(speaker)
    ? getSpeakerOgImagePath(speaker)
    : eventConfig.seo.defaultOgImagePath;

  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: speaker.name,
    jobTitle: speaker.role,
    description: truncateDescription(speaker.bio, 160),
    url: profileUrl,
    image: buildAbsoluteUrl(origin, imagePath),
    worksFor: {
      '@type': 'Organization',
      name: eventConfig.brand.host,
    },
  };
}

export function resolveRouteSeo(options: {
  pathname: string;
  origin: string;
  datesConfirmed: boolean;
  ticketFirstName?: string | null;
  dateLabel?: string;
  timeLabel?: string;
}): ResolvedSeoMetadata {
  const path = normalizePathname(options.pathname);
  const { seo, brand, speakers } = eventConfig;
  const defaultImage = buildAbsoluteUrl(options.origin, seo.defaultOgImagePath);

  if (path === '/') {
    const route = seo.routes.home;
    return {
      title: route.title,
      description: truncateDescription(route.description, 160),
      path: '/',
      canonicalUrl: buildAbsoluteUrl(options.origin, '/'),
      image: defaultImage,
      type: 'website',
      noindex: false,
      jsonLd: buildEventJsonLd(options.origin, {
        datesConfirmed: options.datesConfirmed,
        dateLabel: options.dateLabel,
        timeLabel: options.timeLabel,
      }),
    };
  }

  if (path === '/programme') {
    const route = seo.routes.programme;
    return {
      title: route.title,
      description: truncateDescription(route.description, 160),
      path: '/programme',
      canonicalUrl: buildAbsoluteUrl(options.origin, '/programme'),
      image: defaultImage,
      type: 'website',
      noindex: false,
      jsonLd: null,
    };
  }

  if (path === '/faq') {
    const route = seo.routes.faq;
    return {
      title: route.title,
      description: truncateDescription(route.description, 160),
      path: '/faq',
      canonicalUrl: buildAbsoluteUrl(options.origin, '/faq'),
      image: defaultImage,
      type: 'website',
      noindex: false,
      jsonLd: null,
    };
  }

  if (path === '/who-is-it-for') {
    const route = seo.routes.whoIsItFor;
    return {
      title: route.title,
      description: truncateDescription(route.description, 160),
      path: '/who-is-it-for',
      canonicalUrl: buildAbsoluteUrl(options.origin, '/who-is-it-for'),
      image: defaultImage,
      type: 'website',
      noindex: false,
      jsonLd: null,
    };
  }

  if (path.startsWith('/speakers/')) {
    const slug = decodeURIComponent(path.slice('/speakers/'.length)).trim();
    const speaker = speakers.list.find((item) => item.id === slug);

    if (!speaker) {
      return {
        title: `Speaker Not Found | ${seo.siteName}`,
        description: truncateDescription(speakers.notFoundBody, 160),
        path,
        canonicalUrl: buildAbsoluteUrl(options.origin, path),
        image: defaultImage,
        type: 'profile',
        noindex: true,
        jsonLd: null,
      };
    }

    const bioApproved = isSpeakerBioApproved(speaker);
    const ogImagePath = getSpeakerOgImagePath(speaker);

    return {
      title: `${speaker.name}: Speaker at ${seo.siteName}`,
      description: truncateDescription(speaker.teaser, 160),
      path: `/speakers/${speaker.id}`,
      canonicalUrl: buildAbsoluteUrl(options.origin, `/speakers/${speaker.id}`),
      image: buildAbsoluteUrl(options.origin, ogImagePath),
      type: 'profile',
      // Keep noindex until speaker bio is approved
      noindex: !bioApproved,
      jsonLd: buildSpeakerPersonJsonLd(speaker, options.origin),
    };
  }

  if (path.startsWith('/ticket/')) {
    const rawNumber = decodeURIComponent(path.slice('/ticket/'.length)).trim().toUpperCase();
    const validTicket = TICKET_ID_REGEX.test(rawNumber);
    const cleanFirstName = options.ticketFirstName?.trim() || '';
    const ticketPath = validTicket ? `/ticket/${rawNumber}` : path;

    const title = cleanFirstName
      ? `${cleanFirstName}'s Pass (${rawNumber}) | ${brand.eventName}`
      : validTicket
      ? `Ticket ${rawNumber} | ${brand.eventName}`
      : `Attendee Pass | ${brand.eventName}`;

    const description = cleanFirstName
      ? `${cleanFirstName} saved a free seat for ${brand.eventName} by ${brand.host}. Starts 14 Dec 2026 · Free 3-day virtual conference.`
      : `Official virtual pass for ${brand.eventName} by ${brand.host}. Starts 14 Dec 2026 · Free 3-day virtual conference.`;

    return {
      title,
      description: truncateDescription(description, 160),
      path: ticketPath,
      canonicalUrl: buildAbsoluteUrl(options.origin, ticketPath),
      image: buildAbsoluteUrl(options.origin, eventConfig.registration.ticket.ogImagePath),
      type: 'website',
      noindex: true,
      jsonLd: null,
    };
  }

  if (path === '/admin' || path.startsWith('/admin/') || path === '/unsubscribe') {
    return {
      title:
        path === '/unsubscribe'
          ? `Email Preferences | ${brand.eventName}`
          : `Admin Console | ${brand.eventName}`,
      description:
        path === '/unsubscribe'
          ? `Manage email subscription preferences for ${brand.eventName}.`
          : `Organizer console for ${brand.eventName}.`,
      path,
      canonicalUrl: buildAbsoluteUrl(options.origin, path === '/unsubscribe' ? '/unsubscribe' : '/admin'),
      image: defaultImage,
      type: 'website',
      noindex: true,
      jsonLd: null,
    };
  }

  // Fallback for unknown SPA routes
  return {
    title: seo.routes.home.title,
    description: truncateDescription(seo.routes.home.description, 160),
    path,
    canonicalUrl: buildAbsoluteUrl(options.origin, path),
    image: defaultImage,
    type: 'website',
    noindex: true,
    jsonLd: null,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function safeSerializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function renderSeoHeadMarkup(meta: ResolvedSeoMetadata): string {
  const { seo } = eventConfig;
  const robotsValue = meta.noindex ? 'noindex, nofollow' : 'index, follow';

  const lines: string[] = [
    `<title data-rh="true">${escapeHtml(meta.title)}</title>`,
    `<meta data-rh="true" name="description" content="${escapeHtml(meta.description)}" />`,
    `<meta data-rh="true" name="robots" content="${robotsValue}" />`,
    `<meta data-rh="true" name="theme-color" content="${escapeHtml(seo.themeColor)}" />`,
    `<link data-rh="true" rel="canonical" href="${escapeHtml(meta.canonicalUrl)}" />`,
    `<meta data-rh="true" property="og:title" content="${escapeHtml(meta.title)}" />`,
    `<meta data-rh="true" property="og:description" content="${escapeHtml(meta.description)}" />`,
    `<meta data-rh="true" property="og:type" content="${escapeHtml(meta.type)}" />`,
    `<meta data-rh="true" property="og:url" content="${escapeHtml(meta.canonicalUrl)}" />`,
    `<meta data-rh="true" property="og:site_name" content="${escapeHtml(seo.siteName)}" />`,
    `<meta data-rh="true" property="og:image" content="${escapeHtml(meta.image)}" />`,
    `<meta data-rh="true" property="og:image:width" content="1200" />`,
    `<meta data-rh="true" property="og:image:height" content="630" />`,
    `<meta data-rh="true" name="twitter:card" content="summary_large_image" />`,
    `<meta data-rh="true" name="twitter:title" content="${escapeHtml(meta.title)}" />`,
    `<meta data-rh="true" name="twitter:description" content="${escapeHtml(meta.description)}" />`,
    `<meta data-rh="true" name="twitter:image" content="${escapeHtml(meta.image)}" />`,
  ];

  if (meta.jsonLd) {
    lines.push(
      `<script data-rh="true" type="application/ld+json">${safeSerializeJsonLd(meta.jsonLd)}</script>`
    );
  }

  return lines.join('\n    ');
}

export function renderSitemapXml(origin: string): string {
  const indexableEntries: Array<{ path: string; priority: string; changefreq: string }> = [
    { path: '/', priority: '1.0', changefreq: 'weekly' },
    { path: '/programme', priority: '0.9', changefreq: 'weekly' },
    { path: '/who-is-it-for', priority: '0.8', changefreq: 'monthly' },
    { path: '/faq', priority: '0.8', changefreq: 'weekly' },
  ];

  for (const speaker of eventConfig.speakers.list) {
    if (isSpeakerBioApproved(speaker)) {
      indexableEntries.push({
        path: `/speakers/${speaker.id}`,
        priority: '0.7',
        changefreq: 'weekly',
      });
    }
  }

  const urls = indexableEntries
    .map(
      (entry) => `  <url>
    <loc>${escapeHtml(buildAbsoluteUrl(origin, entry.path))}</loc>
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

export function renderRobotsTxt(origin: string): string {
  const sitemapUrl = buildAbsoluteUrl(origin, '/sitemap.xml');
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /admin/',
    'Disallow: /ticket/',
    'Disallow: /unsubscribe',
    'Disallow: /api/',
    '',
    `Sitemap: ${sitemapUrl}`,
    '',
  ].join('\n');
}
