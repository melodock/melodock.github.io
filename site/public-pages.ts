import { fileURLToPath } from 'node:url'
import { normalizePath, type HtmlTagDescriptor, type Plugin } from 'vite'

export const siteOrigin = 'https://melodock.github.io'
const siteName = 'Melodock'
const preview = siteOrigin + '/brand/social-preview.jpg'
const previewAlt = 'Windowlight, the original lo-fi demo in the Melodock studio and mixer'
const website = siteOrigin + '/#website'
const publisher = siteOrigin + '/#organization'
const app = siteOrigin + '/#app'
// Yektanet recommendations fill the `.page-aside` box on the home page and the guides (the studio has none).
// The loader runs only on the live site, so local development, previews and the browser tests never wait on
// the third-party CDN.
const yektanet = `if (location.origin === '${siteOrigin}')
  !function(e,t,n){
    e.yektanetAnalyticsObject=n,
    e[n]=e[n]||function(){e[n].q.push(arguments)},
    e[n].q=e[n].q||[];
    var a=t.getElementsByTagName("head")[0],
      r=new Date,
      c="https://cdn.yektanet.ir/superscript-v2/gCJwvPSy/native-49705/yn_pub.js?v="
        +r.getFullYear().toString()+"0"+r.getMonth()+"0"+r.getDate()+"0"+r.getHours(),
      s=t.createElement("link");
    s.rel="preload",
    s.as="script",
    s.href=c,
    a.appendChild(s);
    var l=t.createElement("script");
    l.async=!0,
    l.src=c,
    a.appendChild(l);
  }(window,document,"yektanet");`

const pages = [
  {
    route: '/',
    entry: 'index.html',
    name: 'Melodock',
    title: 'Melodock — Free Open-Source Online DAW',
    description:
      'Make beats, record audio and MIDI, and mix music with Melodock, a free open-source online DAW. Start in your browser and save projects on your device.',
  },
  {
    route: '/studio/',
    entry: 'studio/index.html',
    name: 'Melodock Studio',
    title: 'Melodock Studio — Record, Arrange and Mix Online',
    description:
      'Launch the Melodock browser studio to record, edit audio and MIDI, play instruments and export WAV, MP3 or MIDI. No account required.',
  },
  {
    route: '/guides/make-a-beat/',
    entry: 'guides/make-a-beat/index.html',
    name: 'Make a beat online',
    title: 'How to Make a Beat Online with Melodock',
    description:
      'Build a four-bar drum beat in your browser. Pick a kit, program a groove, add swing and bass, then export your beat or save an editable backup.',
  },
  {
    route: '/guides/record-audio/',
    entry: 'guides/record-audio/index.html',
    name: 'Record audio in your browser',
    title: 'How to Record Audio in Your Browser with Melodock',
    description:
      'Record vocals or an instrument with your microphone, edit the take, and export WAV or MP3 from Melodock. Save an editable backup on your device.',
  },
  {
    route: '/guides/find-bpm/',
    entry: 'guides/find-bpm/index.html',
    name: 'Find the BPM of a song or loop',
    title: 'Find BPM Online and Fit Audio to Tempo | Melodock',
    description:
      'Find the BPM of a song or loop with Melodock. Choose a tempo range, check half-time and double-time, and fit a clip while preserving pitch.',
  },
] as const

type Page = (typeof pages)[number]
const entryPath = (entry: string) =>
  normalizePath(fileURLToPath(new URL('../' + entry, import.meta.url)))
export const publicEntries = Object.fromEntries(
  pages.map(({ route, entry }) => [
    route.split('/').filter(Boolean).at(-1) ?? 'home',
    entryPath(entry),
  ]),
)

