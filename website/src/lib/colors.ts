// A colour is 0xrrggbb.
export const toHex = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

export const fromHex = (hex: string) => parseInt(hex.slice(1), 16);

// The red, green and blue the library takes for a colour.
export const rgbOf = (color: number) => [color >> 16, (color >> 8) & 0xff, color & 0xff] as const;