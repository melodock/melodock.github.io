# Search and public pages

The landing page introduces the online DAW and links directly to three HTML guides for making a beat, recording audio and finding BPM. The guides include studio commands and worked examples. They share the site's styling and render without loading the studio or a client script.

`site/public-pages.ts` defines the public routes, titles and descriptions. Vite writes that metadata into the built HTML and generates `dist/sitemap.xml` from the same routes. The page list governs canonical URLs, Open Graph and card metadata. Add new public pages to the list and link to them from existing content. Serve the directory URL with a trailing slash. The existing `robots.txt` points crawlers to the root sitemap.

The home page describes the website, publisher and free web app with schema.org data. Guides carry breadcrumbs that match their navigation. [Google Search Essentials](https://developers.google.com/search/docs/essentials) · [Software app structured data](https://developers.google.com/search/docs/appearance/structured-data/software-app) · [Sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)

Build the site and run the Playwright workflow tests to verify canonical URLs, unique titles and descriptions, the share image, sitemap, links and content with JavaScript disabled. Verify the same responses on the published origin after deployment. Google Search Console requires access to a verified website property to confirm Google’s crawl and indexing status.