function structuredData(page: Page) {
  const url = siteOrigin + page.route
  const pageNode = {
    '@type': 'WebPage',
    '@id': url + '#page',
    url,
    name: page.name,
    description: page.description,
    inLanguage: 'en',
    isPartOf: { '@id': website },
  }
  if (page.route === '/')
    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Organization',
          '@id': publisher,
          name: siteName,
          url,
          logo: url + 'brand/app-512.png',
          sameAs: ['https://github.com/melodock', 'https://github.com/melodock/melodock.github.io'],
        },
        {
          '@type': 'WebSite',
          '@id': website,
          name: siteName,
          alternateName: 'Melodock Studio',
          url,
          inLanguage: 'en',
          publisher: { '@id': publisher },
        },
        { ...pageNode, mainEntity: { '@id': app } },
        {
          '@type': 'WebApplication',
          '@id': app,
          name: siteName,
          url: siteOrigin + '/studio/',
          mainEntityOfPage: { '@id': pageNode['@id'] },
          publisher: { '@id': publisher },
          description: page.description,
          applicationCategory: 'MultimediaApplication',
          operatingSystem: 'Any operating system with a supported web browser',
          browserRequirements: 'Requires JavaScript, Web Audio and IndexedDB',
          isAccessibleForFree: true,
          inLanguage: 'en',
          image: preview,
          screenshot: url + 'brand/studio.webp',
          license: 'https://www.gnu.org/licenses/agpl-3.0.html',
          offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
        },
      ],
    }
  if (page.route === '/studio/')
    return {
      '@context': 'https://schema.org',
      ...pageNode,
      about: { '@id': app },
    }
  const breadcrumb = url + '#breadcrumb'
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { ...pageNode, breadcrumb: { '@id': breadcrumb }, about: { '@id': app } },
      {
        '@type': 'BreadcrumbList',
        '@id': breadcrumb,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: siteName, item: siteOrigin + '/' },
          { '@type': 'ListItem', position: 2, name: page.name, item: url },
        ],
      },
    ],
  }
}

function head(page: Page): HtmlTagDescriptor[] {
  const url = siteOrigin + page.route
  const meta = (name: string, content: string): HtmlTagDescriptor => ({
    tag: 'meta',
    attrs: { name, content },
  })
  const og = (property: string, content: string): HtmlTagDescriptor => ({
    tag: 'meta',
    attrs: { property: 'og:' + property, content },
  })
  const tags: HtmlTagDescriptor[] = [
    { tag: 'title', children: page.title },
    meta('description', page.description),
    meta('robots', 'max-image-preview:large'),
    { tag: 'link', attrs: { rel: 'canonical', href: url } },
    og('type', 'website'),
    og('site_name', siteName),
    og('locale', 'en_US'),
    og('title', page.title),
    og('description', page.description),
    og('url', url),
    og('image', preview),
    og('image:type', 'image/jpeg'),
    og('image:width', '1200'),
    og('image:height', '630'),
    og('image:alt', previewAlt),
    meta('twitter:card', 'summary_large_image'),
    meta('twitter:title', page.title),
    meta('twitter:description', page.description),
    meta('twitter:image', preview),
    meta('twitter:image:alt', previewAlt),
    {
      tag: 'script',
      attrs: { type: 'application/ld+json' },
      children: JSON.stringify(structuredData(page)),
    },
    ...(page.route === '/studio/' ? [] : [{ tag: 'script', children: yektanet }]),
  ]
  return tags.map((tag) => ({ ...tag, injectTo: 'head' }))
}

export function publicMetadata(): Plugin {
  const byEntry = new Map(pages.map((page) => [entryPath(page.entry), page]))
  return {
    name: 'melodock-public-metadata',
    transformIndexHtml(_html, context) {
      const page = byEntry.get(normalizePath(context.filename))
      return page ? head(page) : []
    },
    generateBundle() {
      const urls = pages
        .map(({ route }) => `  <url><loc>${siteOrigin}${route}</loc></url>`)
        .join('\n')
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source:
          '<?xml version="1.0" encoding="UTF-8"?>\n' +
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
          urls +
          '\n</urlset>\n',
      })
    },
  }
}
