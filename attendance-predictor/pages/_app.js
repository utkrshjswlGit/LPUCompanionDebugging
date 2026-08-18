import '../styles/globals.css'
import { Analytics } from '@vercel/analytics/react'
import Head from 'next/head'

function MyApp({ Component, pageProps }) {
  return (
    <>
      <Head>
        <link rel="icon" type="image/png" href="/favicon.png" />
        <link rel="apple-touch-icon" href="/favicon.png" />
        <meta name="theme-color" content="#1e2835" />
        <title>LPU Companion</title>
        <meta name="description" content="LPU Companion — Smart attendance tracking and CGPA planning for LPU students. Predict your attendance, plan safe bunks, and track your academic goals." />
      </Head>
      <Component {...pageProps} />
      <Analytics />
    </>
  )
}

export default MyApp
