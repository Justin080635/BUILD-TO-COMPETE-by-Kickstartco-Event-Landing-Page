export interface DayCurriculum {
  dayNumber: string;
  label: string;
  title: string;
  oneLiner: string;
  focus: string;
  outcomes: string[];
  worksheetTitle: string;
  worksheetDescription: string;
  cardVariant: 'white' | 'purple' | 'black';
}

export interface AudienceProfile {
  id: string;
  tag: string;
  title: string;
  summary: string;
  points: string[];
}

export interface SpeakerProfile {
  id: string;
  name: string;
  role: string;
  teaser: string;
  image: string;
  imageStatus: string;
  bio: string;
  pastWork: string[];
  sessionFocus: string;
  bioApproved?: boolean;
  photoApproved?: boolean;
  ogImage?: string;
}

export interface RouteSeoEntry {
  title: string;
  description: string;
  type?: 'website' | 'article' | 'profile';
}

export interface SeoConfig {
  siteName: string;
  lang: string;
  themeColor: string;
  defaultOgImagePath: string;
  startDateIso: string;
  endDateIso: string;
  routes: {
    home: RouteSeoEntry;
    programme: RouteSeoEntry;
    faq: RouteSeoEntry;
    whoIsItFor: RouteSeoEntry;
  };
}

export interface FormatSegment {
  duration: string;
  title: string;
  description: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  badge?: string;
}

export interface PartnerItem {
  name: string;
  url?: string;
}

export interface StageOption {
  id: 'aspiring' | 'existing' | 'other';
  title: string;
  description: string;
}

export interface CountryDialCode {
  code: string;
  name: string;
  dialCode: string;
  example: string;
}

export interface CalendarSessionConfig {
  dayLabel: string;
  title: string;
  description: string;
  startIso: string;
  endIso: string;
}

export type SelfReportedSource =
  | 'WhatsApp community or group'
  | 'A friend or colleague'
  | 'LinkedIn'
  | 'Instagram'
  | "A speaker's network"
  | 'Email'
  | 'Other';

export interface RegistrationConfig {
  kicker: string;
  headline: string;
  subhead: string;
  whatsappCommunityUrl: string;
  whatsappCtaLabel: string;
  calendarCtaLabel: string;
  shareCtaLabel: string;
  shareCopiedLabel: string;
  shareTitle: string;
  shareText: string;
  steps: Array<{
    id: 'you' | 'stage' | 'confirm';
    number: string;
    label: string;
    title: string;
    subtitle: string;
  }>;
  fields: {
    nameLabel: string;
    namePlaceholder: string;
    emailLabel: string;
    emailPlaceholder: string;
    whatsappLabel: string;
    whatsappHint: string;
    whatsappPlaceholder: string;
    stageLabel: string;
    industryLabel: string;
    industrySearchPlaceholder: string;
    industryOtherLabel: string;
    industryOtherPlaceholder: string;
    hearAboutLabel: string;
    hearAboutOtherLabel: string;
    hearAboutOtherPlaceholder: string;
    friendReferralLabel: string;
    friendReferralPlaceholder: string;
    challengeLabel: string;
    challengePlaceholder: string;
    challengeMaxChars: number;
    challengeMinChars: number;
    consentLabel: string;
  };
  buttons: {
    back: string;
    next: string;
    submit: string;
    submitting: string;
    submitted: string;
    resendConfirmation: string;
    editEmail: string;
  };
  duplicate: {
    title: string;
    message: string;
    resendSuccess: string;
  };
  success: {
    badge: string;
    greetingPrefix: string;
    formatLine: string;
    emailNoticePrefix: string;
    passHeader: string;
    passFooter: string;
  };
  ticket: {
    downloadLabel: string;
    downloadingLabel: string;
    copyNumberLabel: string;
    copiedNumberLabel: string;
    shareLinkCopiedLabel: string;
    accessBadge: string;
    qrCaption: string;
    publicInviteTitle: string;
    publicInviteSubtitle: string;
    publicInviteCta: string;
    publicNotFoundTitle: string;
    publicNotFoundBody: string;
    ogImagePath: string;
  };
  stageOptions: StageOption[];
  industries: string[];
  hearAboutOptions: SelfReportedSource[];
  countries: CountryDialCode[];
  calendarSessions: CalendarSessionConfig[];
}

