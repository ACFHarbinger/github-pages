// Stand-in for the sidebar avatar. The real photo is a licensed original in
// assets/images and is not loaded in Storybook. Sidebar imports
// `@/src/media/profile`, which `main.ts` aliases to this placeholder.
const profileImage = {
    id: 'profile',
    alt: 'ACFHarbinger',
    license: 'owned' as const,
    width: 100,
    height: 100,
    variants: [
        {
            width: 100,
            height: 100,
            src: 'data:image/svg+xml,' +
                encodeURIComponent(
                    '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">' +
                    '<rect width="100" height="100" fill="#334155"/>' +
                    '<circle cx="50" cy="38" r="18" fill="#94a3b8"/>' +
                    '<path d="M20 90c0-20 14-32 30-32s30 12 30 32" fill="#94a3b8"/>' +
                    '</svg>'
                ),
            bytes: 0,
        },
    ],
};

export { profileImage };
