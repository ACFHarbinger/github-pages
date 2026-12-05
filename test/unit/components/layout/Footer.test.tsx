import React from 'react';
import { render, screen } from '@testing-library/react';
import Footer from '@/src/frameworks/react/components/layout/Footer';

describe('Footer', () => {
    it('renders copyright and links', () => {
        render(<Footer />);
        expect(screen.getByText(/All rights reserved/)).toBeInTheDocument();
        expect(screen.getByText('RSS')).toBeInTheDocument();
    });

    it('exposes a labelled footer navigation with the Lab link', () => {
        render(<Footer />);
        const nav = screen.getByRole('navigation', { name: 'Footer' });
        expect(nav).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Lab' })).toHaveAttribute('href', '/lab');
    });

    it('marks the external GitHub link as opening a new tab safely', () => {
        render(<Footer />);
        const github = screen.getByRole('link', { name: 'GitHub' });
        expect(github).toHaveAttribute('target', '_blank');
        expect(github).toHaveAttribute('rel', expect.stringContaining('noopener'));
    });
});