export interface EventConfig {
  seo: SeoConfig;
  brand: {
    host: string;
    eventName: string;
    promise: string;
    theme: string;
    contactEmail: string;
  };
  navigation: {
    links: Array<{ label: string; to: string }>;
    primaryCta: string;
  };
  footer: {
    links: Array<{ label: string; to: string }>;
  };
  hero: {
    pillBadge: string;
    headlinePrefix: string;
    headlineAccent: string;
    headlineSuffix: string;
    audienceLine: string;
    subhead: string;
    dateLabel: string;
    timeLabel: string;
    countdownTargetIso: string;
    primaryCta: string;
    secondaryCta: string;
    statsSummary: string;
  };
  marqueeThemes: string[];
  partnersLabel: string;
  partners: PartnerItem[];
  problem: {
    kicker: string;
    headline: string;
    sentences: string[];
    boldLine: string;
  };
  whoIsItFor: {
    kicker: string;
    headline: string;
    subhead: string;
    ctaHeadline: string;
    ctaSubhead: string;
    ctaLabel: string;
    profiles: AudienceProfile[];
  };
  curriculum: {
    kicker: string;
    headline: string;
    subhead: string;
    moreLinkLabel: string;
    days: DayCurriculum[];
  };
  programmePage: {
    kicker: string;
    headline: string;
    subhead: string;
    daysHeading: string;
    formatHeading: string;
    ctaHeadline: string;
    ctaSubhead: string;
    ctaLabel: string;
  };
  speakers: {
    kicker: string;
    headline: string;
    subhead: string;
    backLabel: string;
    registerCtaHeadline: string;
    registerCtaLabel: string;
    notFoundTitle: string;
    notFoundBody: string;
    list: SpeakerProfile[];
  };
  howItWorks: {
    kicker: string;
    headline: string;
    subhead: string;
    highlights: Array<{ label: string; value: number; prefix?: string; suffix?: string; display: string; note: string }>;
    segments: FormatSegment[];
  };
  faq: {
    kicker: string;
    miniHeadline: string;
    miniLimit: number;
    moreLinkLabel: string;
    headline: string;
    subhead: string;
    ctaHeadline: string;
    ctaLabel: string;
    items: FaqItem[];
  };
  registration: RegistrationConfig;
  stickyMobileCta: {
    label: string;
    meta: string;
  };
}

/**
 * HERO HEADLINE OPTIONS (3 options; Option 1 is active):
 * 1. [ACTIVE] "Stop blending in. Build to compete."
 *    Why: Mirrors the conference title, speaks directly to crowded/saturated markets,
 *    and pairs visually with the single glowing ring in a field of identical rings.
 * 2. "Turn a crowded market into your edge."
 *    Why: Reframes saturation as leverage rather than an obstacle.
 * 3. "Move past the idea. Build something defensible."
 *    Why: Anchors the transition from early inspiration to durable execution.
 */
