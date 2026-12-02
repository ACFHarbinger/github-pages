// /search-index.json is a build-time static file (app/search-index.json/route.ts)
// read by the command palette and the research map. This checks it against the
// contract in src/interfaces/search.ts and that every URL in it is a real page.

const DOC_TYPES = ['post', 'report', 'project', 'tool', 'media', 'about', 'other', 'demo', 'page', 'tag', 'series'];
const { basePath, labDemos } = require('../fixtures/routes.json');

describe('Smoke: search-index.json', () => {
    it('is valid JSON with the SearchIndexFile shape', () => {
        cy.request('/search-index.json').then(({ status, headers, body }) => {
            expect(status).to.eq(200);
            expect(headers['content-type']).to.include('json');
            expect(body.version, 'SEARCH_INDEX_VERSION').to.eq(1);
            expect(body.docs).to.be.an('array').and.not.be.empty;

            const ids = new Set();
            body.docs.forEach((doc) => {
                const label = doc.id || JSON.stringify(doc).slice(0, 80);
                expect(doc.id, `${label}: id`).to.be.a('string').and.match(/\S/);
                expect(ids.has(doc.id), `${label}: unique id`).to.eq(false);
                ids.add(doc.id);
                expect(DOC_TYPES, `${label}: type`).to.include(doc.type);
                expect(doc.title, `${label}: title`).to.be.a('string').and.match(/\S/);
                expect(doc.url, `${label}: url is site-relative`).to.match(/^\//);
                expect(doc.url.startsWith(`${basePath}/`) || doc.url === basePath, `${label}: url has no basePath`).to.eq(false);
                expect(doc.excerpt, `${label}: excerpt`).to.be.a('string');
                expect(doc.tags, `${label}: tags`).to.be.an('array');
                doc.tags.forEach((tag) => expect(tag, `${label}: tag`).to.be.a('string'));
                if (doc.date !== undefined) expect(doc.date, `${label}: date`).to.match(/^\d{4}-\d{2}-\d{2}$/);
                if (doc.status !== undefined) expect(['published', 'draft'], `${label}: status`).to.include(doc.status);
                if (doc.body !== undefined) expect(doc.body, `${label}: body`).to.be.a('string');
            });
        });
    });

    it('lists every exported demo', () => {
        cy.request('/search-index.json').then(({ body }) => {
            const demoUrls = body.docs.filter((doc) => doc.type === 'demo').map((doc) => doc.url);
            labDemos.forEach((id) => expect(demoUrls, `demo:${id}`).to.include(`/lab/${id}`));
        });
    });

    it('points only at pages that exist', () => {
        cy.request('/search-index.json').then(({ body }) => {
            const urls = [...new Set(body.docs.map((doc) => doc.url.split('#')[0]))];
            urls.forEach((url) => {
                cy.request({ url, failOnStatusCode: false, log: false }).then((response) => {
                    expect(response.status, `${url} status`).to.eq(200);
                });
            });
        });
    });
});
