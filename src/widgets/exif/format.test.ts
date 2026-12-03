import { describe, expect, it } from 'vitest';
import {
  cleanFileName,
  extractGps,
  formatAperture,
  formatBytes,
  formatCamera,
  formatCoord,
  formatFocal,
  formatLens,
  formatShutter,
  formatTagValue,
  gpsToDecimal,
  osmUrl,
  pickDate,
  pickIso,
} from './format';

describe('formatShutter', () => {
  it('formats fast shutter speeds as reciprocals', () => {
    expect(formatShutter(1 / 250)).toBe('1/250 s');
    expect(formatShutter(0.004)).toBe('1/250 s');
    expect(formatShutter(1 / 8000)).toBe('1/8000 s');
    expect(formatShutter(0.0166666)).toBe('1/60 s');
    expect(formatShutter(1 / 3)).toBe('1/3 s');
    expect(formatShutter(0.4)).toBe('1/2.5 s');
    expect(formatShutter(0.5)).toBe('1/2 s');
    expect(formatShutter(0.3)).toBe('1/3.3 s');
  });
  it('formats long exposures in seconds', () => {
    expect(formatShutter(1)).toBe('1 s');
    expect(formatShutter(2.5)).toBe('2.5 s');
    expect(formatShutter(30)).toBe('30 s');
    expect(formatShutter(0.8)).toBe('0.8 s');
    expect(formatShutter(0.625)).toBe('0.6 s');
  });
  it('rejects junk', () => {
    expect(formatShutter(0)).toBeNull();
    expect(formatShutter(-1)).toBeNull();
    expect(formatShutter('1/250')).toBeNull();
    expect(formatShutter(Number.NaN)).toBeNull();
  });
});

describe('other formatters', () => {
  it('aperture & focal length', () => {
    expect(formatAperture(2.8)).toBe('f/2.8');
    expect(formatAperture(11)).toBe('f/11');
    expect(formatAperture(1.7999)).toBe('f/1.8');
    expect(formatAperture(undefined)).toBeNull();
    expect(formatFocal(35)).toBe('35 mm');
    expect(formatFocal(4.25, 26)).toBe('4.3 mm (26 mm eq.)');
    expect(formatFocal(50, 50)).toBe('50 mm');
  });
  it('bytes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(2_400_000)).toBe('2.29 MB');
    expect(formatBytes(150 * 1024 * 1024)).toBe('150 MB');
  });
  it('camera & lens', () => {
    expect(formatCamera('Canon', 'Canon EOS R5')).toBe('Canon EOS R5');
    expect(formatCamera('FUJIFILM', 'X-T5')).toBe('FUJIFILM X-T5');
    expect(formatCamera('NIKON CORPORATION', 'NIKON Z 6')).toBe('NIKON Z 6');
    expect(formatCamera(undefined, 'iPhone 15')).toBe('iPhone 15');
    expect(formatCamera(undefined, undefined)).toBeNull();
    expect(formatLens({ LensMake: 'Sigma', LensModel: '35mm F1.4 DG DN | Art' })).toBe('Sigma 35mm F1.4 DG DN | Art');
    expect(formatLens({ LensMake: 'Apple', LensModel: 'iPhone 15 back camera — Apple' })).toBe('iPhone 15 back camera — Apple');
    expect(formatLens({})).toBeNull();
  });
  it('ISO and date', () => {
    expect(pickIso({ ISO: 400 })).toBe(400);
    expect(pickIso({ ISOSpeedRatings: [800, 0] })).toBe(800);
    expect(pickIso({})).toBeNull();
    const d = new Date(2024, 4, 1, 12, 0, 0);
    expect(pickDate({ ModifyDate: new Date(2025, 0, 1), DateTimeOriginal: d })).toBe(d);
    expect(pickDate({ DateTimeOriginal: 'nope' })).toBeNull();
  });
  it('tag values', () => {
    expect(formatTagValue(new Uint8Array(12))).toBe('<binary, 12 bytes>');
    expect(formatTagValue([1, 2, 3])).toBe('1, 2, 3');
    expect(formatTagValue(1 / 3)).toBe('0.333333');
    expect(formatTagValue({ a: 1 })).toBe('{"a":1}');
    expect(formatTagValue('x'.repeat(300), 10)).toHaveLength(10);
  });
  it('clean file names', () => {
    expect(cleanFileName('IMG_0001.JPG', 'image/jpeg')).toBe('IMG_0001-clean.jpg');
    expect(cleanFileName('shot.final.png', 'image/png')).toBe('shot.final-clean.png');
    expect(cleanFileName('photo.heic', 'image/jpeg')).toBe('photo-clean.jpg');
    expect(cleanFileName('', 'image/jpeg')).toBe('photo-clean.jpg');
  });
});

describe('GPS', () => {
  it('converts DMS to decimal with hemisphere', () => {
    expect(gpsToDecimal([37, 33, 59.4], 'N')).toBeCloseTo(37.5665, 4);
    expect(gpsToDecimal([126, 58, 40.8], 'E')).toBeCloseTo(126.978, 4);
    expect(gpsToDecimal([33, 52, 4], 'S')).toBeCloseTo(-33.8678, 4);
    expect(gpsToDecimal([118, 14, 37], 'W')).toBeCloseTo(-118.2436, 4);
    expect(gpsToDecimal(12.5, 'South')).toBe(-12.5);
    expect(gpsToDecimal([], 'N')).toBeNull();
    expect(gpsToDecimal(['a'], 'N')).toBeNull();
  });
  it('extracts a location from exifr output', () => {
    expect(extractGps({ latitude: 37.5, longitude: 127 })).toEqual({ lat: 37.5, lon: 127 });
    const raw = extractGps({ GPSLatitude: [35, 10, 46.56], GPSLatitudeRef: 'N', GPSLongitude: [129, 4, 32.16], GPSLongitudeRef: 'E' });
    expect(raw?.lat).toBeCloseTo(35.1796, 4);
    expect(raw?.lon).toBeCloseTo(129.0756, 4);
    expect(extractGps({ latitude: 0, longitude: 0 })).toBeNull();
    expect(extractGps({ latitude: 95, longitude: 0 })).toBeNull();
    expect(extractGps({ Make: 'Canon' })).toBeNull();
  });
  it('builds OpenStreetMap links and labels', () => {
    expect(osmUrl({ lat: 37.5665, lon: 126.978 })).toBe('https://www.openstreetmap.org/?mlat=37.566500&mlon=126.978000#map=16/37.566500/126.978000');
    expect(formatCoord({ lat: -33.8678, lon: -118.2436 })).toBe('33.86780° S, 118.24360° W');
  });
});
