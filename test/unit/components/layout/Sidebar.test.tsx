import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import Sidebar from '@/src/frameworks/react/components/layout/Sidebar';

describe('Sidebar', () => {
    const defaultProps = {
        activeSection: 'home',
        darkMode: false,
        toggleTheme: vi.fn(),
        isCollapsed: false,
        toggleCollapse: vi.fn(),
    };

    it('renders navigation items', () => {
        render(<Sidebar {...defaultProps} />);
        expect(screen.getByText('Home')).toBeInTheDocument();
        expect(screen.getByText('About')).toBeInTheDocument();
    });

    it('renders profile info when not collapsed', () => {
        render(<Sidebar {...defaultProps} />);
        expect(screen.getByText('Scientist & Engineer')).toBeInTheDocument();
    });

    it('points the avatar at a derivative and not the licensed original', () => {
        const { container } = render(<Sidebar {...defaultProps} />);
        const img = container.querySelector('img');
        expect(img?.getAttribute('src')).toContain('/media/derivatives/profile/');
        expect(img?.getAttribute('loading')).toBe('eager');
        expect(container.innerHTML).not.toContain('23041868');
    });

    it('hides profile info when collapsed', () => {
        render(<Sidebar {...defaultProps} isCollapsed={true} />);
        expect(screen.queryByText('Scientist & Engineer')).not.toBeInTheDocument();
    });

    it('calls toggleCollapse when button is clicked', () => {
        render(<Sidebar {...defaultProps} />);
        const button = screen.getByLabelText('Collapse Sidebar');
        fireEvent.click(button);
        expect(defaultProps.toggleCollapse).toHaveBeenCalled();
    });
});
