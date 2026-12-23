import { openPage } from '../tinycharts/build/page.mjs';

// The HTML of a built page, 4 s after it opens with this hash.
export async function dumpDom(file, hash = '') {
  const page = await openPage(file, Object.fromEntries(new URLSearchParams(hash.replace(/^#/, ''))));
  await page.run(4000);
  const html = page.document.documentElement.outerHTML;
  page.close();
  return html;
}
