import '../styles/globals.css'
import { Analytics } from '@vercel/analytics/react'
import Head from 'next/head'

const SITE_URL = 'https://lpucompanion.in';
const SITE_NAME = 'LPU Companion';
const DESCRIPTION = 'LPU Companion — Smart attendance tracking and CGPA planning for LPU students. Predict your attendance, plan safe bunks, and track your academic goals.';
const OG_IMAGE = `${SITE_URL}/favicon.png`;

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      description: DESCRIPTION,
      inLanguage: 'en-IN',
      potentialAction: {
        '@type': 'SearchAction',
        target: { '@type': 'EntryPoint', urlTemplate: `${SITE_URL}/?q={search_term_string}` },
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      logo: {
        '@type': 'ImageObject',
        url: OG_IMAGE,
        width: 512,
        height: 512,
      },
      description: DESCRIPTION,
    },
    {
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: 'What is LPU Companion?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'LPU Companion is a smart attendance tracking and CGPA planning tool for LPU (Lovely Professional University) students. It helps predict attendance percentages, plan safe bunks, and set CGPA goals.',
          },
        },
        {
          '@type': 'Question',
          name: 'How does LPU Companion calculate attendance?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'LPU Companion fetches your attendance data directly from the LPU UMS portal and predicts future attendance based on your timetable, remaining classes, and planned absences.',
          },
        },
        {
          '@type': 'Question',
          name: 'Can LPU Companion help me plan my CGPA?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Yes. The CGPA Planner lets you set a target graduation CGPA and calculates exactly what SGPA you need each remaining semester to reach it, along with a feasibility score.',
          },
        },
        {
          '@type': 'Question',
          name: 'Is LPU Companion free to use?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Yes, LPU Companion is completely free for all LPU students.',
          },
        },
      ],
    },
  ],
};

function MyApp({ Component, pageProps }) {
  return (
    <>
      <Head>
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
        <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png" />
        <link rel="icon" type="image/png" sizes="512x512" href="/favicon.png" />
        <link rel="apple-touch-icon" sizes="512x512" href="/favicon.png" />

        <title>{SITE_NAME}</title>
        <meta name="description" content={DESCRIPTION} />
        <meta name="robots" content="index, follow" />
        <meta name="theme-color" content="#1e2835" />
        <link rel="canonical" href={SITE_URL} />

        <meta property="og:type" content="website" />
        <meta property="og:site_name" content={SITE_NAME} />
        <meta property="og:title" content={SITE_NAME} />
        <meta property="og:description" content={DESCRIPTION} />
        <meta property="og:url" content={SITE_URL} />
        <meta property="og:image" content={OG_IMAGE} />
        <meta property="og:image:width" content="512" />
        <meta property="og:image:height" content="512" />
        <meta property="og:locale" content="en_IN" />

        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={SITE_NAME} />
        <meta name="twitter:description" content={DESCRIPTION} />
        <meta name="twitter:image" content={OG_IMAGE} />

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </Head>
      <Component {...pageProps} />
      <Analytics />
    </>
  )
}

export default MyApp
