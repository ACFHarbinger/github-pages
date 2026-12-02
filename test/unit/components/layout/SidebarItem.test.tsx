import React from 'react';
import { render, screen } from '@testing-library/react';
import SidebarItem from '@/src/frameworks/react/components/layout/SidebarItem';

describe('SidebarItem', () => {
    const defaultProps = {
        href: '/test',
        icon: <span data-testid="icon">Icon</span>,
        label: 'Test Item',
        active: false,
        isCollapsed: false,
    };

    it('renders correctly', () => {
        render(<SidebarItem {...defaultProps} />);
        expect(screen.getByText('Test Item')).toBeInTheDocument();
        expect(screen.getByTestId('icon')).toBeInTheDocument();
        expect(screen.getByRole('link')).toHaveAttribute('href', '/test');
    });

    it('marks the active item with aria-current and active styles', () => {
        render(<SidebarItem {...defaultProps} active={true} />);
        const link = screen.getByRole('link');
        expect(link).toHaveAttribute('aria-current', 'page');
        expect(link).toHaveClass('bg-accent-soft');
    });

    it('uses aria-current="true" for a parent section', () => {
        render(<SidebarItem {...defaultProps} current="true" />);
        expect(screen.getByRole('link')).toHaveAttribute('aria-current', 'true');
    });

    it('has no aria-current when inactive', () => {
        render(<SidebarItem {...defaultProps} />);
        expect(screen.getByRole('link')).not.toHaveAttribute('aria-current');
    });

    it('keeps the label for screen readers when collapsed', () => {
        render(<SidebarItem {...defaultProps} isCollapsed={true} />);
        expect(screen.getByText('Test Item')).toHaveClass('sr-only');
        expect(screen.getByRole('link', { name: 'Test Item' })).toHaveAttribute('title', 'Test Item');
    });
});
