import { describe, expect, it } from 'vitest';
import { getEventArtwork } from '../../src/utils/eventArtwork';

describe('getEventArtwork', () => {
  it('maps known event categories case-insensitively to local SVG artwork', () => {
    expect(getEventArtwork('Music').src).toBe('/images/events/music.svg');
    expect(getEventArtwork('conference').src).toBe('/images/events/conference.svg');
    expect(getEventArtwork('SPORTS').src).toBe('/images/events/sports.svg');
    expect(getEventArtwork('Theater').src).toBe('/images/events/theater.svg');
    expect(getEventArtwork('Workshop').src).toBe('/images/events/workshop.svg');
  });

  it('falls back gracefully for unknown categories', () => {
    const artwork = getEventArtwork('Charity Gala');
    expect(artwork.src).toBe('/images/events/default.svg');
    expect(artwork.alt).toMatch(/charity gala/i);
  });
});
