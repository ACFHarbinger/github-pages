// feed.xml (RSS 2.0), atom.xml (Atom 1.0) and sitemap.xml are well-formed XML,
// have the right root element and content, and every URL they list resolves on
// the local static export (production origin rewritten to the test server).

const ORIGIN = 'https://acfharbinger.github.io/github-pages';

function parseXml(xml) {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    expect(doc.getElementsByTagName('parsererror').length, 'well-formed XML').to.eq(0);
    return doc;
}

/** Map a production URL to a path cy.request resolves against baseUrl. */
function localPath(url) {
    expect(url.startsWith(ORIGIN), `${url} is on the site origin`).to.eq(true);
    return url.slice(ORIGIN.length).replace(/#.*$/, '') || '/';
}

function expectResolves(urls) {
    [...new Set(urls.map(localPath))].forEach((path) => {
        cy.request({ url: path, log: false }).its('status').should('eq', 200);
    });
}

describe('Feeds and sitemap', () => {
    it('feed.xml is valid RSS 2.0 with items that resolve', () => {
        cy.request('/feed.xml').then(({ status, headers, body }) => {
            expect(status).to.eq(200);
            expect(headers['content-type']).to.match(/xml/);
            const doc = parseXml(body);
            expect(doc.documentElement.nodeName).to.eq('rss');
            expect(doc.documentElement.getAttribute('version')).to.eq('2.0');
            const items = [...doc.querySelectorAll('channel > item')];
            expect(items.length, 'items').to.be.greaterThan(0);
            items.forEach((item) => {
                expect(item.querySelector('title').textContent, 'item title').to.match(/\S/);
                expect(Number.isNaN(Date.parse(item.querySelector('pubDate').textContent)), 'pubDate parses').to.eq(false);
            });
            expectResolves(items.map((item) => item.querySelector('link').textContent.trim()));
        });
    });

    it('atom.xml is valid Atom with entries that resolve', () => {
        cy.request('/atom.xml').then(({ status, body }) => {
            expect(status).to.eq(200);
            const doc = parseXml(body);
            expect(doc.documentElement.nodeName).to.eq('feed');
            expect(doc.documentElement.namespaceURI).to.eq('http://www.w3.org/2005/Atom');
            const entries = [...doc.getElementsByTagName('entry')];
            expect(entries.length, 'entries').to.be.greaterThan(0);
            entries.forEach((entry) => {
                expect(entry.getElementsByTagName('id')[0].textContent, 'entry id').to.match(/\S/);
                expect(Number.isNaN(Date.parse(entry.getElementsByTagName('updated')[0].textContent)), 'updated parses').to.eq(false);
            });
            expectResolves(entries.map((entry) => entry.getElementsByTagName('link')[0].getAttribute('href')));
        });
    });

    it('sitemap.xml is a valid urlset whose every <loc> resolves', () => {
        cy.request('/sitemap.xml').then(({ status, body }) => {
            expect(status).to.eq(200);
            const doc = parseXml(body);
            expect(doc.documentElement.nodeName).to.eq('urlset');
            expect(doc.documentElement.namespaceURI).to.eq('http://www.sitemaps.org/schemas/sitemap/0.9');
            const locs = [...doc.getElementsByTagName('loc')].map((loc) => loc.textContent.trim());
            expect(locs.length, 'urls').to.be.greaterThan(50);
            expect(new Set(locs).size, 'no duplicate urls').to.eq(locs.length);
            expectResolves(locs);
        });
    });

    it('robots.txt points at the sitemap and pages advertise the feeds', () => {
        cy.request('/robots.txt').its('body').should('include', `Sitemap: ${ORIGIN}/sitemap.xml`);
        cy.request('/content/posts').then(({ body }) => {
            const doc = new DOMParser().parseFromString(body, 'text/html');
            expect(doc.querySelector('link[rel="alternate"][type="application/rss+xml"]') !== null, 'RSS alternate').to.eq(true);
            expect(doc.querySelector('link[rel="alternate"][type="application/atom+xml"]') !== null, 'Atom alternate').to.eq(true);
        });
    });
});