export const eventConfig: EventConfig = {
  seo: {
    siteName: 'BUILD TO COMPETE',
    lang: 'en',
    themeColor: '#0A0A0F',
    defaultOgImagePath: '/og/build-to-compete-card.jpg',
    startDateIso: '2026-12-14',
    endDateIso: '2026-12-16',
    routes: {
      home: {
        title: 'BUILD TO COMPETE: Free Virtual Business Conference | Kickstartco',
        description:
          "Don't just start a business. Build one that can compete. Starts 14 Dec 2026 — 3-day free virtual conference by Kickstartco.",
        type: 'website',
      },
      programme: {
        title: 'Programme | BUILD TO COMPETE · Kickstartco',
        description:
          'Explore the 3-day BUILD TO COMPETE curriculum: Discover, Build, and Compete. 90-minute live sessions and free daily worksheets. Starts 14 Dec 2026.',
        type: 'website',
      },
      faq: {
        title: 'FAQ | BUILD TO COMPETE · Kickstartco',
        description:
          "Straight answers on cost, live sessions, replays, attendance, and registration for Kickstartco's free virtual BUILD TO COMPETE conference.",
        type: 'website',
      },
      whoIsItFor: {
        title: "Who It's For | BUILD TO COMPETE · Kickstartco",
        description:
          'See who BUILD TO COMPETE is built for—aspiring founders, active business owners, and operators navigating saturated markets.',
        type: 'website',
      },
    },
  },
  brand: {
    host: 'Kickstartco',
    eventName: 'BUILD TO COMPETE',
    promise: "Don't just start a business. Build one that can compete.",
    theme: 'The Anatomy of Building a Business in Saturated Markets.',
    contactEmail: 'hello@kickstartco.org',
  },
  navigation: {
    links: [
      { label: 'Programme', to: '/programme' },
      { label: 'Speakers', to: '/#speakers' },
      { label: 'FAQ', to: '/faq' },
    ],
    primaryCta: 'Reserve Seat',
  },
  footer: {
    links: [
      { label: 'Home', to: '/' },
      { label: 'Programme', to: '/programme' },
      { label: "Who It's For", to: '/who-is-it-for' },
      { label: 'Speakers', to: '/#speakers' },
      { label: 'FAQ', to: '/faq' },
      { label: 'Register', to: '/#register' },
    ],
  },
  hero: {
    pillBadge: 'Free · Virtual · 3 Days',
    headlinePrefix: 'Stop blending in. Build to ',
    headlineAccent: 'compete',
    headlineSuffix: '.',
    audienceLine: 'Built for aspiring and existing founders ready to outlast crowded markets.',
    subhead: 'The Anatomy of Building a Business in Saturated Markets.',
    dateLabel: '14 – 16 December 2026',
    timeLabel: '6:00 PM WAT Daily',
    countdownTargetIso: '2026-12-14T18:00:00+01:00',
    primaryCta: 'Claim Your Free Seat',
    secondaryCta: 'See the full programme',
    statsSummary: '3 Days · 90 min/day · Free',
  },
  marqueeThemes: ['Opportunity', 'Product', 'Brand', 'Customers', 'Funding'],
  partnersLabel: 'In partnership with',
  // Add or remove partners below; include optional non-empty `url` to link out in a new tab.
  partners: [
    { name: 'Trahkka Technologies' },
    { name: 'Founders. Leaders. Pioneers.' },
    { name: 'Kickstartco' },
    { name: 'Doorcas Africa' },
  ],
  problem: {
    kicker: 'The Reality Check',
    headline: 'An idea is not a business.',
    sentences: [
      'Most ventures fail quietly because they enter crowded markets looking identical to everyone else.',
      'Across Nigeria and Africa, launching is easier than ever while surviving competition keeps getting harder.',
      'Without real differentiation, borrowed playbooks and thin margins trap founders in exhausting price wars.',
    ],
    boldLine: 'Don’t just launch into the noise—engineer a business built to win demand.',
  },
  whoIsItFor: {
    kicker: "Who It's For",
    headline: 'Built for builders tired of competing on noise.',
    subhead:
      'Whether you are preparing to launch or already operating inside a crowded category, every session gives you a concrete competitive lens.',
    ctaHeadline: 'Ready to claim your free seat?',
    ctaSubhead: '14 – 16 December 2026 · 6:00 PM WAT · Free virtual access.',
    ctaLabel: 'Reserve your free seat',
    profiles: [
      {
        id: 'aspiring-founders',
        tag: 'Stage 01 · Pre-Launch',
        title: 'Aspiring Founders',
        summary: 'Moving from raw idea to a validated market wedge before committing scarce capital.',
        points: [
          'Avoid copying saturated competitors with thin margins.',
          'Validate buyer willingness to pay before building product or stock.',
          'Define clear positioning from day one.',
        ],
      },
      {
        id: 'existing-owners',
        tag: 'Stage 02 · Operating',
        title: 'Existing Business Owners',
        summary: 'Breaking out of price wars when lookalike competitors flood your niche.',
        points: [
          'Repackage your core offer so buyers immediately see why you win.',
          'Strengthen brand trust signals and retention without bloated spend.',
          'Focus on 1–2 repeatable customer acquisition engines.',
        ],
      },
      {
        id: 'operators-builders',
        tag: 'Stage 03 · Next Move',
        title: 'Operators & Career Builders',
        summary: 'Turning practical execution skill into an independent, defensible venture.',
        points: [
          'Translate domain knowledge into a clear commercial offer.',
          'Use structured worksheets after work in 90-minute evening blocks.',
          'Leave with a realistic 90-day competitive execution roadmap.',
        ],
      },
    ],
  },
  curriculum: {
    kicker: '3-Day Conference',
    headline: 'Three evenings. Three working blueprints.',
    subhead: 'Every 90-minute evening breaks down one structural pillar of a competitive business.',
    moreLinkLabel: 'See the full programme',
    days: [
      {
        dayNumber: '01',
        label: 'Day 1 · 14 Dec',
        title: 'Discover',
        oneLiner: 'Find underserved buyer wedges and validate willingness to pay before spending capital.',
        focus: 'Finding real demand inside crowded markets without inventing a fantasy niche.',
        outcomes: [
          'Spot where existing competitors leave buyers underserved or frustrated.',
          'Validate willingness to pay before sinking capital into stock or code.',
          'Define a sharp positioning wedge that separates your offer on day one.',
        ],
        worksheetTitle: 'Market Wedge & Demand Audit',
        worksheetDescription: 'Included free: a 1-page diagnostic sheet to test market room and pricing power.',
        cardVariant: 'white',
      },
      {
        dayNumber: '02',
        label: 'Day 2 · 15 Dec',
        title: 'Build',
        oneLiner: 'Structure an offer, brand trust signals, and delivery system buyers choose immediately.',
        focus: 'Designing a product, brand, and delivery engine customers trust enough to pay for.',
        outcomes: [
          'Package your core offer so buyers understand the value in under 10 seconds.',
          'Eliminate unnecessary overhead while keeping quality visibly higher than peers.',
          'Set brand trust signals that win early buyers even without a massive budget.',
        ],
        worksheetTitle: 'Offer & Delivery Architecture Sheet',
        worksheetDescription: 'Included free: a structured canvas to map unit economics, fulfillment, and trust.',
        cardVariant: 'purple',
      },
      {
        dayNumber: '03',
        label: 'Day 3 · 16 Dec',
        title: 'Compete',
        oneLiner: 'Lock in repeatable acquisition channels and retention loops competitors cannot copy.',
        focus: 'Acquiring customers consistently and making your business resilient to copycats.',
        outcomes: [
          'Choose 1–2 acquisition channels matched to your ticket size and local market.',
          'Turn first-time transactions into retention loops and word-of-mouth referrals.',
          'Understand when external funding helps—and when revenue discipline wins instead.',
        ],
        worksheetTitle: '90-Day Competitive Execution Map',
        worksheetDescription: 'Included free: a weekly traction scorecard for customer acquisition and cashflow.',
        cardVariant: 'black',
      },
    ],
  },
  programmePage: {
    kicker: 'Full Programme',
    headline: 'Three days structured for execution.',
    subhead:
      'No four-hour rambling streams. Each evening runs a tight 90 minutes online with one structural theme, live speaker dialogue, and a free worksheet.',
    daysHeading: 'Day-by-Day Curriculum & Worksheets',
    formatHeading: 'Inside Every 90-Minute Session',
    ctaHeadline: 'Ready to claim your seat for all three days?',
    ctaSubhead: '14 – 16 December 2026 · 6:00 PM WAT · Free virtual access plus daily worksheets.',
    ctaLabel: 'Reserve your free seat',
  },
  speakers: {
    kicker: 'The Faculty',
    headline: 'Operators, not hype merchants.',
    subhead: 'Select any speaker to read their full notes and session topic.',
    backLabel: 'Back to speakers',
    registerCtaHeadline: 'Hear all three speakers live.',
    registerCtaLabel: 'Reserve your free seat',
    notFoundTitle: 'Speaker profile not found',
    notFoundBody: 'We could not find that speaker profile. Browse the confirmed conference lineup below.',
    list: [
      {
        id: 'justin-obu',
        name: 'Justin Obu',
        role: 'Convener · Kickstartco',
        teaser: 'Leading the conversation on why positioning and operational discipline outlast launch hype.',
        image: '/src/assets/images/speaker_justin_obu_1795593426001.jpg',
        imageStatus: 'Portrait TO CONFIRM',
        bio: 'TO CONFIRM — Full biography and background for Justin Obu will be published upon final speaker packet confirmation.',
        pastWork: [
          'TO CONFIRM — Past ventures and advisory work',
          'TO CONFIRM — Notable projects and speaking history',
        ],
        sessionFocus: 'Opening Keynote & Day 1–3 Framing — Anatomy of Competitive Businesses',
        bioApproved: false,
        photoApproved: false,
      },
      {
        id: 'aparami-odole',
        name: 'Aparami Odole',
        role: 'Speaker · Role TO CONFIRM',
        teaser: 'Session teaser TO CONFIRM — Practical insights on building trust and standing apart in crowded markets.',
        image: '/src/assets/images/speaker_aparami_odole_1795593426896.jpg',
        imageStatus: 'Portrait TO CONFIRM',
        bio: 'TO CONFIRM — Full biography and background for Aparami Odole will be updated once confirmed.',
        pastWork: [
          'TO CONFIRM — Past leadership and operating experience',
          'TO CONFIRM — Published work or notable initiatives',
        ],
        sessionFocus: 'Session Topic TO CONFIRM',
        bioApproved: false,
        photoApproved: false,
      },
      {
        id: 'bosin-akinsola',
        name: 'Bosin Akinsola',
        role: 'Speaker · Role TO CONFIRM',
        teaser: 'Session teaser TO CONFIRM — Grounded strategies for turning early traction into durable market share.',
        image: '/src/assets/images/speaker_bosin_akinsola_1795593427517.jpg',
        imageStatus: 'Portrait TO CONFIRM',
        bio: 'TO CONFIRM — Full biography and background for Bosin Akinsola will be updated once confirmed.',
        pastWork: [
          'TO CONFIRM — Past ventures and industry roles',
          'TO CONFIRM — Notable milestones and focus areas',
        ],
        sessionFocus: 'Session Topic TO CONFIRM',
        bioApproved: false,
        photoApproved: false,
      },
    ],
  },
  howItWorks: {
    kicker: 'How It Works',
    headline: 'Respectful of your time. Structured for retention.',
    subhead: 'Every evening runs 90 minutes live so you can attend after work or business hours from anywhere.',
    highlights: [
      {
        label: 'Total Cost',
        value: 0,
        prefix: '₦',
        suffix: ' / Free',
        display: '₦0 / Free',
        note: 'Open access with registration—no hidden upsell walls.',
      },
      {
        label: 'Minutes Daily',
        value: 90,
        suffix: ' min',
        display: '90 min / day',
        note: 'Three consecutive evenings: Dec 14, 15, and 16, 2026.',
      },
      {
        label: 'Days Live',
        value: 3,
        suffix: ' Days',
        display: '3 Days',
        note: 'Join live from Lagos, Abuja, Nairobi, Accra, or anywhere.',
      },
    ],
    segments: [
      {
        duration: 'Min 01 – 35',
        title: 'Core Framework Breakdown',
        description: 'Clear, structured teaching on the day’s theme—stripped of fluff and anchored in real market realities.',
      },
      {
        duration: 'Min 36 – 65',
        title: 'Market Anatomy & Speaker Dialogue',
        description: 'Applied examples showing how businesses win or lose positioning in saturated African and global categories.',
      },
      {
        duration: 'Min 66 – 90',
        title: 'Live Q&A + Worksheet Walkthrough',
        description: 'Direct answers to founder questions and step-by-step guidance on completing that evening’s free worksheet.',
      },
    ],
  },
  faq: {
    kicker: 'FAQ',
    miniHeadline: 'Quick answers before you register.',
    miniLimit: 4,
    moreLinkLabel: 'More questions',
    headline: 'Everything you need to know.',
    subhead: 'Straight answers with zero ambiguity.',
    ctaHeadline: 'Still have your seat to save?',
    ctaLabel: 'Reserve your free seat',
    items: [
      {
        id: 'cost',
        question: 'How much does Build to Compete cost?',
        answer: 'It is completely free to attend all three days, including access to the downloadable daily worksheets. Kickstartco is hosting this conference as an open educational commitment to founders.',
      },
      {
        id: 'recording',
        question: 'Will recordings be available after the live sessions?',
        answer: 'Yes, registered attendees will receive access to session replays for a limited window after the conference ends. Specific replay availability dates are TO CONFIRM and will be shared with registered participants.',
      },
      {
        id: 'platform',
        question: 'What platform will the conference run on?',
        answer: 'Build to Compete is 100% virtual. The exact streaming platform and your unique joining link will be sent via email to registered attendees ahead of December 14, 2026.',
      },
      {
        id: 'who-attend',
        question: 'Who should attend—is it too advanced or too basic?',
        answer: 'It is built for both aspiring founders preparing to launch and existing founders navigating competitive pressure. We avoid surface-level clichés while explaining every core principle clearly without jargon.',
      },
      {
        id: 'miss-day',
        question: 'What happens if I miss one of the three days?',
        answer: 'Each day focuses on a distinct pillar—Discover, Build, or Compete—so you can still follow the remaining sessions and work through the missed day’s worksheet using the replay.',
      },
      {
        id: 'certificate',
        question: 'Will participants receive a certificate of attendance?',
        badge: 'TBC',
        answer: 'To Be Confirmed (TBC). We are reviewing whether a verified completion certificate will be issued for attendees who complete all three sessions and worksheets. Registered attendees will be notified ahead of the event.',
      },
    ],
  },
  registration: {
    kicker: 'Free Registration',
    headline: 'Reserve your free seat today.',
    subhead: '14 – 16 December 2026 · 6:00 PM WAT · Virtual · Free',
    whatsappCommunityUrl: 'https://chat.whatsapp.com/KickstartcoBuildToCompete',
    whatsappCtaLabel: 'Join the WhatsApp community',
    calendarCtaLabel: 'Add to calendar',
    shareCtaLabel: 'Share',
    shareCopiedLabel: 'Invite copied',
    shareTitle: 'Build to Compete — Free Virtual Conference by Kickstartco',
    shareText:
      "I just saved my free seat for Build to Compete (Dec 14–16, 2026) by Kickstartco—three evenings on building a business that can hold its ground in saturated markets. Join me here:",
    steps: [
      {
        id: 'you',
        number: '01',
        label: 'You',
        title: 'Who should we save this seat for?',
        subtitle: 'We only ask for what we need to send your joining link and daily worksheets.',
      },
      {
        id: 'stage',
        number: '02',
        label: 'Your stage',
        title: 'Where are you building right now?',
        subtitle: 'Helps our speakers speak to real scenarios in the room.',
      },
      {
        id: 'confirm',
        number: '03',
        label: 'Confirm',
        title: 'Confirm your details and reserve your seat.',
        subtitle: 'Review your notes below—you can step back to edit anything.',
      },
    ],
    fields: {
      nameLabel: 'Full name',
      namePlaceholder: 'e.g. Chidi Okonkwo',
      emailLabel: 'Email address',
      emailPlaceholder: 'you@example.com',
      whatsappLabel: 'WhatsApp number',
      whatsappHint: 'Local (080...) or international format. Normalized automatically.',
      whatsappPlaceholder: '0803 123 4567',
      stageLabel: 'Select your current stage',
      industryLabel: 'Industry or business interest',
      industrySearchPlaceholder: 'Search industries (e.g. Retail, SaaS, Food)...',
      industryOtherLabel: 'Specify your industry or focus',
      industryOtherPlaceholder: 'e.g. Renewable Energy Services',
      hearAboutLabel: 'How did you hear about us?',
      hearAboutOtherLabel: 'Where did you hear about us?',
      hearAboutOtherPlaceholder: 'e.g. Podcast, Founder group, X...',
      friendReferralLabel: 'Their name or ticket number (optional)',
      friendReferralPlaceholder: 'e.g. Tunde or BTC-2026-AB12CD',
      challengeLabel: 'What is your biggest business-building challenge right now?',
      challengePlaceholder:
        'Share briefly what feels hardest right now—standing out, pricing, or getting early customers...',
      challengeMaxChars: 300,
      challengeMinChars: 10,
      consentLabel:
        'Yes, send me my joining links, free conference worksheets, and session reminders for Build to Compete. You can opt out anytime.',
    },
    buttons: {
      back: 'Back',
      next: 'Continue',
      submit: 'Reserve my seat',
      submitting: 'Reserving seat...',
      submitted: 'Seat reserved',
      resendConfirmation: 'Resend my confirmation?',
      editEmail: 'Use a different email',
    },
    duplicate: {
      title: "You're already registered.",
      message:
        'We already have a seat saved for this email address. Would you like us to queue a fresh confirmation email?',
      resendSuccess:
        'Done—we queued a fresh confirmation email for you. Check your inbox shortly, and feel free to join the community below.',
    },
    success: {
      badge: 'Confirmed Attendee Pass',
      greetingPrefix: "You're in,",
      formatLine: '14 – 16 December 2026 · 6:00 PM WAT · 90 min/day · Free Virtual Conference',
      emailNoticePrefix: 'A confirmation email is on the way to',
      passHeader: 'BUILD TO COMPETE · 2026',
      passFooter: 'Hosted by Kickstartco · Virtual Access',
    },
    ticket: {
      downloadLabel: 'Download PNG',
      downloadingLabel: 'Rendering...',
      copyNumberLabel: 'Copy ID',
      copiedNumberLabel: 'Copied',
      shareLinkCopiedLabel: 'Link copied',
      accessBadge: 'Free · Virtual',
      qrCaption: 'Scan for pass & check-in',
      publicInviteTitle: 'Save your free seat alongside',
      publicInviteSubtitle:
        'Three evenings on the anatomy of building a business in saturated markets. Dec 14–16, 2026 · 6:00 PM WAT · Free.',
      publicInviteCta: 'Get your free ticket',
      publicNotFoundTitle: 'Ticket pass not found',
      publicNotFoundBody:
        'We could not find a conference pass matching that ticket number. You can reserve your own free seat in under a minute.',
      ogImagePath: '/og/build-to-compete-card.jpg',
    },
    stageOptions: [
      {
        id: 'aspiring',
        title: 'Aspiring founder',
        description: 'Exploring or validating an idea before launching into the market.',
      },
      {
        id: 'existing',
        title: 'Existing founder',
        description: 'Already running a business and working to sharpen positioning and growth.',
      },
      {
        id: 'other',
        title: 'Other',
        description: 'Operator, freelancer, creative, or preparing to build alongside work.',
      },
    ],
    industries: [
      'E-commerce & Retail',
      'Food & Beverage',
      'Software & SaaS',
      'Fashion & Beauty',
      'Creator & Media',
      'Logistics & Mobility',
      'Education & Training',
      'Fintech & Payments',
      'Health & Wellness',
      'Agriculture & Agribusiness',
      'Real Estate & Construction',
      'Professional Services',
      'Manufacturing & Hardware',
      'Hospitality & Events',
    ],
    hearAboutOptions: [
      'WhatsApp community or group',
      'A friend or colleague',
      'LinkedIn',
      'Instagram',
      "A speaker's network",
      'Email',
      'Other',
    ],
    countries: [
      { code: 'NG', name: 'Nigeria', dialCode: '+234', example: '0803 123 4567' },
      { code: 'GH', name: 'Ghana', dialCode: '+233', example: '024 123 4567' },
      { code: 'KE', name: 'Kenya', dialCode: '+254', example: '0712 345 678' },
      { code: 'ZA', name: 'South Africa', dialCode: '+27', example: '082 123 4567' },
      { code: 'RW', name: 'Rwanda', dialCode: '+250', example: '078 123 4567' },
      { code: 'UG', name: 'Uganda', dialCode: '+256', example: '077 123 4567' },
      { code: 'TZ', name: 'Tanzania', dialCode: '+255', example: '075 123 4567' },
      { code: 'GB', name: 'United Kingdom', dialCode: '+44', example: '07700 900123' },
      { code: 'US', name: 'United States / Canada', dialCode: '+1', example: '415 555 0140' },
      { code: 'INTL', name: 'Other country', dialCode: '', example: '+49 170 1234567' },
    ],
    calendarSessions: [
      {
        dayLabel: 'Day 1',
        title: 'Discover — Finding Real Demand in Saturated Markets',
        description:
          'Session 1 of Build to Compete: spot underserved buyer wedges, validate willingness to pay, and complete your Market Wedge & Demand Audit worksheet.',
        startIso: '2026-12-14T18:00:00+01:00',
        endIso: '2026-12-14T19:30:00+01:00',
      },
      {
        dayLabel: 'Day 2',
        title: 'Build — Designing Product, Brand & Delivery Systems',
        description:
          'Session 2 of Build to Compete: structure your offer and trust signals, and complete your Offer & Delivery Architecture worksheet.',
        startIso: '2026-12-15T18:00:00+01:00',
        endIso: '2026-12-15T19:30:00+01:00',
      },
      {
        dayLabel: 'Day 3',
        title: 'Compete — Acquiring Customers & Defending Market Share',
        description:
          'Session 3 of Build to Compete: build repeatable acquisition and retention loops, and complete your 90-Day Competitive Execution Map.',
        startIso: '2026-12-16T18:00:00+01:00',
        endIso: '2026-12-16T19:30:00+01:00',
      },
    ],
  },
  stickyMobileCta: {
    label: 'Reserve Free Seat',
    meta: 'Dec 14–16 · Free',
  },
};

export function isSpeakerBioApproved(speaker: SpeakerProfile): boolean {
  return Boolean(speaker.bioApproved) && !speaker.bio.toUpperCase().includes('TO CONFIRM');
}

export function isSpeakerPhotoApproved(speaker: SpeakerProfile): boolean {
  return (
    Boolean(speaker.photoApproved) &&
    !speaker.imageStatus.toUpperCase().includes('TO CONFIRM')
  );
}

export function getSpeakerOgImagePath(speaker: SpeakerProfile): string {
  if (isSpeakerPhotoApproved(speaker)) {
    return speaker.ogImage || speaker.image || eventConfig.seo.defaultOgImagePath;
  }
  return eventConfig.seo.defaultOgImagePath;
}

