import { Weather } from 'ditoo-pro-controller';
import { isDemoDitoo } from './session';

// Open-Meteo needs no key. Both of its hosts are in the CSP's connect-src.
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const SEARCH_URL = 'https://geocoding-api.open-meteo.com/v1/search';

export interface WeatherLocation {
  name: string;
  region: string;
  latitude: number;
  longitude: number;
}

export interface CurrentWeather {
  celsius: number;
  icon: number;
}

export const CONDITIONS: Record<number, string> = {
  [Weather.Clear]: 'Clear',
  [Weather.FewClouds]: 'Few clouds',
  [Weather.ScatteredClouds]: 'Partly cloudy',
  [Weather.BrokenClouds]: 'Cloudy',
  [Weather.ShowerRain]: 'Showers',
  [Weather.Rain]: 'Rain',
  [Weather.Thunderstorm]: 'Thunderstorm',
  [Weather.Snow]: 'Snow',
  [Weather.Mist]: 'Fog',
};

// Open-Meteo reports WMO weather codes. They go to the Ditoo Pro's icons the way OpenWeatherMap groups them, as the icons follow its names:
// drizzle is a shower, and freezing rain is snow.
const iconOf = (code: number) => {
  if (code === 0) {
    return Weather.Clear;
  }

  if (code <= 3) {
    return [Weather.FewClouds, Weather.ScatteredClouds, Weather.BrokenClouds][code - 1];
  }

  if (code === 45 || code === 48) {
    return Weather.Mist;
  }

  if ((code >= 51 && code <= 57) || (code >= 80 && code <= 82)) {
    return Weather.ShowerRain;
  }

  if (code >= 61 && code <= 65) {
    return Weather.Rain;
  }

  if (code >= 95) {
    return Weather.Thunderstorm;
  }

  return Weather.Snow;
};

const getJson = async (url: string) => {
  const response = await fetch(url, { referrerPolicy: 'no-referrer' });

  if (!response.ok) {
    throw new Error(`Open-Meteo answered ${response.status}`);
  }

  return response.json();
};

export const currentWeather = async ({ latitude, longitude }: WeatherLocation): Promise<CurrentWeather> => {
  if (isDemoDitoo()) {
    return (await import('./demoDitoo')).demoWeather;
  }

  const data = await getJson(`${FORECAST_URL}?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code`);
  return { celsius: data.current.temperature_2m, icon: iconOf(data.current.weather_code) };
};

export const searchLocations = async (query: string): Promise<WeatherLocation[]> => {
  if (isDemoDitoo()) {
    return (await import('./demoDitoo')).demoLocations(query);
  }

  const data = await getJson(`${SEARCH_URL}?name=${encodeURIComponent(query)}&count=6&language=en&format=json`);
  return (data.results ?? []).map((place: Record<string, any>) => ({
    name: place.name,
    region: [place.admin1, place.country].filter(Boolean).join(', '),
    latitude: place.latitude,
    longitude: place.longitude,
  }));
};