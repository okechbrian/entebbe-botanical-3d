import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import RallyLoading from '@/app/rally/RallyLoading';

describe('Rally loading screen', () => {
  it('renders without WebGL or a browser during initial navigation', () => {
    const html = renderToStaticMarkup(createElement(RallyLoading));
    expect(html).toContain('role="status"');
    expect(html).toContain('Opening garage');
    expect(html).toContain('Red Earth Rally');
  });

  it('distinguishes a car swap from launching a drive', () => {
    const car = 'Subaru Forester XT';
    const swap = renderToStaticMarkup(createElement(RallyLoading, { car, preview: true }));
    expect(swap).toContain('data-preview="true"');
    expect(swap).toContain(car);
    expect(swap).toContain('Loading car preview');
    const launch = renderToStaticMarkup(createElement(RallyLoading, { car, course: 'Free Drive' }));
    expect(launch).toContain('Preparing Free Drive');
    expect(launch).toContain('data-preview="false"');
  });

  it('offers a reload instead of indefinite progress on scene failure', () => {
    const html = renderToStaticMarkup(createElement(RallyLoading, { failed: true }));
    expect(html).toContain('role="alert"');
    expect(html).toContain('Reload game');
    expect(html).not.toContain('rr-load-track');
  });
});
