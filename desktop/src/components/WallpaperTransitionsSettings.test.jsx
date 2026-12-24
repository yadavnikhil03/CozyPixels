import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { WallpaperTransitionsSettings } from './WallpaperTransitionsSettings.jsx';
import { DEFAULT_UNVEIL_SETTINGS } from '../unveil/unveilConfig.js';

describe('WallpaperTransitionsSettings', () => {
  it('toggles transitions on/off without toggling accordion', () => {
    const onChange = vi.fn();
    const onToggleExpanded = vi.fn();
    render(
      <WallpaperTransitionsSettings
        settings={DEFAULT_UNVEIL_SETTINGS}
        onChange={onChange}
        expanded={false}
        onToggleExpanded={onToggleExpanded}
        onOpenPreview={() => {}}
      />,
    );

    const toggle = screen.getByRole('switch', { name: /Enable wallpaper transitions/i });
    fireEvent.click(toggle);
    expect(onChange).toHaveBeenCalledWith({ ...DEFAULT_UNVEIL_SETTINGS, enabled: false });
    expect(onToggleExpanded).not.toHaveBeenCalled();
  });

  it('shows all 5 styles, hides direction for non-directional styles, and opens preview', () => {
    const onChange = vi.fn();
    const onOpenPreview = vi.fn();
    const { rerender } = render(
      <WallpaperTransitionsSettings
        settings={DEFAULT_UNVEIL_SETTINGS}
        onChange={onChange}
        expanded={true}
        onToggleExpanded={() => {}}
        onOpenPreview={onOpenPreview}
      />,
    );

    expect(screen.getByRole('button', { name: 'Glide' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Radial' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Liquid' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fade' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Eclipse' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Right to left' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Radial' }));
    expect(onChange).toHaveBeenCalledWith({ ...DEFAULT_UNVEIL_SETTINGS, style: 'radial' });

    rerender(
      <WallpaperTransitionsSettings
        settings={{ ...DEFAULT_UNVEIL_SETTINGS, style: 'radial' }}
        onChange={onChange}
        expanded={true}
        onToggleExpanded={() => {}}
        onOpenPreview={onOpenPreview}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Right to left' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Preview Transition/i }));
    expect(onOpenPreview).toHaveBeenCalledOnce();
  });
});
